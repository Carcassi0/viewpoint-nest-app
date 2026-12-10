/**
 * 조회 비교 (설계 문서 6장 1번).
 * 2단계에서 기존 조회 함수로 만든 스냅샷(tools/parity/snapshots)과 Nest API 응답을 케이스마다 비교한다.
 *
 * - DB: PARITY_DATABASE_URL, 없으면 DATABASE_URL(기존 데이터를 넣은 viewpoint. 기준 DB와 해시가 같다).
 * - 응답 → 기존 반환값: 200은 본문, 404는 null, 400은 { __error: message }.
 * - 실수는 상대 오차 1e-12까지 같다고 본다(avg의 합산 순서 차이).
 * - 정렬 키가 같은 행의 순서는 무시한다(tools/parity/ties.ts). 기존 쿼리가 정하지 않은 순서다.
 * - 일부만 돌리기: PARITY_ONLY=rollCall,members npm run test:e2e -- parity
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createApp } from './app.e2e-helper.js';
import { CASES } from '../../../tools/parity/cases.js';
import { normalize } from '../../../tools/parity/normalize.js';
import { ROUTES } from '../../../tools/parity/routes.js';
import { TIES, sortTies } from '../../../tools/parity/ties.js';

if (process.env.PARITY_DATABASE_URL)
  process.env.DATABASE_URL = process.env.PARITY_DATABASE_URL;

const SNAPSHOTS = resolve(
  import.meta.dirname,
  '../../../tools/parity/snapshots',
);
const only = process.env.PARITY_ONLY?.split(',').filter(Boolean);
const cases = only
  ? CASES.filter((c) => only.some((p) => c.id.startsWith(p)))
  : CASES;

const sameFloat = (a: number, b: number) =>
  Math.abs(a - b) <= 1e-12 * Math.max(Math.abs(a), Math.abs(b));

/** 처음으로 다른 곳의 경로와 두 값 (긴 응답의 diff 대신) */
function firstDiff(a: unknown, b: unknown, path = '$'): string | null {
  if (isDeepStrictEqual(a, b)) return null;
  // 실수 평균(avg)은 더하는 순서(실행 계획)에 따라 마지막 자리가 달라질 수 있다
  if (typeof a === 'number' && typeof b === 'number' && sameFloat(a, b))
    return null;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length)
      return `${path}: 길이 ${a.length} ≠ 기대 ${b.length}`;
    for (let i = 0; i < a.length; i++) {
      const d = firstDiff(a[i], b[i], `${path}[${i}]`);
      if (d) return d;
    }
    return null;
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const k of keys) {
      const d = firstDiff(
        (a as Record<string, unknown>)[k],
        (b as Record<string, unknown>)[k],
        `${path}.${k}`,
      );
      if (d) return d;
    }
    return null;
  }
  return `${path}: ${JSON.stringify(a)?.slice(0, 300)} ≠ 기대 ${JSON.stringify(b)?.slice(0, 300)}`;
}

describe('조회 비교: Nest API ↔ 기존 조회 함수 스냅샷', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createApp();
  });

  afterAll(async () => {
    await app?.close();
  });

  // 케이스의 인자는 스냅샷(JSON)에서 오므로 주소 함수를 느슨한 타입으로 부른다.
  const routes = ROUTES as unknown as Record<
    string,
    ((...args: unknown[]) => string) | undefined
  >;

  it('모든 케이스에 API 주소가 있다', () => {
    expect(CASES.filter((c) => !routes[c.fn]).map((c) => c.fn)).toEqual([]);
  });

  for (const c of cases) {
    it(c.id, async () => {
      const url = routes[c.fn]!(...c.args);
      const res = await request(app.getHttpServer()).get(url);
      let actual: unknown;
      if (res.status === 200) actual = res.body;
      else if (
        res.status === 404 &&
        !String(res.body.message).startsWith('Cannot ')
      )
        actual = null;
      else if (res.status === 400) actual = { __error: res.body.message };
      else
        throw new Error(
          `${url}: HTTP ${res.status} ${JSON.stringify(res.body)}`,
        );

      const expected = JSON.parse(
        readFileSync(resolve(SNAPSHOTS, `${c.id}.json`), 'utf8'),
      );
      const ties = TIES[c.fn];
      const diff = firstDiff(
        sortTies(normalize(actual, c.unordered), ties),
        sortTies(expected, ties),
      );
      expect(diff, `${c.id} (${url})`).toBeNull();
    });
  }
});
