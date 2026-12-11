import type { RabbitMQConfig } from '@golevelup/nestjs-rabbitmq';
import {
  ALL_JOB_QUEUES,
  EVENTS,
  EVENTS_EXCHANGE,
  JOB_QUEUES,
  JOBS_EXCHANGE,
  ORCHESTRATOR_QUEUE,
  deadLetterQueue,
  retryQueue,
} from './jobs.constants.js';

/**
 * RabbitMQ 토폴로지. api·worker가 시작할 때 같은 선언을 한다(이미 있으면 그대로).
 *
 *   jobs(topic) ──<큐>.#──▶ <큐> ──(소비 실패)──▶ <큐>.retry.N ──TTL──▶ <큐>   (기본 exchange로 되돌아감)
 *                                    └─(한도 초과)──▶ <큐>.dlq
 *   events(topic) ──job.completed·job.failed──▶ orchestrator ──(nack)──▶ orchestrator.dlq
 *
 * 재시도 큐의 TTL은 선언 인자라 바꾸면 RabbitMQ가 거부한다(PRECONDITION_FAILED): 그 큐를 지우고 다시 띄운다.
 */
export function topologyOptions(
  uri: string,
  retryDelays: number[],
): RabbitMQConfig {
  const durable = { durable: true };
  const queues: RabbitMQConfig['queues'] = [];

  for (const queue of ALL_JOB_QUEUES) {
    queues.push({
      name: queue,
      exchange: JOBS_EXCHANGE,
      routingKey: `${queue}.#`,
      // 작업 큐는 quorum 큐: 복제·내구성, 그리고 큐마다 consumer timeout(classic 큐는 이 인자를 거부한다)
      options: {
        ...durable,
        arguments: {
          'x-queue-type': 'quorum',
          ...(JOB_QUEUES[queue].consumerTimeoutMs && {
            'x-consumer-timeout': JOB_QUEUES[queue].consumerTimeoutMs,
          }),
        },
      },
    });
    retryDelays.forEach((ttl, i) =>
      queues.push({
        name: retryQueue(queue, i),
        options: {
          ...durable,
          messageTtl: ttl,
          deadLetterExchange: '',
          deadLetterRoutingKey: queue,
        },
      }),
    );
    queues.push({ name: deadLetterQueue(queue), options: durable });
  }

  queues.push({
    name: ORCHESTRATOR_QUEUE,
    exchange: EVENTS_EXCHANGE,
    routingKey: [EVENTS.jobCompleted, EVENTS.jobFailed],
    options: {
      ...durable,
      deadLetterExchange: '',
      deadLetterRoutingKey: deadLetterQueue(ORCHESTRATOR_QUEUE),
    },
  });
  queues.push({ name: deadLetterQueue(ORCHESTRATOR_QUEUE), options: durable });

  return {
    uri,
    exchanges: [
      { name: JOBS_EXCHANGE, type: 'topic', options: durable },
      { name: EVENTS_EXCHANGE, type: 'topic', options: durable },
    ],
    queues,
    // 큐마다 채널을 따로 두어 prefetch를 다르게 한다
    channels: {
      ...Object.fromEntries(
        Object.entries(JOB_QUEUES).map(([q, { prefetch }]) => [
          q,
          { prefetchCount: prefetch },
        ]),
      ),
      [ORCHESTRATOR_QUEUE]: { prefetchCount: 1 },
    },
    // 구독은 코드에서 만든다(JobRunner·Orchestrator). 데코레이터 탐색은 끈다
    registerHandlers: false,
    connectionInitOptions: { wait: true, timeout: 15_000 },
  };
}
