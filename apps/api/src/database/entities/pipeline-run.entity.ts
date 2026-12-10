import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';

export const PIPELINE_STATUSES = ['running', 'completed', 'failed'] as const;
export type PipelineStatus = (typeof PIPELINE_STATUSES)[number];

export const PIPELINE_TRIGGERS = ['manual', 'schedule'] as const;
export type PipelineTrigger = (typeof PIPELINE_TRIGGERS)[number];

/**
 * 파이프라인(daily·weekly) 한 번의 실행. 단계마다 JobRun이 하나씩 생긴다.
 * (pipeline, runKey)가 유일해서 같은 날 Cron이 두 번 돌아도 실행은 하나다(예: daily:2026-12-09).
 */
@Entity('pipeline_runs')
@Unique('pipeline_runs_pipeline_run_key_unique', ['pipeline', 'runKey'])
export class PipelineRun {
  @PrimaryGeneratedColumn('uuid', {
    primaryKeyConstraintName: 'pipeline_runs_pkey',
  })
  id: string;

  /** 파이프라인 이름 (jobs/pipelines.ts) */
  @Column({ type: 'text' })
  pipeline: string;

  @Column({ type: 'text' })
  runKey: string;

  @Column({
    type: 'enum',
    enum: PIPELINE_STATUSES,
    enumName: 'pipeline_status',
    default: 'running',
  })
  status: PipelineStatus;

  @Column({
    type: 'enum',
    enum: PIPELINE_TRIGGERS,
    enumName: 'pipeline_trigger',
  })
  trigger: PipelineTrigger;

  /** 모든 단계에 넘기는 값 (예: { ages: [22] }) */
  @Column({ type: 'jsonb', default: () => "'{}'" })
  params: Record<string, unknown>;

  /** 수동 실행한 관리자 이메일 */
  @Column({ type: 'text', nullable: true })
  requestedBy: string | null;

  /** 실패했을 때 그 단계와 이유 */
  @Column({ type: 'text', nullable: true })
  error: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  finishedAt: Date | null;
}
