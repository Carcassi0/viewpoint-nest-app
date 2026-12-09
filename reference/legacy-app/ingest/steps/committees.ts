/**
 * 상임위원회와 위원 명단, 위원회 의안
 * - 위원회 현황(nxrvzonlafugpqjuh): 위원회 코드·이름·정수·현원. 상임위원회만 싣는다.
 * - 위원회 위원 명단(nktulghcadyhmiqxi): 위원장·간사·위원. 지금 구성만 준다(2026-12-06 확인).
 * - 계류의안(nwbqublzajtcqpdae)·처리의안(nzpltgfqabtcpsmai): 22대 의안의 지금 소관위원회(CURR_COMMITTEE_ID).
 *   소관위원회가 아직 정해지지 않은 의안도 그대로 싣는다(화면은 위원회 코드로 거른다).
 * 모두 지금 상태를 주는 API라 받을 때마다 통째로 바꾼다.
 */
import { callPage, fetchAll, setMinInterval, type Row } from "../lib/assembly-api";
import { sql } from "../lib/db";

const KIND = "상임위원회";
const s = (v: Row[string] | undefined) => (v == null || v === "" ? null : String(v).trim());
const n = (v: Row[string] | undefined) => (v == null || v === "" ? null : Number(v));

export async function loadCommittees(age: number) {
  const fetchedAt = new Date().toISOString();
  const list = (await fetchAll("nxrvzonlafugpqjuh", {})).filter((r) => r.CMT_DIV_NM === KIND);
  const ids = new Set(list.map((r) => String(r.HR_DEPT_CD)));
  const roster = (await fetchAll("nktulghcadyhmiqxi", {})).filter((r) => ids.has(String(r.DEPT_CD)));
  const pending = await fetchAll("nwbqublzajtcqpdae", { AGE: age });
  const processed = await fetchAll("nzpltgfqabtcpsmai", { AGE: age });

  const committees = list.map((r, i) => ({
    committee_id: String(r.HR_DEPT_CD),
    age,
    name: String(r.COMMITTEE_NAME),
    kind: KIND,
    sort: i,
    seats_limit: n(r.LIMIT_CNT),
    seats_current: n(r.CURR_CNT),
    fetched_at: fetchedAt,
  }));
  const members = new Map<string, { committee_id: string; mona_cd: string; name: string; role: string; party_name: string | null }>();
  for (const r of roster) {
    const key = `${r.DEPT_CD}:${r.MONA_CD}`;
    if (!r.MONA_CD || members.has(key)) continue;
    members.set(key, {
      committee_id: String(r.DEPT_CD),
      mona_cd: String(r.MONA_CD),
      name: String(r.HG_NM),
      role: s(r.JOB_RES_NM) ?? "위원",
      party_name: s(r.POLY_NM),
    });
  }

  type BillRow = {
    bill_id: string;
    age: number;
    bill_no: string | null;
    name: string;
    proposer: string | null;
    proposer_kind: string | null;
    proposed_at: string | null;
    committee_id: string | null;
    committee_name: string | null;
    status: string;
    referred_at: string | null;
    committee_processed_at: string | null;
    committee_result: string | null;
    processed_at: string | null;
    result: string | null;
    detail_url: string | null;
  };
  const bills = new Map<string, BillRow>();
  const bill = (r: Row, status: "pending" | "processed"): BillRow => ({
    bill_id: String(r.BILL_ID),
    age,
    bill_no: s(r.BILL_NO),
    name: String(r.BILL_NAME),
    proposer: s(r.PROPOSER),
    proposer_kind: s(r.PROPOSER_KIND),
    proposed_at: s(r.PROPOSE_DT),
    committee_id: s(r.CURR_COMMITTEE_ID),
    committee_name: s(r.CURR_COMMITTEE),
    status,
    referred_at: s(r.COMMITTEE_DT),
    committee_processed_at: s(r.CMT_PROC_DT),
    committee_result: s(r.CMT_PROC_RESULT_CD),
    processed_at: status === "processed" ? s(r.PROC_DT) : null,
    result: status === "processed" ? s(r.PROC_RESULT_CD) : null,
    detail_url: s(r.LINK_URL),
  });
  for (const r of pending) bills.set(String(r.BILL_ID), bill(r, "pending"));
  // 두 목록에 다 있으면(받는 사이에 처리된 의안) 처리 쪽을 따른다
  for (const r of processed) bills.set(String(r.BILL_ID), bill(r, "processed"));

  await sql.begin(async (tx) => {
    await tx`delete from committees where age = ${age}`;
    await tx`insert into committees ${tx(committees)}`;
    const ms = [...members.values()];
    if (ms.length) await tx`insert into committee_members ${tx(ms)}`;
    await tx`delete from committee_bills where age = ${age}`;
    const rows = [...bills.values()];
    for (let i = 0; i < rows.length; i += 1000) await tx`insert into committee_bills ${tx(rows.slice(i, i + 1000))}`;
  });

  const [{ unknown }] = await sql<{ unknown: number }[]>`
    select count(*)::int unknown from committee_members cm left join members m using (mona_cd) where m.mona_cd is null`;
  console.log(
    `[committees] ${age}대 상임위원회 ${committees.length}곳 · 위원 ${members.size}자리` +
      `${unknown ? ` (의원 정보 없는 ${unknown}명)` : ""} · 계류 ${pending.length}건 · 처리 ${processed.length}건`,
  );
}

/** API가 빈 값을 'None'이나 공백으로 주는 경우가 있다 */
const t = (v: unknown) => {
  if (v == null) return null;
  const x = String(v).trim();
  return x === "" || x === "None" || x === "null" ? null : x;
};
const day = (v: unknown) => {
  const x = t(v);
  return x && /^\d{4}-\d{2}-\d{2}/.test(x) ? x.slice(0, 10) : null;
};

/**
 * 위원회 의안 중 본회의 표결이 없는(bills에 없는) 의안의 상세와 제안이유 및 주요내용.
 * 한 번도 받지 않은 의안과, 계류 중이면서 받은 지 7일이 지난 의안만 받는다(중단해도 이어서 돌릴 수 있다).
 */
export async function loadCommitteeBillDetails(opts: { force?: boolean; limit?: number; concurrency?: number } = {}) {
  const todo = await sql<{ bill_id: string; bill_no: string | null; name: string }[]>`
    select cb.bill_id, cb.bill_no, cb.name from committee_bills cb
    left join bill_details d using (bill_id)
    where not exists (select 1 from bills b where b.bill_id = cb.bill_id)
      ${
        opts.force
          ? sql``
          : sql`and (d.bill_id is null or (cb.status = 'pending' and d.fetched_at < now() - interval '7 days')
                 or (cb.status = 'processed' and d.plenary_result is null and d.committee_result is null and d.fetched_at < cb.processed_at))`
      }
    order by (cb.status = 'pending') desc, coalesce(cb.processed_at, cb.referred_at, cb.proposed_at) desc nulls last
    ${opts.limit ? sql`limit ${opts.limit}` : sql``}`;
  console.log(`[committee-bill-details] 받을 의안 ${todo.length}건`);
  if (!todo.length) return;

  setMinInterval(120);
  const problems: string[] = [];
  let done = 0;
  let next = 0;
  const started = Date.now();

  async function work() {
    while (next < todo.length) {
      const b = todo[next++];
      let detail: Row | undefined;
      let summary: string | null = null;
      try {
        detail = (await callPage("BILLINFODETAIL", { BILL_ID: b.bill_id }, 1, 5)).rows[0];
        if (b.bill_no) {
          const r = await callPage("BPMBILLSUMMARY", { BILL_NO: b.bill_no }, 1, 5);
          summary = t((r.rows.find((x) => String(x.BILL_ID) === b.bill_id) ?? r.rows[0])?.SUMMARY);
        }
      } catch (e) {
        problems.push(`${b.bill_id} ${b.name}: ${(e as Error).message}`);
        continue;
      }
      const row = {
        bill_id: b.bill_id,
        summary,
        proposer: t(detail?.PPSR),
        proposer_kind: t(detail?.PPSR_KIND),
        proposed_at: day(detail?.PPSL_DT),
        committee: t(detail?.JRCMIT_NM),
        committee_referred_at: day(detail?.JRCMIT_CMMT_DT),
        committee_presented_at: day(detail?.JRCMIT_PRSNT_DT),
        committee_processed_at: day(detail?.JRCMIT_PROC_DT),
        committee_result: t(detail?.JRCMIT_PROC_RSLT),
        law_referred_at: day(detail?.LAW_CMMT_DT),
        law_presented_at: day(detail?.LAW_PRSNT_DT),
        law_processed_at: day(detail?.LAW_PROC_DT),
        law_result: t(detail?.LAW_PROC_RSLT),
        plenary_presented_at: day(detail?.RGS_PRSNT_DT),
        plenary_resolved_at: day(detail?.RGS_RSLN_DT),
        plenary_conf_name: t(detail?.RGS_CONF_NM),
        plenary_result: t(detail?.RGS_CONF_RSLT),
        gov_transferred_at: day(detail?.GVRN_TRSF_DT),
        promulgated_at: day(detail?.PROM_DT),
        promulgation_no: t(detail?.PROM_NO),
        promulgated_law_name: t(detail?.PROM_LAW_NM),
        fetched_at: new Date().toISOString(),
      };
      await sql`insert into bill_details ${sql(row)}
        on conflict (bill_id) do update set ${sql(row, Object.keys(row).filter((k) => k !== "bill_id") as (keyof typeof row)[])}`;
      done++;
      if (done % 500 === 0 || done === todo.length) {
        const rate = done / ((Date.now() - started) / 1000);
        console.log(`[committee-bill-details] ${done}/${todo.length} · 남은 시간 약 ${Math.round((todo.length - done) / rate / 60)}분`);
      }
    }
  }
  await Promise.all(Array.from({ length: opts.concurrency ?? 4 }, work));
  console.log(`[committee-bill-details] 완료 ${done}건 · 문제 ${problems.length}건`);
  problems.slice(0, 20).forEach((p) => console.log("   - " + p));
}
