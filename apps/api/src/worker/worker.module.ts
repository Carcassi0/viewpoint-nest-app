import { type DynamicModule, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { resolve } from 'node:path';
import { validateEnv } from '../config/env.js';
import { DatabaseModule } from '../database/database.module.js';
import { IngestModule } from '../ingest/ingest.module.js';
import type { JobQueue } from '../jobs/jobs.constants.js';
import { JobsModule } from '../jobs/jobs.module.js';

/**
 * 작업 소비 프로세스. HTTP 없이 큐만 듣는다.
 * 단계 처리기(@JobStep provider)는 IngestModule(수집)에 있다. 7단계에서 분석·브리핑을 더한다.
 */
@Module({})
export class WorkerModule {
  static forRoot(queues: JobQueue[]): DynamicModule {
    return {
      module: WorkerModule,
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          envFilePath: [resolve(import.meta.dirname, '../../../../.env')],
          validate: validateEnv,
        }),
        DatabaseModule,
        JobsModule.forRoot({ consume: queues }),
        IngestModule,
      ],
    };
  }
}
