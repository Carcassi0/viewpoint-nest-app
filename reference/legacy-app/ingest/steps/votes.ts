/**
 * 의원별 표결 (nojepdqqaweusdfbi). 표결 한 건에 API 한 번.
 * 이미 표가 들어간 표결은 건너뛴다(--force로 다시 받기). 중간에 끊겨도 다시 실행하면 이어서 받는다.
 * 원본은 raw_responses에 넣지 않는다(약 8,700건 × 300행으로 너무 크고, API로 다시 받을 수 있음).
 */
import { callPage, type Row } from "../lib/assembly-api";
import { sql } from "../lib/db";

const CHOICE: Record<string, "yea" | "nay" | "abstain" | "absent"> = {
  찬성: "yea",
  반대: "nay",
  기권: "abstain",
  불참: "absent",
};

/** "20191227 174902" → "2019-12-27T17:49:02+09:00" */
export function parseVoteDate(v: unknown): string | null {
  const m = String(v ?? "").match(/^(\d{4})(\d{2})(\d{2})\s*(\d{2})(\d{2})(\d{2})?/);
  return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] ?? "00"}+09:00` : null;
}

export async function loadVotes(age: number, opts: { force?: boolean; limit?: number } = {}) {
  const todo = await sql<{ id: number; bill_id: string; member_total: number | null }[]>`
    select rc.id, rc.bill_id, rc.member_total from roll_calls rc
    where rc.age = ${age}
      ${opts.force ? sql`` : sql`and not exists (select 1 from votes v where v.roll_call_id = rc.id)`}
    order by rc.proc_date, rc.id
    ${opts.limit ? sql`limit ${opts.limit}` : sql``}`;

  const known = new Set((await sql<{ mona_cd: string }[]>`select mona_cd from members`).map((r) => r.mona_cd));
  console.log(`[votes ${age}대] 받을 표결 ${todo.length}건`);
  let done = 0;
  let rowsTotal = 0;
  const problems: string[] = [];
  const started = Date.now();

  for (const rc of todo) {
    const { rows } = await callPage("nojepdqqaweusdfbi", { AGE: age, BILL_ID: rc.bill_id }, 1, 1000);
    if (!rows.length) {
      problems.push(`${rc.bill_id}: 의원별 표결 없음`);
      continue;
    }
    if (rc.member_total && rows.length !== rc.member_total) problems.push(`${rc.bill_id}: 행 ${rows.length} ≠ 재적 ${rc.member_total}`);

    // 의원 테이블에 없는 의원은 최소 정보로 추가하고 기록한다.
    const missing = rows.filter((r) => !known.has(String(r.MONA_CD)));
    for (const r of missing) {
      await sql`insert into members (mona_cd, name, name_hanja) values (${String(r.MONA_CD)}, ${String(r.HG_NM)}, ${r.HJ_NM ? String(r.HJ_NM) : null})
        on conflict do nothing`;
      known.add(String(r.MONA_CD));
      problems.push(`${rc.bill_id}: 의원 목록에 없던 ${r.HG_NM}(${r.MONA_CD}) 추가`);
    }

    const voteRows = rows.flatMap((r: Row) => {
      const choice = CHOICE[String(r.RESULT_VOTE_MOD)];
      if (!choice) {
        problems.push(`${rc.bill_id}: 알 수 없는 표결값 '${r.RESULT_VOTE_MOD}' (${r.HG_NM})`);
        return [];
      }
      return [{ roll_call_id: rc.id, mona_cd: String(r.MONA_CD), choice, api_party_name: r.POLY_NM ? String(r.POLY_NM) : null }];
    });
    // 같은 의원이 두 번 나오면 마지막 행을 쓴다
    const unique = [...new Map(voteRows.map((v) => [v.mona_cd, v])).values()];

    const first = rows[0];
    await sql.begin(async (tx) => {
      await tx`delete from votes where roll_call_id = ${rc.id}`;
      await tx`insert into votes ${tx(unique)}`;
      await tx`update roll_calls set voted_at = ${parseVoteDate(first.VOTE_DATE)},
        session_cd = ${first.SESSION_CD == null ? null : Number(first.SESSION_CD)},
        currents_cd = ${first.CURRENTS_CD == null ? null : Number(first.CURRENTS_CD)}
        where id = ${rc.id}`;
    });

    done++;
    rowsTotal += unique.length;
    if (done % 100 === 0 || done === todo.length) {
      const rate = done / ((Date.now() - started) / 1000);
      const eta = Math.round((todo.length - done) / rate / 60);
      console.log(`[votes ${age}대] ${done}/${todo.length} · 표 ${rowsTotal} · 남은 시간 약 ${eta}분`);
    }
  }
  if (problems.length) {
    console.log(`[votes ${age}대] 확인 필요 ${problems.length}건`);
    problems.slice(0, 30).forEach((p) => console.log("   - " + p));
  }
}
