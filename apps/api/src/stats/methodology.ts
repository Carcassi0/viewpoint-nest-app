/**
 * 판정 기준 상수 (기존 앱 src/lib/methodology.ts). SQL(mv_party_boycott 정의)이 기준이고,
 * 이 값은 화면 설명과 민감도 분석에만 쓴다. 바꿀 때는 두 곳을 같이 바꾼다.
 */
export const BOYCOTT = {
  /** 표결 당시 소속 의원이 이 수 이상인 정당만 판정 */
  minMembers: 5,
  /** 소속 의원 중 불참 비율이 이 값 이상 */
  partyAbsentRate: 0.8,
  /** 나머지 의원 전체의 불참 비율이 이 값 미만 */
  othersAbsentRateBelow: 0.3,
} as const;

export const CONTESTED = {
  /** 반대+기권이 찬성·반대·기권 합의 이 비율 이상 */
  dissentRate: 0.1,
  /** 정당 간 대립 판정에 쓰는 정당별 최소 찬반 투표자 수 (mv_roll_call_summary.party_split) */
  splitMinVoters: 10,
} as const;

export type ContestedReason = 'dissent' | 'party_split' | 'boycott';

export const CONTESTED_REASON_LABEL: Record<ContestedReason, string> = {
  dissent: '반대·기권 10% 이상',
  party_split: '정당 간 대립',
  boycott: '정당 집단 불참',
};

/** 민감도 분석에서 비교할 정당 불참 비율 임계값 */
export const BOYCOTT_SENSITIVITY = [0.7, 0.8, 0.9] as const;
