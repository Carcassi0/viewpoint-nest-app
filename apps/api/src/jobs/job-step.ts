import { DiscoveryService } from '@nestjs/core';

/** 처리기가 받는 것 */
export type JobContext = {
  jobRunId: string;
  step: string;
  pipelineRunId: string | null;
  /** 이번이 몇 번째 시도인지 (1부터) */
  attempt: number;
  maxAttempts: number;
  /** 작업 자체의 값 + 파이프라인 params */
  payload: Record<string, unknown>;
};

/**
 * 단계 처리기. `@JobStep('ingest.votes')`를 붙인 provider는 JobHandlerRegistry가 찾아 등록한다.
 * run()이 돌려준 값은 job_runs.result에 남는다(JSON). 예외를 던지면 재시도, NonRetryableJobError면 바로 실패.
 */
export interface JobHandler {
  run(ctx: JobContext): Promise<unknown>;
}

export const JobStep = DiscoveryService.createDecorator<string>();

/** 다시 해도 같은 결과일 오류(입력이 잘못됨 등): 재시도 없이 실패로 둔다 */
export class NonRetryableJobError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NonRetryableJobError';
  }
}
