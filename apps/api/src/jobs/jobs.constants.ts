/**
 * 작업 메시지 규칙 (설계 문서 4장).
 *
 * - exchange `jobs`(topic): 라우팅 키 = 단계 이름(예: ingest.votes). 앞 부분이 큐 이름이다.
 * - exchange `events`(topic): job.completed · job.failed · pipeline.completed · pipeline.failed · briefing.published
 * - 큐마다 재시도 큐(`<큐>.retry.N`, TTL이 지나면 원래 큐로 돌아감)와 `<큐>.dlq`.
 * - outbox 메시지의 topic은 `<exchange>:<라우팅 키>`다. AmqpOutboxTransport가 둘로 나눠 발행한다.
 */
export const JOBS_EXCHANGE = 'jobs';
export const EVENTS_EXCHANGE = 'events';

/** 작업 큐와 동시에 처리할 메시지 수(prefetch). worker는 analysis를 뺀 큐를, analysis-worker는 analysis만 듣는다 */
/**
 * prefetch: worker 하나가 동시에 처리할 메시지 수.
 * consumerTimeoutMs: ack 없이 메시지를 쥐고 있을 수 있는 시간(RabbitMQ 기본 30분). 수집 한 단계는 한 시간을 넘길 수 있다
 * (22대 의원별 표결 전체 약 8,700회 호출). 선언 인자라 바꾸면 그 큐를 지우고 다시 띄워야 한다.
 * 작업 큐는 quorum 큐로 선언한다(topology.ts). 큐 종류도 바꿀 수 없어 classic으로 만든 큐는 지우고 다시 만든다.
 */
export const JOB_QUEUES: Record<
  'ingest' | 'finalize' | 'briefing' | 'photos' | 'analysis',
  { prefetch: number; consumerTimeoutMs?: number }
> = {
  ingest: { prefetch: 2, consumerTimeoutMs: 6 * 3_600_000 },
  finalize: { prefetch: 1, consumerTimeoutMs: 2 * 3_600_000 },
  briefing: { prefetch: 1 },
  photos: { prefetch: 1 },
  analysis: { prefetch: 1, consumerTimeoutMs: 2 * 3_600_000 },
};
export type JobQueue = keyof typeof JOB_QUEUES;
export const ALL_JOB_QUEUES = Object.keys(JOB_QUEUES) as JobQueue[];

/** api 안의 오케스트레이터가 듣는 큐 (job.completed · job.failed) */
export const ORCHESTRATOR_QUEUE = 'orchestrator';

export const EVENTS = {
  jobCompleted: 'job.completed',
  jobFailed: 'job.failed',
  pipelineCompleted: 'pipeline.completed',
  pipelineFailed: 'pipeline.failed',
  briefingPublished: 'briefing.published',
} as const;
export type EventName = (typeof EVENTS)[keyof typeof EVENTS];

export function queueOf(step: string): JobQueue {
  const queue = step.split('.')[0];
  if (!Object.hasOwn(JOB_QUEUES, queue)) {
    throw new Error(`단계 이름은 큐 이름으로 시작해야 해요: ${step}`);
  }
  return queue as JobQueue;
}

export const retryQueue = (queue: string, index: number) =>
  `${queue}.retry.${index + 1}`;
export const deadLetterQueue = (queue: string) => `${queue}.dlq`;

export const jobTopic = (step: string) => `${JOBS_EXCHANGE}:${step}`;
export const eventTopic = (name: EventName) => `${EVENTS_EXCHANGE}:${name}`;

export function parseTopic(topic: string): {
  exchange: string;
  routingKey: string;
} {
  const i = topic.indexOf(':');
  if (i <= 0) throw new Error(`topic 형식이 잘못되었어요: ${topic}`);
  return { exchange: topic.slice(0, i), routingKey: topic.slice(i + 1) };
}

/** jobs 메시지 본문 (outbox envelope의 payload) */
export type JobMessage = { jobRunId: string; step: string };

/** events 메시지 본문 */
export type JobEvent = {
  jobRunId: string;
  step: string;
  pipelineRunId: string | null;
  error?: string;
};
export type PipelineEvent = {
  pipelineRunId: string;
  pipeline: string;
  runKey: string;
  error?: string;
};
