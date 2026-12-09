/**
 * 의안 상세 보강 (표결이 있었던 의안만)
 * - 의안 상세정보(BILLINFODETAIL, BILL_ID): 제안자, 위원회·법사위·본회의 처리 경과, 정부 이송, 공포
 * - 법률안 제안이유 및 주요내용(BPMBILLSUMMARY, BILL_NO): 법률안·청원만 제공
 * details_fetched_at이 비어 있는 의안만 받으므로 중단해도 이어서 돌릴 수 있다.
 */
import { callPage, setMinInterval, type Row } from "../lib/assembly-api";
import { sql } from "../lib/db";

/** API가 빈 값을 문자열 'None'으로 주는 경우가 있다 */
const s = (v: unknown) => {
  if (v === null || v === undefined) return null;
  const t = String(v).trim();
  return t === "" || t === "None" || t === "null" ? null : t;
};
const d = (v: unknown) => {
  const t = s(v);
  return t && /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : null;
};

const SUMMARY_KINDS = new Set(["법률안", "청원"]);

type Todo = { bill_id: string; bill_no: string | null; kind: string | null; name: string };

export async function loadBillDetails(age: number, opts: { force?: boolean; limit?: number; concurrency?: number } = {}) {
  const todo = await sql<Todo[]>`
    select b.bill_id, b.bill_no, b.kind, b.name from bills b
    where b.age = ${age} and exists (select 1 from roll_calls rc where rc.bill_id = b.bill_id)
      ${opts.force ? sql`` : sql`and b.details_fetched_at is null`}
    order by b.bill_id
    ${opts.limit ? sql`limit ${opts.limit}` : sql``}`;
  console.log(`[bill-details ${age}대] 받을 의안 ${todo.length}건`);
  if (!todo.length) return;

  // 연결 몇 개를 계속 재사용하며 나눠 쓴다(연결 수립이 느릴 때가 있어 새 연결을 자주 만들지 않는다).
  const workers = opts.concurrency ?? 4;
  setMinInterval(120);

  const problems: string[] = [];
  let done = 0;
  let withSummary = 0;
  const started = Date.now();
  let next = 0;

  async function work() {
    while (next < todo.length) {
      const b = todo[next++];
      let detail: Row | undefined;
      let summary: string | null = null;
      try {
        detail = (await callPage("BILLINFODETAIL", { BILL_ID: b.bill_id }, 1, 5)).rows[0];
        if (b.bill_no && SUMMARY_KINDS.has(b.kind ?? "")) {
          const r = await callPage("BPMBILLSUMMARY", { BILL_NO: b.bill_no }, 1, 5);
          const row = r.rows.find((x) => String(x.BILL_ID) === b.bill_id) ?? r.rows[0];
          summary = s(row?.SUMMARY);
        }
      } catch (e) {
        problems.push(`${b.bill_id} ${b.name}: ${(e as Error).message}`);
        continue; // details_fetched_at을 비워 두어 다음 실행에서 다시 받는다
      }
      if (!detail) problems.push(`${b.bill_id} ${b.name}: 상세 없음`);
      if (summary) withSummary++;

      await sql`
        update bills set
          summary = ${summary},
          proposer = coalesce(${s(detail?.PPSR)}, proposer),
          proposer_kind = ${s(detail?.PPSR_KIND)},
          proposed_at = coalesce(${d(detail?.PPSL_DT)}::date, proposed_at),
          committee = coalesce(committee, ${s(detail?.JRCMIT_NM)}),
          committee_referred_at = ${d(detail?.JRCMIT_CMMT_DT)},
          committee_presented_at = ${d(detail?.JRCMIT_PRSNT_DT)},
          committee_processed_at = ${d(detail?.JRCMIT_PROC_DT)},
          committee_result = ${s(detail?.JRCMIT_PROC_RSLT)},
          law_referred_at = ${d(detail?.LAW_CMMT_DT)},
          law_presented_at = ${d(detail?.LAW_PRSNT_DT)},
          law_processed_at = ${d(detail?.LAW_PROC_DT)},
          law_result = ${s(detail?.LAW_PROC_RSLT)},
          plenary_presented_at = ${d(detail?.RGS_PRSNT_DT)},
          plenary_resolved_at = ${d(detail?.RGS_RSLN_DT)},
          plenary_conf_name = ${s(detail?.RGS_CONF_NM)},
          plenary_result = ${s(detail?.RGS_CONF_RSLT)},
          gov_transferred_at = ${d(detail?.GVRN_TRSF_DT)},
          promulgated_at = ${d(detail?.PROM_DT)},
          promulgation_no = ${s(detail?.PROM_NO)},
          promulgated_law_name = ${s(detail?.PROM_LAW_NM)},
          details_fetched_at = now()
        where bill_id = ${b.bill_id}`;

      done++;
      if (done % 200 === 0 || done === todo.length) {
        const rate = done / ((Date.now() - started) / 1000);
        const eta = Math.round((todo.length - done) / rate / 60);
        console.log(`[bill-details ${age}대] ${done}/${todo.length} · 주요내용 ${withSummary} · 남은 시간 약 ${eta}분`);
      }
    }
  }
  await Promise.all(Array.from({ length: workers }, work));

  console.log(`[bill-details ${age}대] 완료 ${done}건 · 주요내용 ${withSummary}건 · 문제 ${problems.length}건`);
  problems.slice(0, 20).forEach((p) => console.log("   - " + p));
}
