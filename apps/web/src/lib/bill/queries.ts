import "server-only";
import { cacheLife } from "next/cache";
import type { BillProgress } from "@/components/bill/BillTimeline";
import { currentCommitteeId } from "@/lib/committee/lineage";
import { sql } from "@/lib/db";

export type BillRollCall = {
  id: number;
  result: string | null;
  date: string | null;
  yea: number;
  nay: number;
  abstain: number;
  absent: number;
};

export type BillDetail = BillProgress & {
  billId: string;
  billNo: string | null;
  age: number;
  summary: string | null;
  detailUrl: string | null;
  /** 위원회 계류·처리 목록 기준 상태. 목록에 없으면 null */
  status: "pending" | "processed" | null;
  /** 최종 처리 결과(대안반영폐기, 철회 등 포함)와 날짜 */
  finalResult: string | null;
  processedAt: string | null;
  /** 지금 상임위원회 화면이 있으면 그 코드 */
  committeeId: string | null;
  /** 상세(경과·주요내용)를 받았는지 */
  hasDetails: boolean;
  rollCalls: BillRollCall[];
};

/**
 * 의안 한 건: 표결이 있는 의안은 bills, 없는 의안은 bill_details, 위원회 목록 값은 committee_bills.
 * 같은 값이 여럿이면 그 차례로 앞의 것을 쓴다.
 */
export async function getBill(billId: string): Promise<BillDetail | null> {
  "use cache";
  cacheLife("hours");
  const [r] = await sql<(Omit<BillDetail, "rollCalls" | "committeeId"> & { rawCommitteeId: string | null })[]>`
    select k.bill_id "billId", coalesce(b.bill_no, cb.bill_no) "billNo", coalesce(b.age, cb.age) age,
      coalesce(b.name, cb.name) "billName", coalesce(b.kind, d.kind) kind,
      coalesce(b.committee, d.committee, cb.committee_name) committee,
      coalesce(b.proposer, d.proposer, cb.proposer) proposer,
      coalesce(b.proposed_at, d.proposed_at, cb.proposed_at)::text "proposedAt",
      coalesce(b.summary, d.summary) summary,
      coalesce(b.committee_referred_at, d.committee_referred_at, cb.referred_at)::text "committeeReferredAt",
      coalesce(b.committee_processed_at, d.committee_processed_at, cb.committee_processed_at)::text "committeeProcessedAt",
      coalesce(b.committee_result, d.committee_result, cb.committee_result) "committeeResult",
      coalesce(b.law_referred_at, d.law_referred_at)::text "lawReferredAt",
      coalesce(b.law_processed_at, d.law_processed_at)::text "lawProcessedAt",
      coalesce(b.law_result, d.law_result) "lawResult",
      coalesce(b.plenary_resolved_at, d.plenary_resolved_at)::text "plenaryResolvedAt",
      coalesce(b.plenary_conf_name, d.plenary_conf_name) "plenaryConfName",
      coalesce(b.plenary_result, d.plenary_result) "plenaryResult",
      coalesce(b.gov_transferred_at, d.gov_transferred_at)::text "govTransferredAt",
      coalesce(b.promulgated_at, d.promulgated_at)::text "promulgatedAt",
      coalesce(b.promulgation_no, d.promulgation_no) "promulgationNo",
      coalesce(b.promulgated_law_name, d.promulgated_law_name) "promulgatedLawName",
      coalesce(b.detail_url, cb.detail_url) "detailUrl",
      cb.status, cb.result "finalResult", cb.processed_at::text "processedAt",
      cb.committee_id "rawCommitteeId", (b.details_fetched_at is not null or d.bill_id is not null) "hasDetails"
    from (select ${billId}::text bill_id) k
    left join bills b on b.bill_id = k.bill_id
    left join committee_bills cb on cb.bill_id = k.bill_id
    left join bill_details d on d.bill_id = k.bill_id
    where b.bill_id is not null or cb.bill_id is not null`;
  if (!r) return null;

  const rollCalls = await sql<BillRollCall[]>`
    select rc.id, rc.result, coalesce(rc.proc_date::text, to_char(rc.voted_at at time zone 'Asia/Seoul', 'YYYY-MM-DD')) date,
      count(v.*) filter (where v.choice = 'yea')::int yea, count(v.*) filter (where v.choice = 'nay')::int nay,
      count(v.*) filter (where v.choice = 'abstain')::int abstain, count(v.*) filter (where v.choice = 'absent')::int absent
    from roll_calls rc left join votes v on v.roll_call_id = rc.id
    where rc.bill_id = ${billId} group by rc.id order by rc.id`;

  let committeeId: string | null = null;
  if (r.rawCommitteeId) {
    const id = currentCommitteeId(r.rawCommitteeId);
    const [c] = await sql`select 1 from committees where committee_id = ${id}`;
    if (c) committeeId = id;
  }
  const { rawCommitteeId, ...rest } = r;
  void rawCommitteeId;
  const first = rollCalls[0];
  return {
    ...rest,
    committeeId,
    pending: r.status === "pending",
    result: first?.result ?? null,
    date: first?.date ?? null,
    rollCalls: rollCalls.map((x) => ({ ...x })),
  };
}
