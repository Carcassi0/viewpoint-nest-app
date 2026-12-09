/**
 * 지표 뷰 SQL 테스트 (docs/plan.md 3장: SQL을 지표 기준으로 삼는다).
 *
 * 로컬 Postgres에 임시 스키마를 만들어 마이그레이션의 뷰 정의를 그대로 실행하고,
 * 작은 고정 데이터로 판정 경계를 확인한 뒤 트랜잭션을 되돌린다. DB가 없으면 건너뛴다.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "..");
// Next의 loadEnvConfig는 테스트 모드에서 .env.local을 읽지 않으므로 직접 읽는다
for (const f of [".env.local", ".env"]) {
  try {
    if (!process.env.DATABASE_URL) process.loadEnvFile(path.join(root, f));
  } catch {
    // 파일 없음
  }
}

const url = process.env.DATABASE_URL;
const sql = url ? postgres(url, { max: 1, onnotice: () => {}, connect_timeout: 3 }) : null;
const reachable = sql ? await sql`select 1`.then(() => true, () => false) : false;

afterAll(async () => {
  await sql?.end();
});

/** 마이그레이션 파일을 statement-breakpoint 단위로 나눈다 */
function statements(file: string) {
  return readFileSync(path.join(root, "db/migrations", file), "utf8")
    .split("--> statement-breakpoint")
    .map((s) => s.trim())
    .filter(Boolean);
}

type PartyCounts = Record<string, { yea?: number; nay?: number; abstain?: number; absent?: number }>;
type Fixture = Record<number, PartyCounts>; // roll_call_id → 정당 key → 선택별 인원

type Result = {
  boycott: { roll_call_id: number; key: string; is_boycott: boolean }[];
  contested: { roll_call_id: number; reasons: string[] }[];
};

class Rollback extends Error {}

/** 격리된 스키마에서 fixture를 넣고 뷰를 만든 뒤 결과를 읽고 되돌린다 */
async function run(fixture: Fixture): Promise<Result> {
  let result: Result | undefined;
  await sql!
    .begin(async (tx) => {
      await tx`create schema vp_test`;
      await tx`set local search_path = vp_test, public`;
      for (const t of ["parties", "roll_calls", "votes"]) {
        await tx.unsafe(`create table vp_test.${t} (like public.${t} including defaults)`);
      }
      const keys = [...new Set(Object.values(fixture).flatMap((p) => Object.keys(p)))];
      for (const [i, key] of keys.entries()) {
        await tx`insert into vp_test.parties (id, key, name) values (${i + 1}, ${key}, ${key})`;
      }
      for (const [rcId, parties] of Object.entries(fixture)) {
        await tx`insert into vp_test.roll_calls (id, bill_id, age) values (${Number(rcId)}, ${"B" + rcId}, 22)`;
        let n = 0;
        for (const [key, counts] of Object.entries(parties)) {
          const partyId = keys.indexOf(key) + 1;
          for (const [choice, k] of Object.entries(counts)) {
            for (let j = 0; j < (k ?? 0); j++) {
              await tx`insert into vp_test.votes (roll_call_id, mona_cd, choice, party_id_at_vote)
                values (${Number(rcId)}, ${`M${rcId}-${n++}`}, ${choice}, ${partyId})`;
            }
          }
        }
      }
      for (const s of [...statements("0002_stats_views.sql"), ...statements("0007_boycott_contested.sql")]) {
        await tx.unsafe(s);
      }
      const boycott = await tx<Result["boycott"]>`
        select b.roll_call_id, p.key, b.is_boycott from mv_party_boycott b join parties p on p.id = b.party_id
        order by b.roll_call_id, p.key`;
      const contested = await tx<Result["contested"]>`
        select roll_call_id, reasons from mv_contested_roll_calls order by roll_call_id`;
      result = { boycott: [...boycott], contested: [...contested] };
      throw new Rollback();
    })
    .catch((e) => {
      if (!(e instanceof Rollback)) throw e;
    });
  return result!;
}

const flag = (r: Result, rc: number, key: string) => r.boycott.find((b) => b.roll_call_id === rc && b.key === key)?.is_boycott;
const reasons = (r: Result, rc: number) => r.contested.find((c) => c.roll_call_id === rc)?.reasons ?? [];

describe.skipIf(!reachable)("정당 집단 불참·갈린 표결 뷰 (0007)", () => {
  it("판정 경계", async () => {
    const r = await run({
      // 1: A 10명 중 8명 불참(80%, 경계 포함), 나머지 20명 중 2명 불참(10%) → A만 집단 불참
      1: { A: { yea: 2, absent: 8 }, B: { yea: 18, absent: 2 } },
      // 2: A 10명 중 7명 불참(70%) → 아님
      2: { A: { yea: 3, absent: 7 }, B: { yea: 20 } },
      // 3: A 전원 불참이지만 나머지 10명 중 3명 불참(30%, 미만 아님) → 아님
      3: { A: { absent: 10 }, B: { yea: 7, absent: 3 } },
      // 4: A 4명 전원 불참(최소 인원 5명 미달) → 아님
      4: { A: { absent: 4 }, B: { yea: 20 } },
      // 5: 무소속 6명 전원 불참 → 판정 대상 아님(뷰에 없음)
      5: { 무소속: { absent: 6 }, B: { yea: 20 } },
    });
    expect(flag(r, 1, "A")).toBe(true);
    expect(flag(r, 1, "B")).toBe(false);
    expect(flag(r, 2, "A")).toBe(false);
    expect(flag(r, 3, "A")).toBe(false);
    expect(flag(r, 4, "A")).toBe(false);
    expect(flag(r, 5, "무소속")).toBeUndefined();
    expect(reasons(r, 1)).toContain("boycott");
    expect(reasons(r, 2)).not.toContain("boycott");
  });

  it("갈린 표결 사유", async () => {
    const r = await run({
      // 10: 만장일치 → 갈린 표결 아님
      10: { A: { yea: 15 }, B: { yea: 15 } },
      // 11: 반대+기권 3 / 30 = 10% (경계 포함) → dissent
      11: { A: { yea: 15 }, B: { yea: 12, nay: 2, abstain: 1 } },
      // 12: 반대+기권 2 / 30 ≈ 6.7% → 아님
      12: { A: { yea: 15 }, B: { yea: 13, nay: 2 } },
      // 13: A 다수 찬성, B 다수 반대(각 찬반 10명 이상) → party_split (+ dissent)
      13: { A: { yea: 12 }, B: { nay: 12 } },
    });
    expect(reasons(r, 10)).toEqual([]);
    expect(reasons(r, 11)).toEqual(["dissent"]);
    expect(reasons(r, 12)).toEqual([]);
    expect(reasons(r, 13)).toEqual(["dissent", "party_split"]);
  });
});
