import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import {
  Bill,
  BillDetail as BillDetailRow,
  Committee,
  CommitteeBill,
  RollCall,
  Vote,
} from '../database/entities/index.js';
import { currentCommitteeId } from '../committees/lineage.js';

export type BillRollCall = {
  id: number;
  result: string | null;
  date: string | null;
  yea: number;
  nay: number;
  abstain: number;
  absent: number;
};

export type BillDetail = {
  billId: string;
  billNo: string | null;
  age: number;
  billName: string;
  kind: string | null;
  committee: string | null;
  proposer: string | null;
  proposedAt: string | null;
  summary: string | null;
  committeeReferredAt: string | null;
  committeeProcessedAt: string | null;
  committeeResult: string | null;
  lawReferredAt: string | null;
  lawProcessedAt: string | null;
  lawResult: string | null;
  plenaryResolvedAt: string | null;
  plenaryConfName: string | null;
  plenaryResult: string | null;
  govTransferredAt: string | null;
  promulgatedAt: string | null;
  promulgationNo: string | null;
  promulgatedLawName: string | null;
  detailUrl: string | null;
  /** 위원회 계류·처리 목록 기준 상태. 목록에 없으면 null */
  status: 'pending' | 'processed' | null;
  /** 최종 처리 결과(대안반영폐기, 철회 등 포함)와 날짜 */
  finalResult: string | null;
  processedAt: string | null;
  /** 지금 상임위원회 화면이 있으면 그 코드 */
  committeeId: string | null;
  /** 상세(경과·주요내용)를 받았는지 */
  hasDetails: boolean;
  /** 아직 처리되지 않은(계류 중인) 의안 */
  pending: boolean;
  /** 첫 본회의 표결의 결과와 날짜. 표결이 없으면 null */
  result: string | null;
  date: string | null;
  rollCalls: BillRollCall[];
};

const choiceCount = (c: string) =>
  `count(v.*) filter (where v.choice = '${c}')::int`;

@Injectable()
export class BillsService {
  constructor(
    @InjectRepository(Bill) private readonly bills: Repository<Bill>,
    @InjectRepository(CommitteeBill)
    private readonly committeeBills: Repository<CommitteeBill>,
    @InjectRepository(BillDetailRow)
    private readonly details: Repository<BillDetailRow>,
    @InjectRepository(RollCall)
    private readonly rollCalls: Repository<RollCall>,
    @InjectRepository(Committee)
    private readonly committees: Repository<Committee>,
  ) {}

  /**
   * 의안 한 건: 표결이 있는 의안은 bills, 없는 의안은 bill_details, 위원회 목록 값은 committee_bills.
   * 같은 값이 여럿이면 bills → bill_details → committee_bills 차례로 앞의 것을 쓴다.
   */
  async detail(billId: string): Promise<BillDetail | null> {
    const [b, cb, d] = await Promise.all([
      this.bills.findOneBy({ billId }),
      this.committeeBills.findOneBy({ billId }),
      this.details.findOneBy({ billId }),
    ]);
    if (!b && !cb) return null;

    const rollCalls = await this.rollCalls
      .createQueryBuilder('rc')
      .leftJoin(Vote, 'v', 'v.rollCallId = rc.id')
      .select('rc.id', 'id')
      .addSelect('rc.result', 'result')
      .addSelect(
        `coalesce((rc.procDate)::text, to_char(rc.votedAt at time zone 'Asia/Seoul', 'YYYY-MM-DD'))`,
        'date',
      )
      .addSelect(choiceCount('yea'), 'yea')
      .addSelect(choiceCount('nay'), 'nay')
      .addSelect(choiceCount('abstain'), 'abstain')
      .addSelect(choiceCount('absent'), 'absent')
      .where('rc.billId = :billId', { billId })
      .groupBy('rc.id')
      .orderBy('rc.id')
      .getRawMany<BillRollCall>();

    let committeeId: string | null = null;
    if (cb?.committeeId) {
      const id = currentCommitteeId(cb.committeeId);
      if (await this.committees.existsBy({ committeeId: id })) committeeId = id;
    }
    const first = rollCalls[0];
    return {
      billId,
      billNo: b?.billNo ?? cb?.billNo ?? null,
      age: (b?.age ?? cb?.age)!,
      billName: (b?.name ?? cb?.name)!,
      kind: b?.kind ?? d?.kind ?? null,
      committee: b?.committee ?? d?.committee ?? cb?.committeeName ?? null,
      proposer: b?.proposer ?? d?.proposer ?? cb?.proposer ?? null,
      proposedAt: b?.proposedAt ?? d?.proposedAt ?? cb?.proposedAt ?? null,
      summary: b?.summary ?? d?.summary ?? null,
      committeeReferredAt:
        b?.committeeReferredAt ??
        d?.committeeReferredAt ??
        cb?.referredAt ??
        null,
      committeeProcessedAt:
        b?.committeeProcessedAt ??
        d?.committeeProcessedAt ??
        cb?.committeeProcessedAt ??
        null,
      committeeResult:
        b?.committeeResult ?? d?.committeeResult ?? cb?.committeeResult ?? null,
      lawReferredAt: b?.lawReferredAt ?? d?.lawReferredAt ?? null,
      lawProcessedAt: b?.lawProcessedAt ?? d?.lawProcessedAt ?? null,
      lawResult: b?.lawResult ?? d?.lawResult ?? null,
      plenaryResolvedAt: b?.plenaryResolvedAt ?? d?.plenaryResolvedAt ?? null,
      plenaryConfName: b?.plenaryConfName ?? d?.plenaryConfName ?? null,
      plenaryResult: b?.plenaryResult ?? d?.plenaryResult ?? null,
      govTransferredAt: b?.govTransferredAt ?? d?.govTransferredAt ?? null,
      promulgatedAt: b?.promulgatedAt ?? d?.promulgatedAt ?? null,
      promulgationNo: b?.promulgationNo ?? d?.promulgationNo ?? null,
      promulgatedLawName:
        b?.promulgatedLawName ?? d?.promulgatedLawName ?? null,
      detailUrl: b?.detailUrl ?? cb?.detailUrl ?? null,
      status: (cb?.status as BillDetail['status']) ?? null,
      finalResult: cb?.result ?? null,
      processedAt: cb?.processedAt ?? null,
      hasDetails: (b?.detailsFetchedAt ?? null) !== null || d !== null,
      committeeId,
      pending: cb?.status === 'pending',
      result: first?.result ?? null,
      date: first?.date ?? null,
      rollCalls,
    };
  }
}
