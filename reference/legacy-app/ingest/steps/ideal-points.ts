/**
 * 표결 지도 모형 적재: data/nominate/{age}/{variant}/ → models, ideal_points, roll_call_cutlines
 * 추정은 analysis/nominate (export.ts → run.R). 이 단계는 파일만 읽어 모형 단위로 통째로 바꾼다.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { sql } from "../lib/db";

const ROOT = path.join(process.cwd(), "data", "nominate");

function readCsv(file: string): Record<string, string>[] {
  const [head, ...lines] = readFileSync(file, "utf8").trim().split("\n");
  const cols = head.split(",").map((c) => c.replace(/"/g, ""));
  return lines.map((l) => Object.fromEntries(l.split(",").map((v, i) => [cols[i], v.replace(/"/g, "")])));
}
const num = (v: string | undefined) => (v === undefined || v === "" || v === "NA" ? null : Number(v));

export async function loadIdealPoints(ages: number[]) {
  for (const age of ages) {
    const dir = path.join(ROOT, String(age));
    if (!existsSync(dir)) {
      console.log(`[ideal-points ${age}대] 모형 없음 (${dir})`);
      continue;
    }
    for (const variant of readdirSync(dir)) {
      const base = path.join(dir, variant);
      const fit = JSON.parse(readFileSync(path.join(base, "fit.json"), "utf8"));
      const modelId = `wnom-${age}-${variant}`;
      const legs = readCsv(path.join(base, "legislators.csv")).map((r) => ({
        model_id: modelId,
        mona_cd: r.mona_cd,
        dim1: num(r.dim1),
        dim2: num(r.dim2),
        se1: num(r.se1),
        se2: num(r.se2),
        n_votes: Number(r.n_votes),
      }));
      const cuts = readCsv(path.join(base, "rollcalls.csv"))
        .filter((r) => num(r.midpoint1) !== null)
        .map((r) => ({
          model_id: modelId,
          roll_call_id: Number(r.roll_call_id),
          midpoint1: num(r.midpoint1)!,
          spread1: num(r.spread1)!,
          midpoint2: num(r.midpoint2) ?? 0,
          spread2: num(r.spread2) ?? 0,
          pre: num(r.pre),
          correct: Number(r.correct_yea) + Number(r.correct_nay),
          wrong: Number(r.wrong_yea) + Number(r.wrong_nay),
        }));
      const { generated_at, lop, minvotes, trials, polarity, weights, dims, ...rest } = fit;
      await sql.begin(async (tx) => {
        await tx`delete from models where model_id = ${modelId}`;
        await tx`insert into models ${tx({
          model_id: modelId,
          kind: "wnominate",
          age,
          variant,
          params: JSON.stringify({ lop, minvotes, trials, polarity, weights, dims: dims ?? 2 }),
          fit: JSON.stringify({ ...rest, correctclass: [rest.correctclass].flat(), apre: [rest.apre].flat(), gmp: [rest.gmp].flat() }),
          is_public: variant === "base",
          created_at: new Date(generated_at.replace(/(\d{2})(\d{2})$/, "$1:$2")).toISOString(),
        })}`;
        for (let i = 0; i < legs.length; i += 500) await tx`insert into ideal_points ${tx(legs.slice(i, i + 500))}`;
        for (let i = 0; i < cuts.length; i += 500) await tx`insert into roll_call_cutlines ${tx(cuts.slice(i, i + 500))}`;
      });
      console.log(`[ideal-points ${age}대 ${variant}] 의원 ${legs.length} · 표결 ${cuts.length}`);
    }
  }
}
