/**
 * 의안 + 표결(roll call)
 * - 의안별 표결 집계(ncocpgfiaoituanbr): 표결이 있었던 의안 목록과 찬반 합계
 * - 의안 검색(nzmimeepazxkubdpn): 제안자·제안일 보강
 */
import { fetchAll, type Row } from "../lib/assembly-api";
import { sql } from "../lib/db";

const s = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));
const n = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));

export async function loadRollCalls(age: number) {
  const summary = await fetchAll("ncocpgfiaoituanbr", { AGE: age });
  await sql`insert into raw_responses (service, params, body) values ('ncocpgfiaoituanbr', ${JSON.stringify({ AGE: age })}::jsonb, ${JSON.stringify(summary)}::jsonb)`;

  // 같은 의안이 두 번 나오면(20대 1건 확인) 투표 수가 큰 쪽을 쓴다.
  const byBill = new Map<string, Row>();
  for (const r of summary) {
    const prev = byBill.get(String(r.BILL_ID));
    if (prev) console.warn(`[roll-calls ${age}대] 중복 의안 ${r.BILL_ID} (${r.BILL_NAME}): 투표 ${prev.VOTE_TCNT} vs ${r.VOTE_TCNT}`);
    if (!prev || Number(r.VOTE_TCNT) > Number(prev.VOTE_TCNT)) byBill.set(String(r.BILL_ID), r);
  }

  const bills = await fetchAll("nzmimeepazxkubdpn", { AGE: age });
  const billInfo = new Map(bills.map((b) => [String(b.BILL_ID), b]));

  const billRows = [...byBill.values()].map((r) => {
    const b = billInfo.get(String(r.BILL_ID));
    return {
      bill_id: String(r.BILL_ID),
      age,
      bill_no: s(r.BILL_NO),
      name: String(r.BILL_NAME),
      kind: s(r.BILL_KIND_CD),
      committee: s(r.CURR_COMMITTEE),
      proposer: s(b?.PROPOSER),
      proposed_at: s(b?.PROPOSE_DT),
      proc_result: s(r.PROC_RESULT_CD),
      detail_url: s(r.LINK_URL) ?? s(b?.DETAIL_LINK),
    };
  });
  for (let i = 0; i < billRows.length; i += 1000) {
    await sql`insert into bills ${sql(billRows.slice(i, i + 1000))}
      on conflict (bill_id) do update set bill_no = excluded.bill_no, name = excluded.name, kind = excluded.kind,
        committee = excluded.committee, proposer = coalesce(excluded.proposer, bills.proposer),
        proposed_at = coalesce(excluded.proposed_at, bills.proposed_at),
        proc_result = excluded.proc_result, detail_url = excluded.detail_url`;
  }

  const rcRows = [...byBill.values()].map((r) => ({
    bill_id: String(r.BILL_ID),
    age,
    kind: "본회의",
    proc_date: s(r.PROC_DT),
    result: s(r.PROC_RESULT_CD),
    member_total: n(r.MEMBER_TCNT),
    vote_total: n(r.VOTE_TCNT),
    yea: n(r.YES_TCNT),
    nay: n(r.NO_TCNT),
    abstain: n(r.BLANK_TCNT),
  }));
  for (let i = 0; i < rcRows.length; i += 1000) {
    await sql`insert into roll_calls ${sql(rcRows.slice(i, i + 1000))}
      on conflict (bill_id, kind) do update set proc_date = excluded.proc_date, result = excluded.result,
        member_total = excluded.member_total, vote_total = excluded.vote_total,
        yea = excluded.yea, nay = excluded.nay, abstain = excluded.abstain`;
  }
  console.log(`[roll-calls ${age}대] 표결 ${rcRows.length} · 의안 정보 보강 ${billRows.filter((b) => b.proposer).length}/${billRows.length}`);
}
