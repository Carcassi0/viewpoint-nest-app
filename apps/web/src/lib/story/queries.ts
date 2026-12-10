import "server-only";
import { api, apiCache, apiMaybe, ROUTES } from "@/lib/api";
import type * as data from "./data";

/**
 * 글 내장 컴포넌트용 캐시 래퍼. 기준일 이전 데이터만 읽으므로 결과가 거의 바뀌지 않는다.
 * 다만 판정 뷰(REFRESH)나 정당 보정이 바뀔 수 있어 영구 캐시 대신 하루 단위로 둔다.
 */
function cached() {
  apiCache("days");
}

export async function storyRollCall(id: number, asOf: string) {
  "use cache";
  cached();
  return api<data.StoryRollCall>(ROUTES.storyRollCall(id, asOf));
}

export async function storyDeviationOverview(asOf: string) {
  "use cache";
  cached();
  return api<data.DeviationOverviewRow[]>(ROUTES.storyDeviationOverview(asOf));
}

export async function storyDeviationByParty(age: number, asOf: string, minBase?: number) {
  "use cache";
  cached();
  return api<data.DeviationPartyRow[]>(ROUTES.storyDeviationByParty(age, asOf, minBase));
}

export async function storyDeviationLeaders(age: number, asOf: string, minBase?: number, limit?: number, partyId?: number) {
  "use cache";
  cached();
  return api<data.DeviationLeader[]>(ROUTES.storyDeviationLeaders(age, asOf, minBase, limit, partyId));
}

export async function storyMostDeviatedVotes(age: number, asOf: string, limit?: number) {
  "use cache";
  cached();
  return api<data.DividedVote[]>(ROUTES.storyMostDeviatedVotes(age, asOf, limit));
}

export async function storyBoycottOverview(asOf: string) {
  "use cache";
  cached();
  return api<data.BoycottOverviewRow[]>(ROUTES.storyBoycottOverview(asOf));
}

export async function storyBoycottByParty(age: number, asOf: string) {
  "use cache";
  cached();
  return api<data.BoycottPartyRow[]>(ROUTES.storyBoycottByParty(age, asOf));
}

export async function storyBoycottDays(age: number, asOf: string, limit?: number) {
  "use cache";
  cached();
  return api<data.BoycottDay[]>(ROUTES.storyBoycottDays(age, asOf, limit));
}

export async function storyBoycottByYear(asOf: string) {
  "use cache";
  cached();
  return api<data.BoycottYearRow[]>(ROUTES.storyBoycottByYear(asOf));
}

export async function storyMember(monaCd: string, age: number, asOf: string) {
  "use cache";
  cached();
  return apiMaybe<data.StoryMember>(ROUTES.storyMember(monaCd, age, asOf));
}

export async function storyRollCallRange(from: string, to: string, asOf: string, contestedOnly = false) {
  "use cache";
  cached();
  return api<data.RangeRollCall[]>(ROUTES.storyRollCallRange(from, to, asOf, contestedOnly));
}
