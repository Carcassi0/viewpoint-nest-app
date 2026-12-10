/**
 * 브리핑 시드(seed/briefings/*.json, SeedBriefings 마이그레이션이 넣는 값) 확인.
 * 기존 앱 src/lib/briefing/briefings.test.ts를 옮겼다: 공개된 브리핑은 meta 규칙에 맞고, 본문 숫자가 모두 그 주 data에 있다.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { checkBriefing } from './check.js';

type Seed = {
  week: string;
  from: string;
  to: string;
  data: unknown;
  meta: { week: string; asOf: string; date: string; status: string } | null;
  body: string | null;
};

const dir = resolve(import.meta.dirname, '../../seed/briefings');
const seeds = readdirSync(dir)
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(readFileSync(resolve(dir, f), 'utf8')) as Seed);
const published = seeds.filter((s) => s.meta?.status === 'published');

describe('브리핑 시드', () => {
  it('공개된 브리핑이 있다', () => expect(published.length).toBeGreaterThan(0));

  it.each(published.map((s) => [s.week, s] as const))(
    '%s meta: 주가 같고, 기준일은 그 주 일요일, 게시일은 그 뒤',
    (_week, s) => {
      expect(s.meta!.week).toBe(s.week);
      expect(s.meta!.asOf).toBe(s.to);
      expect(s.meta!.date >= s.meta!.asOf).toBe(true);
    },
  );

  it.each(published.map((s) => [s.week, s] as const))(
    '%s 본문 숫자가 모두 그 주 data에 있다',
    (_week, s) => {
      expect(checkBriefing(s.body!, s.data).unknown).toEqual([]);
    },
  );
});
