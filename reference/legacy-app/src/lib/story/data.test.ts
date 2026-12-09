/**
 * 기획 글 내장 컴포넌트의 기준일(asOf) 규칙 확인 (docs/plan-v2.md 7.3).
 * - 기준일 이후 표결은 어떤 집계에도 들어가지 않는다.
 * - 기준일 이후 표결 한 건을 인용하면 "after"가 된다.
 * - 기준일 집계가 기존 지표(mv_member_stats)와 같은 정의다: 마지막 날을 기준일로 하면 숫자가 같다.
 * DB가 없으면 건너뛴다.
 */
import path from "node:path";
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";
import {
  assertAsOf,
  fetchBoycottByParty,
  fetchBoycottByYear,
  fetchBoycottDays,
  fetchBoycottOverview,
  fetchDeviationByParty,
  fetchDeviationLeaders,
  fetchDeviationOverview,
  fetchMember,
  fetchMostDeviatedVotes,
  fetchRollCall,
} from "./data";

describe("기준일 형식", () => {
  it("YYYY-MM-DD만 받는다", () => {
    expect(() => assertAsOf("2025-01-01")).not.toThrow();
    expect(() => assertAsOf("2025-1-1")).toThrow();
    expect(() => assertAsOf("2025-01-01'; drop table votes; --")).toThrow();
  });
});

const root = path.resolve(import.meta.dirname, "../../..");
for (const f of [".env.local", ".env"]) {
  try {
    if (!process.env.DATABASE_URL) process.loadEnvFile(path.join(root, f));
  } catch {
    // 파일 없음
  }
}
const url = process.env.DATABASE_URL;
const sql = url ? postgres(url, { max: 1, onnotice: () => {}, connect_timeout: 3 }) : null;

async function dbReady() {
  if (!sql) return false;
  try {
    const [r] = await sql`select count(*)::int n from roll_calls where age = 22`;
    return r.n > 0;
  } catch {
    return false;
  }
}

afterAll(async () => {
  await sql?.end();
});

describe("기준일 규칙 (DB)", async () => {
  const ready = await dbReady();
  const DATE = ready ? sql!`coalesce((rc.voted_at at time zone 'Asia/Seoul')::date, rc.proc_date)` : (null as never);

  it.skipIf(!ready)("기준일 이후 표결은 'after', 기준일 당일 표결은 'ok'", async () => {
    const [last] = await sql!<{ id: number; date: string }[]>`
      select rc.id, to_char(${DATE}, 'YYYY-MM-DD') date from roll_calls rc where rc.age = 22 order by ${DATE} desc, rc.id desc limit 1`;
    const before = dayBefore(last.date);
    const after = await fetchRollCall(sql!, last.id, before);
    expect(after).toEqual({ status: "after", id: last.id, date: last.date, asOf: before });
    const ok = await fetchRollCall(sql!, last.id, last.date);
    expect(ok.status).toBe("ok");
    expect(await fetchRollCall(sql!, -1, last.date)).toEqual({ status: "missing", id: -1 });
  });

  it.skipIf(!ready)("대수 시작 전날을 기준일로 하면 그 대수 집계는 비어 있다", async () => {
    const [first] = await sql!<{ date: string }[]>`
      select to_char(min(${DATE}), 'YYYY-MM-DD') date from roll_calls rc where rc.age = 22`;
    const asOf = dayBefore(first.date);
    expect((await fetchDeviationOverview(sql!, asOf)).some((r) => r.age === 22)).toBe(false);
    expect((await fetchBoycottOverview(sql!, asOf)).some((r) => r.age === 22)).toBe(false);
    expect(await fetchDeviationByParty(sql!, { age: 22, asOf, minBase: 1 })).toEqual([]);
    expect(await fetchDeviationLeaders(sql!, { age: 22, asOf, minBase: 1 })).toEqual([]);
    expect(await fetchMostDeviatedVotes(sql!, { age: 22, asOf })).toEqual([]);
    expect(await fetchBoycottByParty(sql!, { age: 22, asOf })).toEqual([]);
    expect(await fetchBoycottDays(sql!, { age: 22, asOf })).toEqual([]);
  });

  it.skipIf(!ready)("중간 기준일의 집계는 그날까지 표결만으로 직접 센 값과 같다", async () => {
    const asOf = "2025-06-30";
    const [direct] = await sql!<{ n: number; boy: number }[]>`
      select count(*)::int n,
        count(*) filter (where exists (select 1 from mv_party_boycott b where b.roll_call_id = rc.id and b.is_boycott))::int boy
      from roll_calls rc where rc.age = 22 and ${DATE} <= ${asOf}`;
    const dev = (await fetchDeviationOverview(sql!, asOf)).find((r) => r.age === 22)!;
    const boy = (await fetchBoycottOverview(sql!, asOf)).find((r) => r.age === 22)!;
    expect(dev.rollCalls).toBe(direct.n);
    expect(boy.rollCalls).toBe(direct.n);
    expect(boy.boycottRollCalls).toBe(direct.boy);

    const days = await fetchBoycottDays(sql!, { age: 22, asOf, limit: 1000 });
    expect(days.every((d) => d.date <= asOf)).toBe(true);
    expect(days.reduce((s, d) => s + d.boycottRollCalls, 0)).toBe(direct.boy);

    const votes = await fetchMostDeviatedVotes(sql!, { age: 22, asOf, limit: 50 });
    expect(votes.every((v) => v.date <= asOf)).toBe(true);

    const years = await fetchBoycottByYear(sql!, asOf);
    expect(Math.max(...years.map((y) => y.year))).toBe(2025);
  });

  it.skipIf(!ready)("마지막 표결일을 기준일로 하면 기존 지표(mv_member_stats)와 같다", async () => {
    const [last] = await sql!<{ date: string }[]>`select to_char(max(${DATE}), 'YYYY-MM-DD') date from roll_calls rc`;
    const [mv] = await sql!<{ dev: number; base: number }[]>`
      select sum(deviations)::int dev, sum(deviation_base)::int base from mv_member_stats where age = 22`;
    const dev = (await fetchDeviationOverview(sql!, last.date)).find((r) => r.age === 22)!;
    expect(dev.deviations).toBe(mv.dev);
    expect(dev.base).toBe(mv.base);

    const [top] = await fetchDeviationLeaders(sql!, { age: 22, asOf: last.date, minBase: 100, limit: 1 });
    const [s] = await sql!<{ deviations: number; deviation_base: number }[]>`
      select deviations, deviation_base from mv_member_stats where mona_cd = ${top.monaCd} and age = 22`;
    expect(top.deviations).toBe(s.deviations);
    expect(top.base).toBe(s.deviation_base);

    const m = await fetchMember(sql!, { monaCd: top.monaCd, age: 22, asOf: last.date });
    expect(m?.deviations).toBe(s.deviations);
    expect(m?.deviationBase).toBe(s.deviation_base);
  });

  it.skipIf(!ready)("의원 요약도 기준일 뒤 표결을 세지 않는다", async () => {
    const [top] = await fetchDeviationLeaders(sql!, { age: 22, asOf: "2099-12-31", minBase: 100, limit: 1 });
    const early = await fetchMember(sql!, { monaCd: top.monaCd, age: 22, asOf: "2024-12-31" });
    const [direct] = await sql!<{ n: number }[]>`
      select count(*)::int n from votes v join roll_calls rc on rc.id = v.roll_call_id
      where v.mona_cd = ${top.monaCd} and rc.age = 22 and ${DATE} <= '2024-12-31'`;
    expect(early?.rollCalls ?? 0).toBe(direct.n);
  });
});

function dayBefore(date: string) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}
