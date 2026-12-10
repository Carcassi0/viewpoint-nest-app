import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { ROUTES } from "@contracts/routes";

/**
 * Nest API 클라이언트. 조회 함수(lib/*queries.ts)는 시그니처를 그대로 두고 안에서 이것만 부른다.
 * 주소는 packages/contracts/src/routes.ts(조회 비교 테스트와 같은 목록)에서 만든다.
 *
 * 응답 규칙(같은 파일 주석 참고)
 * - 200 → 본문
 * - 404 → null (없는 표결·의원 등. 기존 함수가 null을 돌려주던 경우)
 * - 400 → 기존 함수가 던지던 것과 같은 메시지로 예외. 단 `badInputIsNull`이면 null(주소에 잘못된 id가 들어온 상세 페이지)
 */
const BASE = (process.env.API_URL ?? "http://localhost:4000").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly path: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(path: string, badInputIsNull: boolean): Promise<T | null> {
  const res = await fetch(BASE + path, { headers: { accept: "application/json" } });
  if (res.ok) return (await res.json()) as T;

  const body = (await res.json().catch(() => null)) as { message?: unknown } | null;
  const message = typeof body?.message === "string" ? body.message : res.statusText;
  // 주소 자체가 없는 404("Cannot GET …")는 API와 프론트가 어긋난 것이라 null로 숨기지 않는다
  if (res.status === 404 && !message.startsWith("Cannot ")) return null;
  if (res.status === 400 && badInputIsNull) return null;
  throw new ApiError(res.status, message, path);
}

/** 늘 값이 있는 조회(목록·집계). 404도 오류로 본다. 예: `api<RollCallListItem[]>(ROUTES.getRollCalls(f))` */
export async function api<T>(path: string): Promise<T> {
  const value = await request<T>(path, false);
  if (value === null) throw new ApiError(404, "응답이 비어 있어요", path);
  return value;
}

/** 없으면 null을 돌려주는 조회 */
export function apiMaybe<T>(path: string): Promise<T | null> {
  return request<T>(path, false);
}

/** 상세 페이지 조회: 없거나 주소의 id가 잘못되었으면 null */
export function apiDetail<T>(path: string): Promise<T | null> {
  return request<T>(path, true);
}

export { ROUTES };

/** API에서 받은 데이터의 캐시 태그. 수집이 끝나면 /api/revalidate가 이 태그를 비운다 */
export const API_TAG = "api";

/**
 * `"use cache"` 함수 안에서 부른다: 수명(cacheLife)을 정하고 API 태그를 붙인다.
 * 데이터는 하루 한 번 수집되므로 기본은 1시간, 기준일에 묶인 기획 글 데이터는 하루.
 */
export function apiCache(profile: "hours" | "days") {
  // 프로필 이름마다 따로 선언된 타입(.next/types)이라 이름을 그대로 넘긴다
  if (profile === "days") cacheLife("days");
  else cacheLife("hours");
  cacheTag(API_TAG);
}
