/**
 * 기존 조회 함수 호출(fn, args) → Nest API 요청 주소.
 * 조회 비교(apps/api/test/parity.e2e-spec.ts)와 프론트(apps/web/src/lib/api.ts)가 함께 쓴다.
 *
 * 응답 규칙
 * - 200: 기존 함수의 반환값과 같은 JSON
 * - 404: 기존 함수가 null을 돌려준 경우(없는 표결·의원 등)
 * - 400: 기존 함수가 예외를 던진 입력(기준일 형식 등). message가 기존 예외 메시지와 같다
 */
type Q = Record<string, string | number | boolean | undefined | null>;
type MapOpts = { dims: 1 | 2; boycottNay: boolean };

function qs(q: Q): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== null && v !== false) p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
}

const map = (o?: MapOpts): Q => ({ dim: o?.dims === 2 ? 2 : undefined, boycott: o?.boycottNay ? 'nay' : undefined });
const enc = encodeURIComponent;

export const ROUTES = {
  // 표결
  getRollCalls: (f: Q) => `/roll-calls${qs(f)}`,
  getBillKinds: (age: number) => `/roll-calls/kinds${qs({ age })}`,
  getRollCall: (id: number) => `/roll-calls/${id}`,
  getCutline: (id: number, age: number, o?: MapOpts) => `/roll-calls/${id}/cutline${qs({ age, ...map(o) })}`,

  // 의원
  getMembers: (f: Q) => `/members${qs(f)}`,
  getMember: (monaCd: string) => `/members/${enc(monaCd)}`,
  getMemberVotes: (monaCd: string, age: number, o: { onlyDeviations: boolean; page: number }) =>
    `/members/${enc(monaCd)}/votes${qs({ age, deviations: o.onlyDeviations, page: o.page })}`,

  // 정당
  getParties: (age: number) => `/parties${qs({ age })}`,
  getPartyOptions: (age: number) => `/parties/options${qs({ age })}`,
  getParty: (id: number, age: number) => `/parties/${id}${qs({ age })}`,

  // 통계·방법론
  getOverview: (age: number) => `/overview${qs({ age })}`,
  getMethodologyStats: (thresholds: number[]) => `/methodology/stats${qs({ thresholds: thresholds.join(',') })}`,

  // 지역구 찾기
  getPlaceOptions: (sido?: string, sigungu?: string) => `/districts/places${qs({ sido, sigungu })}`,
  getPlaceDistricts: (sido: string, sigungu: string, dong?: string) => `/districts${qs({ sido, sigungu, dong })}`,
  getDistrictExamples: (keys: string[]) => `/districts/examples${qs({ keys: keys.join(',') })}`,
  searchPlaces: (q: string) => `/districts/search${qs({ q })}`,

  // 표결 지도
  getVoteMap: (age: number, o?: MapOpts) => `/map${qs({ age, ...map(o) })}`,
  getDividingVotes: (age: number, o?: MapOpts, limit?: number) => `/map/dividing-votes${qs({ age, ...map(o), limit })}`,
  getMapFits: () => `/map/fits`,

  // 의안·위원회
  getBill: (billId: string) => `/bills/${enc(billId)}`,
  getCommittees: () => `/committees`,
  getCommittee: (id: string) => `/committees/${enc(id)}`,

  // 기획 글·브리핑 내장 데이터 (기준일 asOf까지)
  storyRollCall: (id: number, asOf: string) => `/stories/roll-calls/${id}${qs({ asOf })}`,
  storyRollCallRange: (from: string, to: string, asOf: string, contestedOnly = false) =>
    `/stories/roll-calls${qs({ from, to, asOf, contestedOnly })}`,
  storyDeviationOverview: (asOf: string) => `/stories/deviations/overview${qs({ asOf })}`,
  storyDeviationByParty: (age: number, asOf: string, minBase?: number) =>
    `/stories/deviations/parties${qs({ age, asOf, minBase })}`,
  storyDeviationLeaders: (age: number, asOf: string, minBase?: number, limit?: number, partyId?: number) =>
    `/stories/deviations/members${qs({ age, asOf, minBase, limit, partyId })}`,
  storyMostDeviatedVotes: (age: number, asOf: string, limit?: number) =>
    `/stories/deviations/roll-calls${qs({ age, asOf, limit })}`,
  storyBoycottOverview: (asOf: string) => `/stories/boycotts/overview${qs({ asOf })}`,
  storyBoycottByParty: (age: number, asOf: string) => `/stories/boycotts/parties${qs({ age, asOf })}`,
  storyBoycottDays: (age: number, asOf: string, limit?: number) => `/stories/boycotts/days${qs({ age, asOf, limit })}`,
  storyBoycottByYear: (asOf: string) => `/stories/boycotts/years${qs({ asOf })}`,
  storyMember: (monaCd: string, age: number, asOf: string) => `/stories/members/${enc(monaCd)}${qs({ age, asOf })}`,

  // 주간 브리핑 (공개된 것만. 주 목록은 브리핑이 없는 주 포함)
  getBriefings: () => `/briefings`,
  getBriefingWeeks: () => `/briefings/weeks`,
  getBriefing: (week: string) => `/briefings/${enc(week)}`,

  // 성향 테스트·검색 노출
  getQuizData: () => `/quiz/data`,
  getSitemapIds: () => `/seo/sitemap-ids`,
} satisfies Record<string, (...args: never[]) => string>;

export type RouteName = keyof typeof ROUTES;
