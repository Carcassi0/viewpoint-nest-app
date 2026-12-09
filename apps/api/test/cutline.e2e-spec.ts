/**
 * 분할점 계산이 wnominate 패키지의 분류 집계(correctYea/wrongYea/wrongNay/correctNay)와 맞는지 확인한다
 * (기존 앱 cutline.test.ts의 DB 부분을 TypeORM DataSource로 옮김).
 * 화면에서 고를 수 있는 네 모형(roll_call_cutlines의 correct·wrong)과 DB의 실제 표로 대조한다.
 * 좌표는 소수 넷째 자리로 반올림되어 있어 분할점 바로 옆 의원은 드물게 갈릴 수 있다 → 표결 99% 이상 정확히 일치, 나머지도 2명 이내.
 */
import { resolve } from 'node:path';
import { DataSource } from 'typeorm';
import { typeOrmOptions } from '../src/database/typeorm.options.js';
import { predictsYea, predictsYea2 } from '../src/map/cutline.js';

if (!process.env.DATABASE_URL)
  process.loadEnvFile(resolve(import.meta.dirname, '../../../.env'));
const ds = await new DataSource(
  typeOrmOptions(process.env.DATABASE_URL!),
).initialize();
// 화면에서 고를 수 있는 네 모형: 1차원·2차원 × 집단 불참 빼기·반대로 보기
const models: {
  model_id: string;
  age: number;
  variant: string;
  params: { weights: number | number[] };
}[] = await ds.query(`select model_id, age, variant, params from models
    where variant in ('base', 'base_2d', 'boycott_nay', 'boycott_nay_2d') order by age, variant`);

afterAll(async () => {
  await ds.destroy();
});

describe('패키지 분류와 대조', () => {
  it('모형이 있다', () => expect(models.length).toBeGreaterThan(0));
  for (const m of models) {
    it(`제${m.age}대 ${m.variant}`, async () => {
      const d2 = m.variant.endsWith('_2d');
      const boycottNay = m.variant.startsWith('boycott_nay');
      const w = [m.params.weights].flat();
      const wr = d2 ? (w[1] / w[0]) ** 2 : 1;
      const pts = new Map(
        (
          (await ds.query(
            'select mona_cd, dim1, dim2 from ideal_points where model_id = $1 and dim1 is not null',
            [m.model_id],
          )) as { mona_cd: string; dim1: number; dim2: number | null }[]
        ).map((p) => [p.mona_cd, p]),
      );
      const cuts: {
        roll_call_id: number;
        m1: number;
        s1: number;
        m2: number;
        s2: number;
        correct: number;
        wrong: number;
      }[] = await ds.query(
        `select roll_call_id, midpoint1 m1, spread1 s1, midpoint2 m2, spread2 s2, correct, wrong
           from roll_call_cutlines where model_id = $1`,
        [m.model_id],
      );
      // 집단 불참을 반대로 본 모형은 집단 불참한 의원을 반대 표로 센다(run.R과 같은 기준)
      const votes: { roll_call_id: number; mona_cd: string; choice: string }[] =
        await ds.query(
          `select v.roll_call_id, v.mona_cd,
           case when $2 and v.choice = 'absent' and coalesce(b.is_boycott, false) then 'nay' else v.choice::text end choice
         from votes v
         join roll_call_cutlines c on c.roll_call_id = v.roll_call_id and c.model_id = $1
         left join mv_party_boycott b on b.roll_call_id = v.roll_call_id and b.party_id = v.party_id_at_vote
         where v.choice in ('yea', 'nay') or ($2 and v.choice = 'absent' and coalesce(b.is_boycott, false))`,
          [m.model_id, boycottNay],
        );
      type V = { mona_cd: string; choice: string };
      const byRc = new Map<number, V[]>();
      for (const v of votes)
        byRc.set(v.roll_call_id, [...(byRc.get(v.roll_call_id) ?? []), v]);

      let exact = 0;
      let worst = 0;
      for (const c of cuts) {
        let wrong = 0;
        let correct = 0;
        for (const v of byRc.get(c.roll_call_id) ?? []) {
          const p = pts.get(v.mona_cd);
          if (p === undefined) continue;
          const yea = d2
            ? predictsYea2({ ...c, wr }, p.dim1, p.dim2 ?? 0)
            : predictsYea(c, p.dim1);
          if (yea === (v.choice === 'yea')) correct++;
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
