import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { OutboxDeadLetters, OutboxRelay } from '@nestjs/outbox';
import { ApiOperation } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { found } from '../common/not-found.js';
import {
  JOB_STATUSES,
  PIPELINE_STATUSES,
  type JobStatus,
  type PipelineStatus,
} from '../database/entities/index.js';
import { JobsService } from '../jobs/jobs.service.js';
import type { AdminPrincipal } from './admin-principal.js';
import { AdminRoute } from './admin-route.js';
import { AdminPolicy } from './admin.policy.js';

const STEP_RE = /^[a-z]+(\.[a-z0-9-]+)+$/;

class LimitQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit = 50;
}

export class RunsQuery extends LimitQuery {
  @IsOptional()
  @IsString()
  pipeline?: string;

  @IsOptional()
  @IsIn(PIPELINE_STATUSES)
  status?: PipelineStatus;
}

export class JobsQuery extends LimitQuery {
  @IsOptional()
  @IsIn(JOB_STATUSES)
  status?: JobStatus;

  @IsOptional()
  @Matches(STEP_RE)
  step?: string;
}

export class StartPipelineRequest {
  /** 같은 키로는 한 번만 실행된다. 비우면 지금 시각 */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  runKey?: string;

  /** 모든 단계에 넘길 값 (예: { "ages": [22], "limit": 50 }) */
  @IsOptional()
  @IsObject()
  params?: Record<string, unknown>;
}

export class RunStepRequest {
  @Matches(STEP_RE, {
    message: '단계 이름 형식이 잘못되었어요 (예: ingest.votes)',
  })
  step: string;

  @IsOptional()
  @IsObject()
  payload?: Record<string, unknown>;
}

const uuid = new ParseUUIDPipe({ version: undefined });

@AdminRoute()
@Controller('admin')
export class AdminJobsController {
  constructor(
    private readonly jobs: JobsService,
    private readonly relay: OutboxRelay,
    private readonly deadLetters: OutboxDeadLetters,
  ) {}

  // ---------- 파이프라인 ----------

  @Get('pipelines')
  @Can(AdminPolicy, 'view')
  @ApiOperation({ summary: '파이프라인 정의(단계 차례)' })
  pipelines() {
    return this.jobs.definitions();
  }

  @Post('pipelines/:name/runs')
  @Can(AdminPolicy, 'operate')
  @ApiOperation({ summary: '파이프라인 수동 실행. 같은 runKey가 있으면 409' })
  start(
    @Param('name') name: string,
    @Body() body: StartPipelineRequest,
    @CurrentUser() user: AdminPrincipal,
  ) {
    return this.jobs.startPipeline(name, {
      trigger: 'manual',
      runKey: body.runKey,
      params: body.params,
      requestedBy: user.email,
    });
  }

  @Get('pipeline-runs')
  @Can(AdminPolicy, 'view')
  @ApiOperation({
    summary: '파이프라인 실행 목록 (최근 것부터, 단계 수·완료 수)',
  })
  runs(@Query() q: RunsQuery) {
    return this.jobs.listRuns(q);
  }

  @Get('pipeline-runs/:id')
  @Can(AdminPolicy, 'view')
  @ApiOperation({ summary: '파이프라인 실행 한 건과 단계별 작업' })
  async run(@Param('id', uuid) id: string) {
    return found(await this.jobs.getRun(id), '파이프라인 실행이 없어요');
  }

  @Post('pipeline-runs/:id/resume')
  @HttpCode(202)
  @Can(AdminPolicy, 'operate')
  @ApiOperation({ summary: '실패로 멈춘 실행을 실패한 단계부터 다시' })
  resume(@Param('id', uuid) id: string) {
    return this.jobs.resumePipeline(id);
  }

  // ---------- 작업 ----------

  @Get('jobs')
  @Can(AdminPolicy, 'view')
  @ApiOperation({ summary: '작업 목록 (최근 것부터)' })
  list(@Query() q: JobsQuery) {
    return this.jobs.listJobs(q);
  }

  @Get('jobs/:id')
  @Can(AdminPolicy, 'view')
  async job(@Param('id', uuid) id: string) {
    return found(await this.jobs.getJob(id), '작업이 없어요');
  }

  @Post('jobs')
  @HttpCode(202)
  @Can(AdminPolicy, 'operate')
  @ApiOperation({ summary: '단계 하나만 실행 (파이프라인 밖)' })
  runStep(@Body() body: RunStepRequest) {
    return this.jobs.runStep(body.step, body.payload);
  }

  @Post('jobs/:id/retry')
  @HttpCode(202)
  @Can(AdminPolicy, 'operate')
  @ApiOperation({
    summary: '실패한 작업 다시 실행 (파이프라인이 멈췄으면 이어서)',
  })
  retry(@Param('id', uuid) id: string) {
    return this.jobs.retryJob(id);
  }

  // ---------- outbox ----------

  @Get('outbox')
  @Can(AdminPolicy, 'view')
  @ApiOperation({ summary: 'outbox 상태(대기·지연)와 발행하지 못한 메시지' })
  async outbox() {
    const [stats, deadLetters] = await Promise.all([
      this.relay.stats(),
      this.deadLetters.list({ limit: 50 }),
    ]);
    return { stats, deadLetters };
  }

  @Post('outbox/dead-letters/:id/requeue')
  @HttpCode(202)
  @Can(AdminPolicy, 'operate')
  @ApiOperation({ summary: '발행하지 못한 메시지를 다시 발행 대기열로' })
  async requeue(@Param('id') id: string) {
    const requeued = await this.deadLetters.requeue(id);
    return { requeued };
  }
}
