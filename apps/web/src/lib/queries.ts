import "server-only";
import { api, apiCache, apiDetail, apiMaybe, ROUTES } from "@/lib/api";
import type { MemberLink } from "@/lib/member/links";

/** 데이터는 하루 한 번 수집되므로 조회 결과를 1시간 캐시한다. */
function cached() {
  apiCache("hours");
}

export const AGES = [22, 21, 20] as const;
export const DEFAULT_AGE = 22;
export const PAGE_SIZE = 30;

export type Choice = "yea" | "nay" | "abstain" | "absent";

// ---------- 표결 ----------

export type RollCallFilter = {
  age: number;
  q?: string;
  result?: string; // 가결 | 부결
  kind?: string;
  split?: boolean;
  /** 정당 집단 불참이 있는 표결만 */
  boycott?: boolean;
  page: number;
};

export type RollCallListItem = {
  id: number;
  billName: string;
  kind: string | null;
  committee: string | null;
  result: string | null;
  date: string;
  yea: number;
  nay: number;
  abstain: number;
  absent: number;
  partySplit: boolean;
  /** 집단 불참한 정당 이름 (없으면 빈 배열) */
  boycottParties: string[];
};

export async function getRollCalls(f: RollCallFilter) {
  "use cache";
  cached();
  return api<{ rows: RollCallListItem[]; total: number }>(ROUTES.getRollCalls(f));
}

export async function getBillKinds(age: number) {
  "use cache";
  cached();
  return api<{ kind: string; n: number }[]>(ROUTES.getBillKinds(age));
}

export type RollCallDetail = {
  id: number;
  age: number;
  billId: string;
  billNo: string | null;
  billName: string;
  kind: string | null;
  committee: string | null;
  proposer: string | null;
  result: string | null;
  date: string;
  votedAt: string | null;
  detailUrl: string | null;
  memberTotal: number | null;
  apiYea: number | null;
  apiNay: number | null;
  apiAbstain: number | null;
  summary: string | null;
  proposerKind: string | null;
  proposedAt: string | null;
  committeeReferredAt: string | null;
  committeePresentedAt: string | null;
  committeeProcessedAt: string | null;
  committeeResult: string | null;
  lawReferredAt: string | null;
  lawProcessedAt: string | null;
  lawResult: string | null;
  plenaryResolvedAt: string | null;
  plenaryConfName: string | null;
  plenaryResult: string | null;
  govTransferredAt: string | null;
  promulgatedAt: string | null;
  promulgationNo: string | null;
  promulgatedLawName: string | null;
};

export type PartyBreakdown = {
  partyId: number | null;
  partyName: string;
  color: string;
  logo: string | null;
  yea: number;
  nay: number;
  abstain: number;
  absent: number;
  majority: Choice | null;
  /** 이 표결에서 정당 집단 불참으로 판정됨 (mv_party_boycott) */
  boycott: boolean;
};

export type MemberVote = {
  monaCd: string;
  name: string;
  partyId: number | null;
  partyName: string;
  color: string;
  logo: string | null;
  district: string | null;
  /** 초선·재선 등 (그 대수 기준) */
  reelection: string | null;
  /** 줄인 사진 경로(public 기준) */
  photo: string | null;
  choice: Choice;
  deviated: boolean;
  /** 불참이고, 소속 정당이 이 표결에서 집단 불참 */
  boycott: boolean;
};

export async function getRollCall(id: number) {
  "use cache";
  cached();
  return apiDetail<{ detail: RollCallDetail; parties: PartyBreakdown[]; members: MemberVote[] }>(ROUTES.getRollCall(id));
}

// ---------- 의원 ----------

export type MemberFilter = { age: number; q?: string; party?: number; sort?: string; page: number };

export type MemberListItem = {
  monaCd: string;
  name: string;
  nameHanja: string | null;
  district: string | null;
  electType: string | null;
  reelection: string | null;
  partyId: number | null;
  partyName: string;
  color: string;
  partyLogo: string | null;
  photo: string | null;
  total: number;
  participation: number | null;
  deviationRate: number | null;
  deviations: number;
};

/** 대수별 의원 목록. 정당은 그 대수 임기 마지막 구간의 정당 */
export async function getMembers(f: MemberFilter) {
  "use cache";
  cached();
  return api<{ rows: MemberListItem[]; total: number }>(ROUTES.getMembers(f));
}

export type PartyOption = { id: number; name: string; color: string; logo: string | null; members: number };

/** 대수별 정당 선택지: 그 대수에 소속 구간이 있는 정당 */
export async function getPartyOptions(age: number) {
  "use cache";
  cached();
  return api<PartyOption[]>(ROUTES.getPartyOptions(age));
}

export type MemberProfile = {
  monaCd: string;
  name: string;
  nameHanja: string | null;
  nameEn: string | null;
  birthDate: string | null;
  photo: string | null;
  links: MemberLink[];
  terms: {
    age: number;
    district: string | null;
    electType: string | null;
    reelection: string | null;
    termStart: string | null;
    termEnd: string | null;
    total: number;
    participation: number | null;
    deviationRate: number | null;
    deviations: number;
    yea: number;
    nay: number;
    abstain: number;
    absent: number;
    /** 불참 중 소속 정당 집단 불참에 해당하는 건수 */
    boycottAbsent: number;
  }[];
  memberships: { age: number; partyId: number; partyName: string; color: string; logo: string | null; start: string; end: string | null }[];
};

export async function getMember(monaCd: string): Promise<MemberProfile | null> {
  "use cache";
  cached();
  return apiDetail<MemberProfile>(ROUTES.getMember(monaCd));
}

export type MemberVoteRecord = {
  rollCallId: number;
  date: string;
  billName: string;
  result: string | null;
  choice: Choice;
  partyName: string;
  partyMajority: Choice | null;
  deviated: boolean;
  boycott: boolean;
};

export async function getMemberVotes(monaCd: string, age: number, opts: { onlyDeviations: boolean; page: number }) {
  "use cache";
  cached();
  // 주소의 의원 코드가 잘못되었으면 기존처럼 빈 목록
  return (await apiDetail<{ rows: MemberVoteRecord[]; total: number }>(ROUTES.getMemberVotes(monaCd, age, opts))) ?? { rows: [], total: 0 };
}

// ---------- 정당 ----------

export type PartySummary = {
  id: number;
  name: string;
  color: string;
  logo: string | null;
  members: number;
  rollCalls: number;
  cohesion: number | null;
};

/** 정당 결집도(Rice index): 표결별 |찬성-반대|/(찬성+반대)의 평균. 찬반 투표자 2명 이상인 표결만(1명이면 항상 1이라 뜻이 없다) */
export async function getParties(age: number) {
  "use cache";
  cached();
  return api<PartySummary[]>(ROUTES.getParties(age));
}

export type PartyDetail = {
  party: { id: number; name: string; key: string; color: string; logo: string | null };
  ages: { age: number; members: number; rollCalls: number; cohesion: number | null }[];
  agreement: { partyId: number; name: string; color: string; logo: string | null; shared: number; agreeRate: number }[];
  deviators: { monaCd: string; name: string; deviations: number; base: number; rate: number }[];
  members: { monaCd: string; name: string; district: string | null; start: string; end: string | null }[];
  /** 월별 결집도 (그 달 표결이 5건 이상인 달만) */
  trend: { month: string; cohesion: number; rollCalls: number }[];
};

export async function getParty(id: number, age: number): Promise<PartyDetail | null> {
  "use cache";
  cached();
  return apiDetail<PartyDetail>(ROUTES.getParty(id, age));
}

export async function getOverview(age: number) {
  "use cache";
  cached();
  return api<{ rollCalls: number; withVotes: number; members: number; splits: number; lastDate: string | null }>(ROUTES.getOverview(age));
}

// ---------- 방법론 ----------

export type MethodologyStats = {
  ages: { age: number; rollCalls: number; contested: number; dissent: number; partySplit: number; boycott: number }[];
  /** 대수 × 정당별 집단 불참 건수 (기본 기준) */
  boycottsByParty: { age: number; partyName: string; color: string; logo: string | null; n: number }[];
  /** 정당 불참 비율 임계값별 집단 불참 건수(표결×정당). 다른 조건은 기본값 그대로 */
  sensitivity: { age: number; threshold: number; n: number }[];
};

export async function getMethodologyStats(thresholds: readonly number[]): Promise<MethodologyStats> {
  "use cache";
  cached();
  return api<MethodologyStats>(ROUTES.getMethodologyStats([...thresholds]));
}

// ---------- 지역구 찾기 ----------

export type PlaceOptions = {
  sidos: string[];
  sigungus: string[];
  dongs: { code: string; emd: string }[];
};

/** 선택 단계별 목록. sido를 주면 그 시도의 시군구, sigungu까지 주면 그 시군구의 읍면동 */
export async function getPlaceOptions(sido?: string, sigungu?: string): Promise<PlaceOptions> {
  "use cache";
  cached();
  return api<PlaceOptions>(ROUTES.getPlaceOptions(sido, sigungu));
}

export type PlaceMember = {
  monaCd: string;
  name: string;
  photo: string | null;
  partyName: string;
  color: string;
  partyLogo: string | null;
  termStart: string | null;
  termEnd: string | null;
};

export type PlaceDistrict = {
  age: number;
  district: string;
  label: string;
  /** 고른 곳과 겹치는 면적 비율 (시군구 단위로 고른 경우 1) */
  share: number;
  partial: boolean;
  approx: boolean;
  members: PlaceMember[];
};

export type PlaceResult = {
  /** 읍면동을 더 골라야 하는지 (시군구 안에서 선거구가 나뉨) */
  needsDong: boolean;
  /** 시군구 안의 선거구 수 (대수별) */
  districtsByAge: Record<number, number>;
  dong: { code: string; sido: string; sigungu: string; emd: string } | null;
  results: PlaceDistrict[];
};

/** 고른 곳(시군구 또는 읍면동)의 대수별 선거구와 의원 */
export async function getPlaceDistricts(sido: string, sigungu: string, code?: string): Promise<PlaceResult | null> {
  "use cache";
  cached();
  return apiDetail<PlaceResult>(ROUTES.getPlaceDistricts(sido, sigungu, code));
}

// ---------- 표결 지도 ----------
// 기본은 1차원 모형(variant=base). 화면에서 2차원, 집단 불참을 반대로 본 모형으로 바꿔 볼 수 있다. docs/plan-v2.md 4.4

/** 화면에서 고르는 지도 설정. URL의 dim=2, boycott=nay */
export type MapOptions = { dims: 1 | 2; boycottNay: boolean };
export const DEFAULT_MAP_OPTIONS: MapOptions = { dims: 1, boycottNay: false };

export function mapVariant(o: MapOptions): string {
  return `${o.boycottNay ? "boycott_nay" : "base"}${o.dims === 2 ? "_2d" : ""}`;
}

/** URL 검색 값에서 지도 설정 읽기 */
export function parseMapOptions(sp: Record<string, string | string[] | undefined>): MapOptions {
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  return { dims: first(sp.dim) === "2" ? 2 : 1, boycottNay: first(sp.boycott) === "nay" };
}

export type MapModel = {
  modelId: string;
  age: number;
  dims: 1 | 2;
  boycottNay: boolean;
  /** 2차원 분할선 법선에 쓰는 (w2/w1)². 1차원이면 1 */
  wr: number;
  correctClass: number;
  apre: number;
  rollCallsUsed: number;
  rollCallsTotal: number;
  legislators: number;
  computedAt: string;
};

export type MapPoint = {
  monaCd: string;
  name: string;
  partyId: number | null;
  partyName: string;
  color: string;
  logo: string | null;
  x: number;
  /** 2차원 모형일 때만 */
  y: number | null;
  nVotes: number;
};

export type VoteMapData = { model: MapModel; points: MapPoint[]; excluded: number };

/** 대수별 모형과 의원 좌표. 정당은 그 대수 마지막 소속 정당 */
export async function getVoteMap(age: number, options: MapOptions = DEFAULT_MAP_OPTIONS): Promise<VoteMapData | null> {
  "use cache";
  cached();
  return apiMaybe<VoteMapData>(ROUTES.getVoteMap(age, options));
}

export type Cutline = { m1: number; s1: number; m2: number; s2: number; pre: number | null; correct: number; wrong: number };

/** 표결의 분할점(선) 모수. 모형에서 빠진 표결(만장일치에 가까움)이면 null */
export async function getCutline(rollCallId: number, age: number, options: MapOptions = DEFAULT_MAP_OPTIONS): Promise<Cutline | null> {
  "use cache";
  cached();
  return apiDetail<Cutline>(ROUTES.getCutline(rollCallId, age, options));
}

export type DividingVote = {
  id: number;
  billName: string;
  date: string;
  result: string | null;
  pre: number | null;
  minority: number;
  m1: number;
  m2: number;
  s1: number;
  s2: number;
};

/**
 * 의원을 가장 잘 가르는 표결: 소수 의견이 20명 이상이고 분할점(선)이 지도 안쪽에 있는 표결을 PRE·소수 의견 순으로.
 * 2차원이면 가로(1차원)로 가르는 표결과 세로(2차원)로 가르는 표결을 나눠 각각 limit건.
 */
export async function getDividingVotes(
  age: number,
  options: MapOptions = DEFAULT_MAP_OPTIONS,
  limit = 10,
): Promise<{ dim1: DividingVote[]; dim2: DividingVote[] }> {
  "use cache";
  cached();
  return api<{ dim1: DividingVote[]; dim2: DividingVote[] }>(ROUTES.getDividingVotes(age, options, limit));
}

/** 방법론 페이지용: 대수별 모형 적합도와 민감도(기본 모형과 1차원 좌표 상관) */
export type MapFitRow = {
  age: number;
  variant: string;
  dims: number;
  legislators: number;
  rollCallsUsed: number;
  rollCallsTotal: number;
  correctClass: number[];
  apre: number[];
  r1: number | null;
  /** 2차원 변형 모형과 2차원 기본 모형의 2차원 좌표 상관 */
  r2: number | null;
};

export async function getMapFits(): Promise<MapFitRow[]> {
  "use cache";
  cached();
  return api<MapFitRow[]>(ROUTES.getMapFits());
}

/** 지역 찾기의 이동 대상. URL(sido, sigungu, dong)에 그대로 넣는다 */
export type PlaceTarget = { sido: string; sigungu: string; dong: string | null };

export type DistrictExample = PlaceTarget & { key: string; label: string };

/** 예시 선거구 버튼. keys는 22대 선거구 키(districts.district) */
export async function getDistrictExamples(keys: string[]): Promise<DistrictExample[]> {
  "use cache";
  cached();
  return api<DistrictExample[]>(ROUTES.getDistrictExamples(keys));
}

export type PlaceHit =
  | (PlaceTarget & { kind: "place"; label: string })
  | (PlaceTarget & { kind: "member"; label: string; name: string; partyName: string; color: string; partyLogo: string | null });

/** 지역 이름(시도·시군구·읍면동)과 22대 지역구 의원 이름으로 찾는다. 띄어쓰기는 무시한다 */
export async function searchPlaces(q: string): Promise<PlaceHit[]> {
  "use cache";
  cached();
  if (!q.replace(/\s+/g, "")) return [];
  return api<PlaceHit[]>(ROUTES.searchPlaces(q));
}
