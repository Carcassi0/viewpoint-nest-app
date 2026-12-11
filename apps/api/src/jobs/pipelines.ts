/**
 * 파이프라인 정의: 단계를 이 차례로 하나씩 실행한다. 앞 단계가 끝나야(job.completed) 다음 단계가 발행된다.
 * 단계 처리기는 @JobStep('<단계>')로 등록한다(6·7단계). 처리기가 없는 단계는 재시도 없이 실패한다.
 */
export type PipelineDefinition = { description: string; steps: string[] };
export type PipelineDefinitions = Record<string, PipelineDefinition>;

/** 테스트는 이 토큰으로 정의를 바꿔 끼운다 */
export const PIPELINE_DEFINITIONS = Symbol('PIPELINE_DEFINITIONS');

export const DEFAULT_PIPELINES: PipelineDefinitions = {
  daily: {
    description:
      '매일: 열린국회정보 수집 → 정당 배정·검증·집계 갱신 → 사진 주소·미리 받기',
    steps: [
      'ingest.base',
      'ingest.roll-calls',
      'ingest.votes',
      'ingest.bill-details',
      'ingest.committees',
      'ingest.committee-bill-details',
      'finalize.refresh',
      'photos.sync',
    ],
  },
  weekly: {
    description: '매주: 의원 링크 → 표결 지도 모형(R) → 브리핑 데이터·초안',
    steps: [
      'ingest.links',
      'analysis.nominate',
      'briefing.data',
      'briefing.draft',
    ],
  },
};
