import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ALL_JOB_QUEUES, type JobQueue } from './jobs/jobs.constants.js';
import { WorkerModule } from './worker/worker.module.js';

/**
 * worker 진입점: 작업 큐를 소비한다. 들을 큐는 WORKER_QUEUES(쉼표, 기본: analysis를 뺀 전부).
 * analysis-worker는 같은 코드를 R이 있는 이미지에서 WORKER_QUEUES=analysis로 띄운다(7단계).
 * 종료 신호를 받으면 처리 중인 메시지를 끝내고(ack) 닫는다. 끝내지 못한 메시지는 브로커가 다시 배달한다.
 */
function queuesFromEnv(): JobQueue[] {
  const raw = process.env.WORKER_QUEUES;
  const queues = raw
    ? raw
        .split(',')
        .map((q) => q.trim())
        .filter(Boolean)
    : ALL_JOB_QUEUES.filter((q) => q !== 'analysis');
  const unknown = queues.filter(
    (q) => !(ALL_JOB_QUEUES as string[]).includes(q),
  );
  if (unknown.length) throw new Error(`없는 큐예요: ${unknown.join(', ')}`);
  return queues as JobQueue[];
}

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(
    WorkerModule.forRoot(queuesFromEnv()),
  );
  app.enableShutdownHooks();
  new Logger('Worker').log('시작했어요');
}
await bootstrap();
