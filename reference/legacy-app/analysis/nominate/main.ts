/**
 * 표결 지도 추정 전체: DB 내보내기 → R(W-NOMINATE) → data/nominate/
 *   npm run analysis:nominate -- 22          # 22대 세 모형
 *   npm run analysis:nominate -- 22 base     # 22대 base만
 * 적재는 npm run ingest -- ideal-points 22
 */
import { execFileSync } from "node:child_process";
import path from "node:path";

const args = process.argv.slice(2);
const ages = args.filter((a) => /^\d+$/.test(a));
const variants = args.filter((a) => !/^\d+$/.test(a));
const targets = ages.length ? ages : ["20", "21", "22"];
const dir = path.join(process.cwd(), "analysis", "nominate");

execFileSync("npx", ["tsx", "--tsconfig", "tsconfig.json", "analysis/nominate/export.ts", ...targets], { stdio: "inherit" });
for (const age of targets) execFileSync("Rscript", ["run.R", age, ...variants], { cwd: dir, stdio: "inherit" });
