import { Injectable, Logger } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { Bill, RawResponse, RollCall } from '../../database/entities/index.js';
import {
  type JobContext,
  type JobHandler,
  JobStep,
} from '../../jobs/job-step.js';
import { AssemblyApi, type Row } from '../assembly-api.js';
import { CURRENT_AGE, chunks, num, parseParams, str } from '../ingest.util.js';

/**
 * 의안 + 표결(roll call) (기존 ingest roll-calls)
 * - 의안별 표결 집계(ncocpgfiaoituanbr): 표결이 있었던 의안 목록과 찬반 합계. 원본을 raw_responses에 남긴다.
 * - 의안 검색(nzmimeepazxkubdpn): 제안자·제안일 보강
 */
@Injectable()
@JobStep('ingest.roll-calls')
export class RollCallsStep implements JobHandler {
  private readonly logger = new Logger('ingest.roll-calls');

  constructor(
    private readonly ds: DataSource,
    private readonly api: AssemblyApi,
  ) {}

  async run(ctx: JobContext) {
    const ages = parseParams(ctx.payload).ages ?? [CURRENT_AGE];
    const out: Record<number, { rollCalls: number; duplicates: string[] }> = {};
    for (const age of ages) out[age] = await this.load(age);
    return out;
  }

  private async load(age: number) {
    const summary = await this.api.fetchAll('ncocpgfiaoituanbr', { AGE: age });
    await this.ds.getRepository(RawResponse).insert({
      service: 'ncocpgfiaoituanbr',
      params: { AGE: age },
      body: summary,
    });

    // 같은 의안이 두 번 나오면(20대 1건 확인) 투표 수가 큰 쪽을 쓴다
    const byBill = new Map<string, Row>();
    const duplicates: string[] = [];
    for (const r of summary) {
      const prev = byBill.get(String(r.BILL_ID));
      if (prev)
        duplicates.push(
          `${r.BILL_ID} (${r.BILL_NAME}): 투표 ${prev.VOTE_TCNT} vs ${r.VOTE_TCNT}`,
        );
      if (!prev || Number(r.VOTE_TCNT) > Number(prev.VOTE_TCNT))
        byBill.set(String(r.BILL_ID), r);
    }

    const bills = await this.api.fetchAll('nzmimeepazxkubdpn', { AGE: age });
    const billInfo = new Map(bills.map((b) => [String(b.BILL_ID), b]));

    const billRows = [...byBill.values()].map((r) => {
      const b = billInfo.get(String(r.BILL_ID));
      return {
        billId: String(r.BILL_ID),
        age,
        billNo: str(r.BILL_NO),
        name: String(r.BILL_NAME),
        kind: str(r.BILL_KIND_CD),
        committee: str(r.CURR_COMMITTEE),
        proposer: str(b?.PROPOSER),
        proposedAt: str(b?.PROPOSE_DT),
        procResult: str(r.PROC_RESULT_CD),
        detailUrl: str(r.LINK_URL) ?? str(b?.DETAIL_LINK),
      };
    });
    await this.ds.transaction(async (m) => {
      for (const part of chunks(billRows)) {
        // 제안자·제안일: 이번 응답에 없으면 이미 받은 값(의안 상세 보강)을 남긴다 (기존 coalesce(excluded, bills))
        const known = new Map(
          (
            await m.find(Bill, {
              select: { billId: true, proposer: true, proposedAt: true },
              where: { billId: In(part.map((b) => b.billId)) },
            })
          ).map((b) => [b.billId, b]),
        );
        const rows = part.map((b) => ({
          ...b,
          proposer: b.proposer ?? known.get(b.billId)?.proposer ?? null,
          proposedAt: b.proposedAt ?? known.get(b.billId)?.proposedAt ?? null,
        }));
        await m.upsert(Bill, rows, ['billId']);
      }
    });

    const rcRows = [...byBill.values()].map((r) => ({
      billId: String(r.BILL_ID),
      age,
      kind: '본회의',
      procDate: str(r.PROC_DT),
      result: str(r.PROC_RESULT_CD),
      memberTotal: num(r.MEMBER_TCNT),
      voteTotal: num(r.VOTE_TCNT),
      yea: num(r.YES_TCNT),
      nay: num(r.NO_TCNT),
      abstain: num(r.BLANK_TCNT),
    }));
    for (const part of chunks(rcRows)) {
      await this.ds
        .createQueryBuilder()
        .insert()
        .into(RollCall)
        .values(part)
        .orUpdate(
          [
            'proc_date',
            'result',
            'member_total',
            'vote_total',
            'yea',
            'nay',
            'abstain',
          ],
          ['bill_id', 'kind'],
        )
        .execute();
    }
    const enriched = billRows.filter((b) => b.proposer).length;
    this.logger.log(
      `${age}대 표결 ${rcRows.length} · 의안 정보 보강 ${enriched}/${billRows.length}`,
    );
    if (duplicates.length)
      this.logger.warn(`${age}대 중복 의안: ${duplicates.join(', ')}`);
    return { rollCalls: rcRows.length, duplicates };
  }
}
