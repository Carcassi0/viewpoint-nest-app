/**
 * 기존 앱 조회 함수로 비교 기준 스냅샷을 만든다 (설계 문서 6장 1번).
 * 케이스마다 두 번 실행해 결과가 흔들리는지(정렬 미정 등) 확인하고, 정규화한 결과를 snapshots/<id>.json에 쓴다.
 * 함수가 던진 오류도 { "__error": 메시지 }로 기록한다(새 API도 같은 경우에 오류로 응답해야 한다).
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import * as queries from '@/lib/queries';
import * as billQueries from '@/lib/bill/queries';
import * as committeeQueries from '@/lib/committee/queries';
import * as storyQueries from '@/lib/story/queries';
import * as quizData from '@/lib/quiz/data';
import * as seoQueries from '@/lib/seo/queries';
import { sql } from '@/lib/db';
import { CASES } from './cases';
import { normalize } from './normalize';

type Fn = (...args: unknown[]) => Promise<unknown>;
const registry: Record<string, Fn> = Object.fromEntries(
  Object.entries({ ...queries, ...billQueries, ...committeeQueries, ...storyQueries, ...quizData, ...seoQueries }).filter(
    ([, v]) => typeof v === 'function',
  ),
) as Record<string, Fn>;

const OUT = path.join(import.meta.dirname, 'snapshots');

async function run(fn: Fn, args: unknown[]) {
  try {
    return await fn(...args);
  } catch (e) {
    return { __error: (e as Error).message };
  }
}

describe('기존 조회 함수 캡처', () => {
  const unstable: string[] = [];

  beforeAll(() => {
    rmSync(OUT, { recursive: true, force: true });
    mkdirSync(OUT, { recursive: true });
  });

  afterAll(async () => {
    const legacyRev = execFileSync('git', ['-C', path.resolve(import.meta.dirname, '../..'), 'log', '-1', '--format=%H', '--', 'reference/legacy-app'], {
      encoding: 'utf8',
    }).trim();
    const manifest = {
      capturedAt: new Date().toISOString(),
      database: 'viewpoint_ref (기존 앱 덤프 2026-12-06 복원)',
      legacyCopyCommit: legacyRev,
      cases: CASES.length,
      unstable,
    };
    writeFileSync(path.join(OUT, '_manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
    await sql.end();
  });

  it('모든 케이스의 함수가 기존 코드에 있다', () => {
    const missing = CASES.filter((c) => !registry[c.fn]).map((c) => `${c.id}: ${c.fn}`);
    expect(missing).toEqual([]);
  });

  it('케이스 id가 겹치지 않는다', () => {
    const ids = CASES.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  for (const c of CASES) {
    it(c.id, async () => {
      const fn = registry[c.fn];
      const first = normalize(await run(fn, c.args), c.unordered);
      const second = normalize(await run(fn, c.args), c.unordered);
      if (!isDeepStrictEqual(first, second)) unstable.push(c.id);
      writeFileSync(path.join(OUT, `${c.id}.json`), JSON.stringify(first, null, 2) + '\n');
      expect(second, `${c.id}: 두 번 실행한 결과가 다름 (unordered 지정 필요)`).toEqual(first);
    });
  }
});
