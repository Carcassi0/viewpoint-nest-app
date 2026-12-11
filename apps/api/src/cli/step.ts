/**
 * 단계 하나를 브로커 없이 이 프로세스에서 바로 실행한다 (개발·수집 비교용. 운영에서는 관리자 API로 작업을 만든다).
 * job_runs에도 남기지 않는다.
 *
 *   npm run step -- ingest.base '{"ages":[22]}'
 *   npm run step -- ingest.votes '{"ages":[22],"limit":50}'
 *   ASSEMBLY_API_FIXTURES=replay:.ingest-fixtures npm run step -- ingest.roll-calls '{"ages":[22]}'
 */
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DiscoveryModule, NestFactory } from '@nestjs/core';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { validateEnv } from '../config/env.js';
import { DatabaseModule } from '../database/database.module.js';
import { IngestModule } from '../ingest/ingest.module.js';
import { JobHandlerRegistry } from '../jobs/job-handler.registry.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [resolve(import.meta.dirname, '../../../../.env')],
      validate: validateEnv,
    }),
    DatabaseModule,
    DiscoveryModule,
    IngestModule,
  ],
  providers: [JobHandlerRegistry],
})
class StepCliModule {}

async function main() {
  const [step, json] = process.argv.slice(2);
  if (!step)
    throw new Error('사용법: npm run step -- <단계> [\'{"ages":[22]}\']');
  const payload = json ? (JSON.parse(json) as Record<string, unknown>) : {};
  const app = await NestFactory.createApplicationContext(StepCliModule, {
    logger: ['log', 'warn', 'error'],
  });
  try {
    const registry = app.get(JobHandlerRegistry);
    const handler = registry.get(step);
    if (!handler)
      throw new Error(
        `없는 단계예요: ${step} (있는 단계: ${registry.steps().join(', ')})`,
      );
    const started = Date.now();
    const result = await handler.run({
      jobRunId: randomUUID(),
      step,
      pipelineRunId: null,
      attempt: 1,
      maxAttempts: 1,
      payload,
    });
    console.log(
      JSON.stringify({ step, ms: Date.now() - started, result }, null, 2),
    );
  } finally {
    await app.close();
  }
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
