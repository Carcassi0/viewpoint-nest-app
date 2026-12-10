/**
 * 기획 글(content/stories) 내장 컴포넌트가 읽는 데이터의 모양.
 *
 * 모든 집계는 글의 기준일(asOf)까지의 표결만 센다(docs/plan-v2.md 7.1). 계산은 API(apps/api/src/stories)가 하고,
 * 화면은 ./queries.ts의 캐시 래퍼로 받는다. 기준일 규칙 테스트는 apps/api/test/stories-asof.e2e-spec.ts.
 */


export const ASOF_RE = /^\d{4}-\d{2}-\d{2}$/;

// ---------- 표결 한 건 ----------

export type StoryChoice = "yea" | "nay" | "abstain" | "absent";

export type StoryRollCall =
  | { status: "missing"; id: number }
  | { status: "after"; id: number; date: string; asOf: string }
  | {
      status: "ok";
      id: number;
      age: number;
      billName: string;
      date: string;
      result: string | null;
      parties: { partyId: number | null; partyName: string; color: string; logo: string | null; yea: number; nay: number; abstain: number; absent: number; boycott: boolean }[];
      members: { monaCd: string; name: string; partyName: string; partyColor: string; choice: StoryChoice }[];
    };

// ---------- 정당 다수와 다르게 투표 (이탈) ----------
// 정의는 mv_member_stats와 같다: 본인이 찬·반을 했고 표결 당시 정당에 다수 의견이 있는 표결이 분모, 무소속 제외.

export type DeviationOverviewRow = {
  age: number;
  rollCalls: number;
  rollCallsWithDeviation: number;
  deviations: number;
  /** 그중 정당 간 대립 표결(mv_roll_call_summary.party_split)에서 나온 이탈 표 */
  splitDeviations: number;
  base: number;
  rate: number;
};

export type DeviationPartyRow = { partyId: number; partyName: string; color: string; logo: string | null; deviations: number; base: number; rate: number };

export type DeviationLeader = { monaCd: string; name: string; partyName: string; color: string; logo: string | null; deviations: number; base: number; rate: number };

/** 목록에서 정당을 표시할 때 쓰는 최소 정보 (이름은 로고의 대체 텍스트) */
export type PartyRef = { name: string; color: string; logo: string | null };

export type DividedVote = { id: number; billName: string; date: string; result: string | null; deviations: number; parties: (PartyRef & { n: number })[] };

// ---------- 정당 집단 불참 ----------
// 판정은 mv_party_boycott(docs/plan-v2.md 2.1)을 그대로 쓴다.

export type BoycottOverviewRow = { age: number; rollCalls: number; boycottRollCalls: number; days: number };

export type BoycottPartyRow = { partyId: number; partyName: string; color: string; logo: string | null; boycotts: number; days: number; rollCalls: number };

export type BoycottDay = { date: string; parties: PartyRef[]; boycottRollCalls: number; rollCalls: number; firstRollCallId: number };

export type BoycottYearRow = { year: number; rollCalls: number; boycottRollCalls: number };

// ---------- 의원 한 명 ----------

export type StoryMember = {
  monaCd: string;
  name: string;
  photo: string | null;
  district: string | null;
  partyName: string;
  color: string;
  logo: string | null;
  rollCalls: number;
  yea: number;
  nay: number;
  abstain: number;
  absent: number;
  deviations: number;
  deviationBase: number;
  boycottAbsent: number;
};

// ---------- 기간 표결 목록 (주간 브리핑) ----------

export type RangeRollCall = {
  id: number;
  billName: string;
  date: string;
  result: string | null;
  yea: number;
  nay: number;
  abstain: number;
  absent: number;
  contested: string[];
};
