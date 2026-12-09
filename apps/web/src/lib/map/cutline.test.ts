/**
 * 분할점 계산이 wnominate 패키지의 분류 집계(correctYea/wrongYea/wrongNay/correctNay)와 맞는지 확인한다.
 * 화면에서 고를 수 있는 네 모형(roll_call_cutlines의 correct·wrong)과 DB의 실제 표로 대조한다. DB나 모형이 없으면 건너뛴다.
 * 좌표는 소수 넷째 자리로 반올림되어 있어 분할점 바로 옆 의원은 드물게 갈릴 수 있다 → 표결 99% 이상 정확히 일치, 나머지도 2명 이내.
 */
import path from "node:path";
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";
import { cutAtEdge, cutAtEdge2, cutView, cutView2, predictsYea, predictsYea2, splitsDim2 } from "./cutline";

describe("cutline 순수 함수", () => {
  it("확산이 양수면 분할점 왼쪽이 찬성 예측", () => {
    const c = { m1: 0.1, s1: 0.5 };
    expect(predictsYea(c, 0)).toBe(true);
    expect(predictsYea(c, 0.2)).toBe(false);
    expect(cutView(c)).toEqual({ x: 0.1, yeaLeft: true });
  });
  it("확산이 음수면 오른쪽이 찬성 예측", () => {
    const c = { m1: -0.3, s1: -0.2 };
    expect(predictsYea(c, 0)).toBe(true);
    expect(cutView(c)).toEqual({ x: -0.3, yeaLeft: false });
  });
  it("분할점이 지도 끝이면 끝의 의원도 찬성으로 예측하고 화면에 긋지 않는다", () => {
    const c = { m1: 1, s1: 0.3 };
    expect(predictsYea(c, 1)).toBe(true);
    expect(cutAtEdge(c)).toBe(true);
    expect(cutView(c)).toBeNull();
  });
  it("2차원: 법선 쪽이 반대 예측이고, 세로 가중치를 제곱해 반영한다", () => {
    // 가로로 가르는 분할선(x = 0.2), 왼쪽이 찬성
    const c = { m1: 0.2, s1: 0.5, m2: 0, s2: 0, wr: 1 };
    expect(predictsYea2(c, 0, 0.5)).toBe(true);
    expect(predictsYea2(c, 0.4, -0.5)).toBe(false);
    expect(splitsDim2(c)).toBe(false);
    // 세로로 가르는 분할선(y = −0.1), 위쪽이 찬성
    const v = { m1: 0, s1: 0.1, m2: -0.1, s2: -0.8, wr: 0.9 };
    expect(predictsYea2(v, 0, 0.3)).toBe(true);
    expect(splitsDim2(v)).toBe(true);
  });
  it("2차원 분할선은 단위원 안에서 끝점을 갖고, 원 밖이면 긋지 않는다", () => {
    const c = { m1: 0.2, s1: 0.5, m2: 0, s2: 0, wr: 1 };
    const view = cutView2(c)!;
    for (const [x, y] of [view.a, view.b]) expect(Math.hypot(x, y)).toBeCloseTo(1, 6);
    expect(view.a[0]).toBeCloseTo(0.2, 6);
    expect(view.yea).toEqual([-1, -0]);
    expect(cutAtEdge2({ m1: 1, s1: 0.3, m2: 0, s2: 0, wr: 1 })).toBe(true);
    expect(cutView2({ m1: 1, s1: 0.3, m2: 0, s2: 0, wr: 1 })).toBeNull();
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
// 화면에서 고를 수 있는 네 모형: 1차원·2차원 × 집단 불참 빼기·반대로 보기
const models = sql
  ? await sql<{ model_id: string; age: number; variant: string; params: { weights: number | number[] } }[]>`
      select model_id, age, variant, params from models
      where variant in ('base', 'base_2d', 'boycott_nay', 'boycott_nay_2d') order by age, variant`.catch(() => [])
  : [];

afterAll(async () => {
  await sql?.end();
});

describe.skipIf(!models.length)("패키지 분류와 대조", () => {
  for (const m of models) {
    it(`제${m.age}대 ${m.variant}`, async () => {
      const d2 = m.variant.endsWith("_2d");
      const boycottNay = m.variant.startsWith("boycott_nay");
      const w = [m.params.weights].flat();
      const wr = d2 ? (w[1] / w[0]) ** 2 : 1;
      const pts = new Map(
        (
          await sql!<{ mona_cd: string; dim1: number; dim2: number | null }[]>`
          select mona_cd, dim1, dim2 from ideal_points where model_id = ${m.model_id} and dim1 is not null`
        ).map((p) => [p.mona_cd, p]),
      );
      const cuts = await sql!<{ roll_call_id: number; m1: number; s1: number; m2: number; s2: number; correct: number; wrong: number }[]>`
        select roll_call_id, midpoint1 m1, spread1 s1, midpoint2 m2, spread2 s2, correct, wrong
        from roll_call_cutlines where model_id = ${m.model_id}`;
      // 집단 불참을 반대로 본 모형은 집단 불참한 의원을 반대 표로 센다(run.R과 같은 기준)
      const votes = await sql!<{ roll_call_id: number; mona_cd: string; choice: string }[]>`
        select v.roll_call_id, v.mona_cd,
          case when ${boycottNay} and v.choice = 'absent' and coalesce(b.is_boycott, false) then 'nay' else v.choice::text end choice
        from votes v
        join roll_call_cutlines c on c.roll_call_id = v.roll_call_id and c.model_id = ${m.model_id}
        left join mv_party_boycott b on b.roll_call_id = v.roll_call_id and b.party_id = v.party_id_at_vote
        where v.choice in ('yea', 'nay') or (${boycottNay} and v.choice = 'absent' and coalesce(b.is_boycott, false))`;
      type V = { mona_cd: string; choice: string };
      const byRc = new Map<number, V[]>();
      for (const v of votes) byRc.set(v.roll_call_id, [...(byRc.get(v.roll_call_id) ?? []), v]);

      let exact = 0;
      let worst = 0;
      for (const c of cuts) {
        let wrong = 0;
        let correct = 0;
        for (const v of byRc.get(c.roll_call_id) ?? []) {
          const p = pts.get(v.mona_cd);
          if (p === undefined) continue;
          const yea = d2 ? predictsYea2({ ...c, wr }, p.dim1, p.dim2 ?? 0) : predictsYea(c, p.dim1);
          if (yea === (v.choice === "yea")) correct++;
          else wrong++;
        }
        const diff = Math.abs(wrong - c.wrong) + Math.abs(correct - c.correct);
        if (diff === 0) exact++;
        worst = Math.max(worst, diff);
      }
      expect(exact / cuts.length).toBeGreaterThanOrEqual(0.99);
      expect(worst).toBeLessThanOrEqual(2);
    });
  }
});
