import "server-only";
import type { BillProgress } from "@/components/bill/BillTimeline";
import { apiCache, apiDetail, ROUTES } from "@/lib/api";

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
  apiCache("hours");
  return apiDetail<BillDetail>(ROUTES.getBill(billId));
}
