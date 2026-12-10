import { AmqpConnection, Nack } from '@golevelup/nestjs-rabbitmq';
import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Outbox, type OutboxEnvelope } from '@nestjs/outbox';
import type { ConsumeMessage } from 'amqplib';
import { Brackets, DataSource, type EntityManager } from 'typeorm';
import type { Env } from '../config/env.js';
import { JobRun, type JobError } from '../database/entities/index.js';
import { JobHandlerRegistry } from './job-handler.registry.js';
import { type JobContext, NonRetryableJobError } from './job-step.js';
import {
  EVENTS,
  type JobEvent,
  type JobMessage,
  type JobQueue,
  deadLetterQueue,
  eventTopic,
  retryQueue,
} from './jobs.constants.js';

/** 이 프로세스가 들을 큐 (worker: analysis 빼고 전부, analysis-worker: analysis) */
export const JOB_RUNNER_QUEUES = Symbol('JOB_RUNNER_QUEUES');

/**
 * 작업 큐 소비자. 메시지 하나를 이렇게 처리한다.
 *
 * 1. 선점: job_runs를 queued·retrying → running으로 바꾼다(UPDATE … WHERE status …).
 *    바뀐 행이 없으면 이미 끝났거나 다른 곳에서 처리 중인 메시지라 그냥 ack(멱등성).
 *    다시 배달된 메시지(redelivered: 앞 worker가 ack 전에 죽음)는 running인 행도 다시 선점한다.
 * 2. 처리기 실행.
 * 3. 성공: succeeded + job.completed 이벤트(outbox)를 한 트랜잭션에.
 *    실패: 시도가 남았으면 retrying으로 두고 재시도 큐(<큐>.retry.N)에 넣는다(지연 뒤 원래 큐로).
 *          남지 않았거나 다시 해도 소용없는 오류면 failed + job.failed 이벤트, 메시지는 <큐>.dlq.
 * 4. ack는 위 기록이 끝난 뒤에만. DB나 브로커 오류로 기록하지 못하면 nack(requeue)으로 되돌린다.
 */
@Injectable()
export class JobRunner implements OnApplicationBootstrap {
  private readonly logger = new Logger(JobRunner.name);

  constructor(
    private readonly amqp: AmqpConnection,
    private readonly dataSource: DataSource,
    private readonly registry: JobHandlerRegistry,
    private readonly outbox: Outbox<EntityManager>,
    private readonly config: ConfigService<Env, true>,
    @Inject(JOB_RUNNER_QUEUES) private readonly queues: JobQueue[],
  ) {}

  async onApplicationBootstrap() {
    for (const queue of this.queues) {
      await this.amqp.createSubscriber<OutboxEnvelope<JobMessage>>(
        (msg, raw) => this.handle(queue, msg, raw!),
        {
          queue,
          createQueueIfNotExists: false,
          queueOptions: { channel: queue },
        },
        `JobRunner:${queue}`,
      );
    }
    this.logger.log(`구독: ${this.queues.join(', ')}`);
  }

  async handle(
    queue: JobQueue,
    envelope: OutboxEnvelope<JobMessage> | undefined,
    raw: ConsumeMessage,
  ): Promise<Nack | undefined> {
    const jobRunId = envelope?.payload?.jobRunId;
    if (!jobRunId) {
      this.logger.error(
        `형식이 잘못된 메시지를 DLQ로 보내요: ${raw.content.toString().slice(0, 200)}`,
      );
      await this.toDeadLetter(queue, raw, '형식이 잘못된 메시지');
      return;
    }

    let job: JobRun | null;
    try {
      job = await this.claim(jobRunId, raw.fields.redelivered);
    } catch (e) {
      this.logger.error(`작업 선점 실패 ${jobRunId}: ${message(e)}`);
      return new Nack(true);
    }
    if (!job) {
      this.logger.debug(
        `이미 처리했거나 처리 중인 작업이라 건너뛰어요: ${jobRunId}`,
      );
      return;
    }

    let result: unknown;
    let error: unknown;
    try {
      const handler = this.registry.get(job.step);
      if (!handler)
        throw new NonRetryableJobError(`처리기가 없는 단계예요: ${job.step}`);
      result = await handler.run(this.context(job));
    } catch (e) {
      error = e;
    }

    try {
      if (error === undefined) await this.succeed(job, result);
      else await this.fail(queue, job, error, raw);
    } catch (e) {
      this.logger.error(
        `작업 결과를 기록하지 못했어요 ${job.id}: ${message(e)}`,
      );
      return new Nack(true);
    }
  }

  private context(job: JobRun): JobContext {
    return {
      jobRunId: job.id,
      step: job.step,
      pipelineRunId: job.pipelineRunId,
      attempt: job.attempts,
      maxAttempts: job.maxAttempts,
      payload: job.payload,
    };
  }

  private async claim(
    id: string,
    redelivered: boolean,
  ): Promise<JobRun | null> {
    const res = await this.dataSource
      .createQueryBuilder()
      .update(JobRun)
      .set({
        status: 'running',
        attempts: () => 'attempts + 1',
        startedAt: () => 'now()',
      })
      .where('id = :id', { id })
      .andWhere(
        new Brackets((qb) => {
          qb.where("status IN ('queued', 'retrying')");
          if (redelivered) qb.orWhere("status = 'running'");
        }),
      )
      .execute();
    if (!res.affected) return null;
    return this.dataSource.getRepository(JobRun).findOneBy({ id });
  }

  private async succeed(job: JobRun, result: unknown) {
    const recorded = await this.dataSource.transaction(async (m) => {
      const res = await m.update(
        JobRun,
        // 선점한 시도(attempts)가 그대로일 때만: 그사이 다시 배달되어 다른 worker가 맡았으면 기록하지 않는다
        { id: job.id, status: 'running', attempts: job.attempts },
        {
          status: 'succeeded',
          // jsonb: 직렬화할 수 있는 값만 남긴다
          result:
            result === undefined ? null : JSON.parse(JSON.stringify(result)),
          finishedAt: new Date(),
        },
      );
      if (!res.affected) return false;
      await this.emit(m, EVENTS.jobCompleted, job);
      return true;
    });
    if (!recorded) {
      this.logger.warn(`다른 시도가 맡은 작업이라 결과를 버려요: ${job.id}`);
      return;
    }
    this.outbox.notify();
    this.logger.log(`완료 ${job.step} (${job.id}, ${job.attempts}번째 시도)`);
  }

  private async fail(
    queue: JobQueue,
    job: JobRun,
    e: unknown,
    raw: ConsumeMessage,
  ) {
    const text = message(e);
    const entry: JobError = {
      attempt: job.attempts,
      at: new Date().toISOString(),
      message: text,
    };
    const retryable =
      !(e instanceof NonRetryableJobError) && job.attempts < job.maxAttempts;

    if (retryable) {
      const delays = this.config.get('JOB_RETRY_DELAYS', { infer: true });
      // 이번 실행에서 몇 번째 재시도인지 (관리자 재시도 뒤에도 첫 지연부터)
      const index = Math.min(
        delays.length - 1,
        Math.max(0, delays.length - (job.maxAttempts - job.attempts)),
      );
      if (
        !(await this.appendError(
          this.dataSource.manager,
          job,
          entry,
          'retrying',
        ))
      )
        return;
      await this.amqp.managedChannel.publish(
        '',
        retryQueue(queue, index),
        raw.content,
        {
          ...raw.properties,
          persistent: true,
          headers: {
            ...raw.properties.headers,
            'x-attempt': job.attempts + 1,
            'x-last-error': text.slice(0, 500),
          },
        },
      );
      this.logger.warn(
        `재시도 예정 ${job.step} (${job.attempts}/${job.maxAttempts}, ${delays[index]}ms 뒤): ${text}`,
      );
      return;
    }

    const recorded = await this.dataSource.transaction(async (m) => {
      if (!(await this.appendError(m, job, entry, 'failed'))) return false;
      await this.emit(m, EVENTS.jobFailed, job, text);
      return true;
    });
    if (!recorded) return;
    this.outbox.notify();
    await this.toDeadLetter(queue, raw, text);
    this.logger.error(
      `실패 ${job.step} (${job.id}, ${job.attempts}번 시도): ${text}`,
    );
  }

  /** 선점한 시도가 그대로일 때만 기록한다. 기록했으면 true */
  private async appendError(
    m: EntityManager,
    job: JobRun,
    entry: JobError,
    status: 'retrying' | 'failed',
  ): Promise<boolean> {
    const res = await m
      .createQueryBuilder()
      .update(JobRun)
      .set({
        status,
        errors: () => 'errors || :entry::jsonb',
        ...(status === 'failed' && { finishedAt: () => 'now()' }),
      })
      .where("id = :id AND status = 'running' AND attempts = :attempts", {
        id: job.id,
        attempts: job.attempts,
      })
      .setParameter('entry', JSON.stringify([entry]))
      .execute();
    if (!res.affected)
      this.logger.warn(
        `다른 시도가 맡은 작업이라 오류 기록을 버려요: ${job.id}`,
      );
    return !!res.affected;
  }

  private async emit(
    m: EntityManager,
    name: typeof EVENTS.jobCompleted | typeof EVENTS.jobFailed,
    job: JobRun,
    error?: string,
  ) {
    const payload: JobEvent = {
      jobRunId: job.id,
      step: job.step,
      pipelineRunId: job.pipelineRunId,
      ...(error !== undefined && { error }),
    };
    await this.outbox.add(m, {
      topic: eventTopic(name),
      key: job.pipelineRunId ?? job.id,
      payload,
    });
  }

  private async toDeadLetter(
    queue: JobQueue,
    raw: ConsumeMessage,
    reason: string,
  ) {
    await this.amqp.managedChannel.publish(
      '',
      deadLetterQueue(queue),
      raw.content,
      {
        ...raw.properties,
        persistent: true,
        headers: {
          ...raw.properties.headers,
          'x-error': reason.slice(0, 1000),
          'x-failed-at': new Date().toISOString(),
        },
      },
    );
  }
}

function message(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
