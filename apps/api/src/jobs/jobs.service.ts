import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Outbox } from '@nestjs/outbox';
import {
  DataSource,
  type EntityManager,
  QueryFailedError,
  type Repository,
} from 'typeorm';
import type { Env } from '../config/env.js';
import {
  JobRun,
  PipelineRun,
  type JobStatus,
  type PipelineStatus,
  type PipelineTrigger,
} from '../database/entities/index.js';
import { type JobMessage, jobTopic, queueOf } from './jobs.constants.js';
import { PIPELINE_DEFINITIONS, type PipelineDefinitions } from './pipelines.js';

export type StartPipelineOptions = {
  trigger: PipelineTrigger;
  /** 같은 (파이프라인, 키)는 한 번만 실행된다. 수동 실행은 비우면 시각으로 만든다 */
  runKey?: string;
  params?: Record<string, unknown>;
  requestedBy?: string | null;
};

const UNIQUE_RUN_KEY = 'pipeline_runs_pipeline_run_key_unique';

/**
 * 작업·파이프라인을 만들고 다시 실행한다. 모든 발행은 outbox로:
 * job_runs·pipeline_runs 변경과 메시지가 한 트랜잭션에 들어가서, 둘 중 하나만 남는 일이 없다.
 */
@Injectable()
export class JobsService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(PipelineRun)
    private readonly runs: Repository<PipelineRun>,
    @InjectRepository(JobRun)
    private readonly jobs: Repository<JobRun>,
    private readonly outbox: Outbox<EntityManager>,
    @Inject(PIPELINE_DEFINITIONS)
    private readonly pipelines: PipelineDefinitions,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** 한 번 실행할 때의 시도 횟수: 첫 시도 + 재시도 지연 개수 */
  get attemptsPerRun(): number {
    return this.config.get('JOB_RETRY_DELAYS', { infer: true }).length + 1;
  }

  definitions(): PipelineDefinitions {
    return this.pipelines;
  }

  steps(pipeline: string): string[] {
    const def = this.pipelines[pipeline];
    if (!def) throw new NotFoundException(`없는 파이프라인이에요: ${pipeline}`);
    return def.steps;
  }

  async startPipeline(
    pipeline: string,
    options: StartPipelineOptions,
  ): Promise<PipelineRun> {
    const [first] = this.steps(pipeline);
    const runKey =
      options.runKey ?? `manual:${new Date().toISOString().slice(0, 19)}Z`;
    const params = options.params ?? {};
    try {
      const run = await this.dataSource.transaction(async (m) => {
        const run = await m.save(
          m.create(PipelineRun, {
            pipeline,
            runKey,
            trigger: options.trigger,
            params,
            requestedBy: options.requestedBy ?? null,
            status: 'running',
          }),
        );
        await this.enqueue(m, {
          step: first,
          pipelineRunId: run.id,
          payload: params,
        });
        return run;
      });
      this.outbox.notify();
      return run;
    } catch (e) {
      if (isUniqueViolation(e, UNIQUE_RUN_KEY)) {
        throw new ConflictException(
          `이미 실행한 키예요: ${pipeline} ${runKey}`,
        );
      }
      throw e;
    }
  }

  /** 파이프라인 밖에서 단계 하나만 실행 */
  async runStep(
    step: string,
    payload: Record<string, unknown> = {},
  ): Promise<JobRun> {
    const job = await this.dataSource.transaction((m) =>
      this.enqueue(m, { step, payload }),
    );
    this.outbox.notify();
    return job;
  }

  /** 트랜잭션 안에서 작업 행과 메시지를 함께 만든다 */
  async enqueue(
    m: EntityManager,
    job: {
      step: string;
      pipelineRunId?: string | null;
      payload?: Record<string, unknown>;
    },
  ): Promise<JobRun> {
    queueOf(job.step);
    const row = await m.save(
      m.create(JobRun, {
        step: job.step,
        pipelineRunId: job.pipelineRunId ?? null,
        payload: job.payload ?? {},
        status: 'queued',
        maxAttempts: this.attemptsPerRun,
      }),
    );
    await this.publishJob(m, row);
    return row;
  }

  /** 실패한 작업을 처음처럼 다시 실행한다(시도 횟수를 한 번 더 준다). 멈춘 파이프라인도 이어서 간다 */
  async retryJob(id: string): Promise<JobRun> {
    const job = await this.dataSource.transaction(async (m) => {
      const job = await m.findOne(JobRun, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!job) throw new NotFoundException('작업이 없어요');
      if (job.status !== 'failed') {
        throw new ConflictException(
          `실패한 작업만 다시 실행할 수 있어요 (지금: ${job.status})`,
        );
      }
      job.status = 'queued';
      job.maxAttempts = job.attempts + this.attemptsPerRun;
      job.finishedAt = null;
      await m.save(job);
      if (job.pipelineRunId) {
        await m.update(
          PipelineRun,
          { id: job.pipelineRunId, status: 'failed' },
          { status: 'running', error: null, finishedAt: null },
        );
      }
      await this.publishJob(m, job);
      return job;
    });
    this.outbox.notify();
    return job;
  }

  /** 실패로 멈춘 파이프라인을 실패한 단계부터 다시 */
  async resumePipeline(runId: string): Promise<JobRun> {
    const run = await this.runs.findOneBy({ id: runId });
    if (!run) throw new NotFoundException('파이프라인 실행이 없어요');
    if (run.status !== 'failed') {
      throw new ConflictException(
        `실패한 실행만 이어서 할 수 있어요 (지금: ${run.status})`,
      );
    }
    const failed = await this.jobs.findOne({
      where: { pipelineRunId: run.id, status: 'failed' },
      order: { updatedAt: 'DESC' },
    });
    if (!failed) throw new ConflictException('실패한 단계가 없어요');
    return this.retryJob(failed.id);
  }

  // ---------- 조회 (관리자 API) ----------

  listRuns(filter: {
    pipeline?: string;
    status?: PipelineStatus;
    limit: number;
  }) {
    const qb = this.runs
      .createQueryBuilder('r')
      .leftJoin(JobRun, 'j', 'j.pipelineRunId = r.id')
      .select([
        'r.id AS "id"',
        'r.pipeline AS "pipeline"',
        'r.runKey AS "runKey"',
        'r.status AS "status"',
        'r.trigger AS "trigger"',
        'r.requestedBy AS "requestedBy"',
        'r.error AS "error"',
        'r.createdAt AS "createdAt"',
        'r.finishedAt AS "finishedAt"',
      ])
      .addSelect('count(j.id)::int', 'jobs')
      .addSelect(
        "count(j.id) filter (where j.status = 'succeeded')::int",
        'succeeded',
      )
      .groupBy('r.id')
      .orderBy('r.createdAt', 'DESC')
      .addOrderBy('r.id', 'DESC')
      .limit(filter.limit);
    if (filter.pipeline) qb.andWhere('r.pipeline = :p', { p: filter.pipeline });
    if (filter.status) qb.andWhere('r.status = :s', { s: filter.status });
    return qb.getRawMany();
  }

  async getRun(id: string) {
    const run = await this.runs.findOneBy({ id });
    if (!run) return null;
    const jobs = await this.jobs.find({
      where: { pipelineRunId: id },
      order: { createdAt: 'ASC', id: 'ASC' },
    });
    // 응답용 평범한 객체 (엔티티 프로토타입은 필요 없다)
    return Object.assign({}, run, {
      steps: this.pipelines[run.pipeline]?.steps ?? [],
      jobs,
    });
  }

  listJobs(filter: { status?: JobStatus; step?: string; limit: number }) {
    return this.jobs.find({
      where: {
        ...(filter.status && { status: filter.status }),
        ...(filter.step && { step: filter.step }),
      },
      order: { createdAt: 'DESC', id: 'DESC' },
      take: filter.limit,
    });
  }

  getJob(id: string) {
    return this.jobs.findOneBy({ id });
  }

  private async publishJob(m: EntityManager, job: JobRun) {
    const payload: JobMessage = { jobRunId: job.id, step: job.step };
    // 같은 파이프라인의 메시지는 순서대로 나간다(key)
    await this.outbox.add(m, {
      topic: jobTopic(job.step),
      key: job.pipelineRunId ?? job.id,
      payload,
    });
  }
}

function isUniqueViolation(e: unknown, constraint: string): boolean {
  if (!(e instanceof QueryFailedError)) return false;
  const err = e.driverError as { code?: string; constraint?: string };
  return err.code === '23505' && err.constraint === constraint;
}
