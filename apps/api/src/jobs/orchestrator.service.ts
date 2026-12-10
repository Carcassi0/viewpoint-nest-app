import { AmqpConnection, Nack } from '@golevelup/nestjs-rabbitmq';
import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { Outbox, OutboxInbox, type OutboxEnvelope } from '@nestjs/outbox';
import { DataSource, type EntityManager } from 'typeorm';
import { JobRun, PipelineRun } from '../database/entities/index.js';
import {
  EVENTS,
  ORCHESTRATOR_QUEUE,
  type JobEvent,
  type PipelineEvent,
  eventTopic,
} from './jobs.constants.js';
import { JobsService } from './jobs.service.js';
import { PIPELINE_DEFINITIONS, type PipelineDefinitions } from './pipelines.js';

const CONSUMER = 'orchestrator';

/**
 * 파이프라인 진행(api 안). job.completed를 받으면 다음 단계를 발행하고, 마지막 단계면 pipeline.completed.
 * job.failed를 받으면 파이프라인을 failed로 멈춘다(관리자가 실패 단계부터 다시: POST /admin/pipeline-runs/:id/resume).
 *
 * 같은 이벤트가 두 번 와도 한 번만 반영한다: outbox inbox(메시지 id)와 진행 기록을 한 트랜잭션에 넣는다.
 * 파이프라인 행은 FOR UPDATE로 잠가 이벤트 둘이 동시에 와도 차례로 처리한다.
 */
@Injectable()
export class Orchestrator implements OnApplicationBootstrap {
  private readonly logger = new Logger(Orchestrator.name);

  constructor(
    private readonly amqp: AmqpConnection,
    private readonly dataSource: DataSource,
    private readonly jobs: JobsService,
    private readonly inbox: OutboxInbox,
    private readonly outbox: Outbox<EntityManager>,
    @Inject(PIPELINE_DEFINITIONS)
    private readonly pipelines: PipelineDefinitions,
  ) {}

  async onApplicationBootstrap() {
    await this.amqp.createSubscriber<OutboxEnvelope<JobEvent>>(
      (msg) => this.handle(msg),
      {
        queue: ORCHESTRATOR_QUEUE,
        createQueueIfNotExists: false,
        queueOptions: { channel: ORCHESTRATOR_QUEUE },
      },
      'Orchestrator',
    );
  }

  async handle(
    envelope: OutboxEnvelope<JobEvent> | undefined,
  ): Promise<Nack | undefined> {
    if (!envelope?.id || !envelope.payload) {
      this.logger.error('형식이 잘못된 이벤트를 DLQ로 보내요');
      return new Nack(false);
    }
    // DB가 잠깐 안 될 때를 버티도록 몇 번 다시 하고, 그래도 안 되면 orchestrator.dlq로
    for (let attempt = 1; ; attempt++) {
      try {
        await this.dataSource.transaction(
          async (m) =>
            await this.inbox.processInTransaction(
              m,
              CONSUMER,
              envelope.id,
              () =>
                envelope.topic === eventTopic(EVENTS.jobCompleted)
                  ? this.onCompleted(m, envelope.payload)
                  : envelope.topic === eventTopic(EVENTS.jobFailed)
                    ? this.onFailed(m, envelope.payload)
                    : undefined,
            ),
        );
        this.outbox.notify();
        return;
      } catch (e) {
        const text = e instanceof Error ? e.message : String(e);
        if (attempt >= 3) {
          this.logger.error(
            `이벤트 처리 실패, DLQ로: ${envelope.topic} ${envelope.id}: ${text}`,
          );
          return new Nack(false);
        }
        this.logger.warn(`이벤트 처리 재시도 ${attempt}: ${text}`);
        await new Promise((r) => setTimeout(r, 500 * attempt));
      }
    }
  }

  private async lockRun(m: EntityManager, id: string) {
    return m.findOne(PipelineRun, {
      where: { id },
      lock: { mode: 'pessimistic_write' },
    });
  }

  private async onCompleted(m: EntityManager, ev: JobEvent) {
    if (!ev.pipelineRunId) return;
    const run = await this.lockRun(m, ev.pipelineRunId);
    if (!run || run.status !== 'running') return;
    const steps = this.pipelines[run.pipeline]?.steps ?? [];
    const i = steps.indexOf(ev.step);
    if (i < 0) return;
    const next = steps[i + 1];
    if (next) {
      if (await m.existsBy(JobRun, { pipelineRunId: run.id, step: next }))
        return;
      await this.jobs.enqueue(m, {
        step: next,
        pipelineRunId: run.id,
        payload: run.params,
      });
      this.logger.log(`${run.pipeline} ${run.runKey}: ${ev.step} → ${next}`);
      return;
    }
    run.status = 'completed';
    run.finishedAt = new Date();
    await m.save(run);
    await this.emitPipeline(m, EVENTS.pipelineCompleted, run);
    this.logger.log(`${run.pipeline} ${run.runKey}: 완료`);
  }

  private async onFailed(m: EntityManager, ev: JobEvent) {
    if (!ev.pipelineRunId) return;
    const run = await this.lockRun(m, ev.pipelineRunId);
    if (!run || run.status !== 'running') return;
    run.status = 'failed';
    run.error = `${ev.step}: ${ev.error ?? '알 수 없는 오류'}`;
    run.finishedAt = new Date();
    await m.save(run);
    await this.emitPipeline(m, EVENTS.pipelineFailed, run);
    this.logger.error(`${run.pipeline} ${run.runKey}: ${run.error}`);
  }

  private async emitPipeline(
    m: EntityManager,
    name: typeof EVENTS.pipelineCompleted | typeof EVENTS.pipelineFailed,
    run: PipelineRun,
  ) {
    const payload: PipelineEvent = {
      pipelineRunId: run.id,
      pipeline: run.pipeline,
      runKey: run.runKey,
      ...(run.error && { error: run.error }),
    };
    await this.outbox.add(m, { topic: eventTopic(name), key: run.id, payload });
  }
}
