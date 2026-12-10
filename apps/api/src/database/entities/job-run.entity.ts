import {
  Column,
  CreateDateColumn,
  Entity,
  ForeignKey,
  Index,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { PipelineRun } from './pipeline-run.entity.js';

export const JOB_STATUSES = [
  'queued',
  'running',
  'retrying',
  'succeeded',
  'failed',
] as const;
/**
 * queued → running → succeeded
 *                  ↘ retrying(지연 큐에서 대기) → running …
 *                  ↘ failed(재시도 한도를 넘김, DLQ로) → 관리자 재시도 시 queued
 */
export type JobStatus = (typeof JOB_STATUSES)[number];

export type JobError = { attempt: number; at: string; message: string };

/**
 * 작업 한 건(파이프라인의 한 단계). 메시지는 outbox를 거쳐 RabbitMQ로 가고,
 * 소비자는 이 행의 status로 이미 끝난 메시지를 걸러낸다(멱등성).
 */
@Entity('job_runs')
@Unique('job_runs_pipeline_run_id_step_unique', ['pipelineRunId', 'step'])
@Index('job_runs_status_idx', ['status'])
export class JobRun {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'job_runs_pkey' })
  id: string;

  /** 파이프라인 밖에서 단독으로 실행한 작업이면 null */
  @Column({ type: 'uuid', nullable: true })
  @ForeignKey(() => PipelineRun, {
    name: 'job_runs_pipeline_run_id_pipeline_runs_id_fk',
    onDelete: 'CASCADE',
  })
  pipelineRunId: string | null;

  /** 라우팅 키이기도 하다. 예: ingest.votes → 큐 ingest */
  @Column({ type: 'text' })
  step: string;

  @Column({
    type: 'enum',
    enum: JOB_STATUSES,
    enumName: 'job_status',
    default: 'queued',
  })
  status: JobStatus;

  /** 지금까지 실행한 횟수 (재시도 포함) */
  @Column({ type: 'integer', default: 0 })
  attempts: number;

  @Column({ type: 'integer' })
  maxAttempts: number;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  payload: Record<string, unknown>;

  @Column({ type: 'jsonb', nullable: true })
  result: unknown;

  /** 시도마다 남긴 오류 */
  @Column({ type: 'jsonb', default: () => "'[]'" })
  errors: JobError[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  startedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  finishedAt: Date | null;
}
