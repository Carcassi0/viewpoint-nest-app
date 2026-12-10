import { RabbitMQModule } from '@golevelup/nestjs-rabbitmq';
import { type DynamicModule, Module, type Provider } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DiscoveryModule } from '@nestjs/core';
import { OutboxModule, OutboxStorage } from '@nestjs/outbox';
import { PostgresOutboxStore, fromTypeOrm } from '@nestjs/outbox/postgres';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { Env } from '../config/env.js';
import { JobRun, PipelineRun } from '../database/entities/index.js';
import { AmqpOutboxTransport } from './amqp-outbox.transport.js';
import { JobHandlerRegistry } from './job-handler.registry.js';
import { JOB_RUNNER_QUEUES, JobRunner } from './job-runner.service.js';
import type { JobQueue } from './jobs.constants.js';
import { JobsService } from './jobs.service.js';
import { Orchestrator } from './orchestrator.service.js';
import { DEFAULT_PIPELINES, PIPELINE_DEFINITIONS } from './pipelines.js';
import { topologyOptions } from './topology.js';

export type JobsModuleOptions = {
  /** 파이프라인 진행(api에서만) */
  orchestrator?: boolean;
  /** 이 프로세스가 소비할 작업 큐 (worker·analysis-worker) */
  consume?: JobQueue[];
};

/**
 * 작업 처리의 공통 부분: RabbitMQ 연결·토폴로지, outbox(저장소·릴레이·AMQP 전송), 작업 생성·재시도.
 * api는 `forRoot({ orchestrator: true })`, worker는 `forRoot({ consume: [...] })`로 가져온다.
 * outbox 릴레이는 둘 다에서 돈다(임대(lease)로 메시지를 나눠 가져서 중복 발행하지 않는다).
 */
@Module({})
export class JobsModule {
  static forRoot(options: JobsModuleOptions = {}): DynamicModule {
    const providers: Provider[] = [
      {
        // outbox 메시지·inbox는 같은 DB의 nest_outbox 스키마 (OutboxStore 마이그레이션)
        provide: PostgresOutboxStore,
        inject: [DataSource, OutboxStorage],
        useFactory: (dataSource: DataSource, storage: OutboxStorage) =>
          new PostgresOutboxStore(
            { executor: fromTypeOrm(dataSource), migrate: false },
            storage,
          ),
      },
      { provide: PIPELINE_DEFINITIONS, useValue: DEFAULT_PIPELINES },
      JobsService,
      JobHandlerRegistry,
    ];
    if (options.orchestrator) providers.push(Orchestrator);
    if (options.consume?.length) {
      providers.push(
        { provide: JOB_RUNNER_QUEUES, useValue: options.consume },
        JobRunner,
      );
    }

    return {
      module: JobsModule,
      global: true,
      imports: [
        DiscoveryModule,
        TypeOrmModule.forFeature([JobRun, PipelineRun]),
        RabbitMQModule.forRootAsync({
          global: true,
          inject: [ConfigService],
          useFactory: (config: ConfigService<Env, true>) =>
            topologyOptions(
              config.get('RABBITMQ_URL', { infer: true }),
              config.get('JOB_RETRY_DELAYS', { infer: true }),
            ),
        }),
        OutboxModule.forRootAsync({
          transports: { amqp: AmqpOutboxTransport },
          useFactory: () => ({
            route: () => 'amqp',
            relay: { pollInterval: '1s', lease: '30s' },
            // 브로커가 오래 내려가 있어도 메시지를 버리지 않도록 넉넉히(최대 5분 간격)
            retry: {
              attempts: 50,
              backoff: {
                delay: '1s',
                factor: 2,
                maxDelay: '5m',
                jitter: 'equal',
              },
            },
          }),
        }),
      ],
      providers,
      exports: [JobsService, JobHandlerRegistry, PIPELINE_DEFINITIONS],
    };
  }
}
