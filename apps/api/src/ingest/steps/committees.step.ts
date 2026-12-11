import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  Committee,
  CommitteeBill,
  CommitteeMember,
  Member,
} from '../../database/entities/index.js';
import {
  type JobContext,
  type JobHandler,
  JobStep,
} from '../../jobs/job-step.js';
import { AssemblyApi, type Row } from '../assembly-api.js';
import { CURRENT_AGE, chunks, num, parseParams } from '../ingest.util.js';

const KIND = '상임위원회';
const s = (v: Row[string] | undefined) =>
  v == null || v === '' ? null : String(v).trim();

/**
 * 상임위원회와 위원 명단, 위원회 의안 (기존 ingest committees)
 * - 위원회 현황(nxrvzonlafugpqjuh): 코드·이름·정수·현원. 상임위원회만.
 * - 위원 명단(nktulghcadyhmiqxi): 위원장·간사·위원. 지금 구성만 준다.
 * - 계류의안(nwbqublzajtcqpdae)·처리의안(nzpltgfqabtcpsmai): 지금 소관위원회.
 * 모두 지금 상태를 주는 API라 받을 때마다 대수 단위로 통째로 바꾼다(한 트랜잭션).
 * 위원회 API는 지금 구성만 주므로 ages를 주지 않으면 지금 대수만.
 */
@Injectable()
@JobStep('ingest.committees')
export class CommitteesStep implements JobHandler {
  private readonly logger = new Logger('ingest.committees');

  constructor(
    private readonly ds: DataSource,
    private readonly api: AssemblyApi,
  ) {}

  async run(ctx: JobContext) {
    const ages = parseParams(ctx.payload).ages ?? [CURRENT_AGE];
    const out: Record<number, unknown> = {};
    for (const age of ages) out[age] = await this.load(age);
    return out;
  }

  private async load(age: number) {
    const fetchedAt = new Date();
    const list = (await this.api.fetchAll('nxrvzonlafugpqjuh', {})).filter(
      (r) => r.CMT_DIV_NM === KIND,
    );
    const ids = new Set(list.map((r) => String(r.HR_DEPT_CD)));
    const roster = (await this.api.fetchAll('nktulghcadyhmiqxi', {})).filter(
      (r) => ids.has(String(r.DEPT_CD)),
    );
    const pending = await this.api.fetchAll('nwbqublzajtcqpdae', { AGE: age });
    const processed = await this.api.fetchAll('nzpltgfqabtcpsmai', {
      AGE: age,
    });

    const committees = list.map((r, i) => ({
      committeeId: String(r.HR_DEPT_CD),
      age,
      name: String(r.COMMITTEE_NAME),
      kind: KIND,
      sort: i,
      seatsLimit: num(r.LIMIT_CNT),
      seatsCurrent: num(r.CURR_CNT),
      fetchedAt,
    }));
    const members = new Map<string, Partial<CommitteeMember>>();
    for (const r of roster) {
      const key = `${r.DEPT_CD}:${r.MONA_CD}`;
      if (!r.MONA_CD || members.has(key)) continue;
      members.set(key, {
        committeeId: String(r.DEPT_CD),
        monaCd: String(r.MONA_CD),
        name: String(r.HG_NM),
        role: s(r.JOB_RES_NM) ?? '위원',
        partyName: s(r.POLY_NM),
      });
    }

    const bills = new Map<string, Partial<CommitteeBill>>();
    const bill = (
      r: Row,
      status: 'pending' | 'processed',
    ): Partial<CommitteeBill> => ({
      billId: String(r.BILL_ID),
      age,
      billNo: s(r.BILL_NO),
      name: String(r.BILL_NAME),
      proposer: s(r.PROPOSER),
      proposerKind: s(r.PROPOSER_KIND),
      proposedAt: s(r.PROPOSE_DT),
      committeeId: s(r.CURR_COMMITTEE_ID),
      committeeName: s(r.CURR_COMMITTEE),
      status,
      referredAt: s(r.COMMITTEE_DT),
      committeeProcessedAt: s(r.CMT_PROC_DT),
      committeeResult: s(r.CMT_PROC_RESULT_CD),
      processedAt: status === 'processed' ? s(r.PROC_DT) : null,
      result: status === 'processed' ? s(r.PROC_RESULT_CD) : null,
      detailUrl: s(r.LINK_URL),
    });
    for (const r of pending) bills.set(String(r.BILL_ID), bill(r, 'pending'));
    // 두 목록에 다 있으면(받는 사이에 처리된 의안) 처리 쪽을 따른다
    for (const r of processed)
      bills.set(String(r.BILL_ID), bill(r, 'processed'));

    await this.ds.transaction(async (m) => {
      // 위원 명단은 위원회를 지우면 같이 지워진다(FK CASCADE)
      await m.delete(Committee, { age });
      await m.insert(Committee, committees);
      const ms = [...members.values()];
      for (const part of chunks(ms)) await m.insert(CommitteeMember, part);
      await m.delete(CommitteeBill, { age });
      for (const part of chunks([...bills.values()]))
        await m.insert(CommitteeBill, part);
    });

    const unknown = await this.ds
      .createQueryBuilder()
      .from(CommitteeMember, 'cm')
      .leftJoin(Member, 'm', 'm.monaCd = cm.monaCd')
      .where('m.monaCd IS NULL')
      .getCount();
    this.logger.log(
      `${age}대 상임위원회 ${committees.length}곳 · 위원 ${members.size}자리` +
        `${unknown ? ` (의원 정보 없는 ${unknown}명)` : ''} · 계류 ${pending.length}건 · 처리 ${processed.length}건`,
    );
    return {
      committees: committees.length,
      seats: members.size,
      unknownMembers: unknown,
      pending: pending.length,
      processed: processed.length,
    };
  }
}
