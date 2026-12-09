import "server-only";
import { cacheLife } from "next/cache";
import { sql } from "@/lib/db";
import * as data from "./data";

/**
 * 글 내장 컴포넌트용 캐시 래퍼. 기준일 이전 데이터만 읽으므로 결과가 거의 바뀌지 않는다.
 * 다만 판정 뷰(REFRESH)나 정당 보정이 바뀔 수 있어 영구 캐시 대신 하루 단위로 둔다.
 */
function cached() {
  cacheLife("days");
}

export async function storyRollCall(id: number, asOf: string) {
  "use cache";
  cached();
  return data.fetchRollCall(sql, id, asOf);
}

export async function storyDeviationOverview(asOf: string) {
  "use cache";
  cached();
  return data.fetchDeviationOverview(sql, asOf);
}

export async function storyDeviationByParty(age: number, asOf: string, minBase?: number) {
  "use cache";
  cached();
  return data.fetchDeviationByParty(sql, { age, asOf, minBase });
}

export async function storyDeviationLeaders(age: number, asOf: string, minBase?: number, limit?: number, partyId?: number) {
  "use cache";
  cached();
  return data.fetchDeviationLeaders(sql, { age, asOf, minBase, limit, partyId });
}

export async function storyMostDeviatedVotes(age: number, asOf: string, limit?: number) {
  "use cache";
  cached();
  return data.fetchMostDeviatedVotes(sql, { age, asOf, limit });
}

export async function storyBoycottOverview(asOf: string) {
  "use cache";
  cached();
  return data.fetchBoycottOverview(sql, asOf);
}

export async function storyBoycottByParty(age: number, asOf: string) {
  "use cache";
  cached();
  return data.fetchBoycottByParty(sql, { age, asOf });
}

export async function storyBoycottDays(age: number, asOf: string, limit?: number) {
  "use cache";
  cached();
  return data.fetchBoycottDays(sql, { age, asOf, limit });
}

export async function storyBoycottByYear(asOf: string) {
  "use cache";
  cached();
  return data.fetchBoycottByYear(sql, asOf);
}

export async function storyMember(monaCd: string, age: number, asOf: string) {
  "use cache";
  cached();
  return data.fetchMember(sql, { monaCd, age, asOf });
}

export async function storyRollCallRange(from: string, to: string, asOf: string, contestedOnly = false) {
  "use cache";
  cached();
  return data.fetchRollCallRange(sql, { from, to, asOf, contestedOnly });
}
