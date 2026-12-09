/**
 * W-NOMINATE 입력 내보내기: DB → analysis/nominate/.cache/{age}/
 *   votes.csv    mona_cd, roll_call_id, choice(yea|nay|abstain|absent), boycott(0|1)
 *   members.csv  mona_cd, name, party   (party: 해당 대수 마지막 소속 정당)
 * 코드 변환(찬성=1, 반대=6, 나머지=결측)은 run.R에서 한다. 변형 모형(집단 불참=반대)도 같은 파일을 쓴다.
 *
 *   npx tsx --tsconfig tsconfig.json analysis/nominate/export.ts 22
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sql } from "../../ingest/lib/db";

const csv = (rows: (string | number)[][]) =>
  rows.map((r) => r.map((v) => (typeof v === "string" && /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(",")).join("\n") + "\n";

async function exportAge(age: number) {
  const dir = path.join("analysis/nominate/.cache", String(age));
  mkdirSync(dir, { recursive: true });

  const votes = await sql<{ mona_cd: string; roll_call_id: number; choice: string; boycott: boolean }[]>`
    select v.mona_cd, v.roll_call_id, v.choice::text, coalesce(b.is_boycott, false) boycott
    from votes v join roll_calls r on r.id = v.roll_call_id
    left join mv_party_boycott b on b.roll_call_id = v.roll_call_id and b.party_id = v.party_id_at_vote
    where r.age = ${age} order by v.roll_call_id, v.mona_cd`;
  writeFileSync(
    path.join(dir, "votes.csv"),
    csv([["mona_cd", "roll_call_id", "choice", "boycott"], ...votes.map((v) => [v.mona_cd, v.roll_call_id, v.choice, v.boycott ? 1 : 0])]),
  );

  const members = await sql<{ mona_cd: string; name: string; party: string }[]>`
    select m.mona_cd, m.name, coalesce(pt.name, '무소속') party
    from member_terms mt join members m using (mona_cd)
    left join lateral (select party_id from party_memberships pm where pm.mona_cd = mt.mona_cd and pm.age = mt.age
      order by start_date desc limit 1) lp on true
    left join parties pt on pt.id = lp.party_id
    where mt.age = ${age} order by m.mona_cd`;
  writeFileSync(path.join(dir, "members.csv"), csv([["mona_cd", "name", "party"], ...members.map((m) => [m.mona_cd, m.name, m.party])]));
  console.log(`[nominate export ${age}대] 표 ${votes.length} · 의원 ${members.length} → ${dir}`);
}

async function main() {
  const ages = process.argv.slice(2).filter((a) => /^\d+$/.test(a)).map(Number);
  for (const age of ages.length ? ages : [20, 21, 22]) await exportAge(age);
  await sql.end();
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
