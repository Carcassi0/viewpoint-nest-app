import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  Bill,
  BillDetail,
  CommitteeBill,
  RollCall,
} from '../../database/entities/index.js';
import {
  type JobContext,
  type JobHandler,
  JobStep,
} from '../../jobs/job-step.js';
import { AssemblyApi, type Row } from '../assembly-api.js';
import { CURRENT_AGE, day, parseParams, pool, text } from '../ingest.util.js';

/** 법률안 제안이유 및 주요내용(BPMBILLSUMMARY)은 법률안·청원만 준다 */
const SUMMARY_KINDS = new Set(['법률안', '청원']);
/** 연결 몇 개를 계속 다시 쓰며 나눠 쓴다(연결 수립이 느릴 때가 있다) */
const WORKERS = 4;
const INTERVAL_MS = 120;

/** 의안 상세(BILLINFODETAIL)의 경과 항목 */
export function progressFields(detail: Row | undefined) {
  return {
    committeeReferredAt: day(detail?.JRCMIT_CMMT_DT),
    committeePresentedAt: day(detail?.JRCMIT_PRSNT_DT),
    committeeProcessedAt: day(detail?.JRCMIT_PROC_DT),
    committeeResult: text(detail?.JRCMIT_PROC_RSLT),
    lawReferredAt: day(detail?.LAW_CMMT_DT),
    lawPresentedAt: day(detail?.LAW_PRSNT_DT),
    lawProcessedAt: day(detail?.LAW_PROC_DT),
    lawResult: text(detail?.LAW_PROC_RSLT),
    plenaryPresentedAt: day(detail?.RGS_PRSNT_DT),
    plenaryResolvedAt: day(detail?.RGS_RSLN_DT),
    plenaryConfName: text(detail?.RGS_CONF_NM),
    plenaryResult: text(detail?.RGS_CONF_RSLT),
    govTransferredAt: day(detail?.GVRN_TRSF_DT),
    promulgatedAt: day(detail?.PROM_DT),
    promulgationNo: text(detail?.PROM_NO),
    promulgatedLawName: text(detail?.PROM_LAW_NM),
  };
}

async function fetchDetail(
  api: AssemblyApi,
  billId: string,
  billNo: string | null,
  withSummary: boolean,
) {
  const opts = { pSize: 5, minIntervalMs: INTERVAL_MS };
  const detail = (
    await api.callPage('BILLINFODETAIL', { BILL_ID: billId }, opts)
  ).rows[0];
  let summary: string | null = null;
  if (billNo && withSummary) {
    const r = await api.callPage('BPMBILLSUMMARY', { BILL_NO: billNo }, opts);
    summary = text(
      (r.rows.find((x) => String(x.BILL_ID) === billId) ?? r.rows[0])?.SUMMARY,
    );
  }
  return { detail, summary };
}

/**
 * 의안 상세 보강, 표결이 있었던 의안만 (기존 ingest bill-details)
 * - 의안 상세정보: 제안자, 위원회·법사위·본회의 처리 경과, 정부 이송, 공포
 * - 제안이유 및 주요내용: 법률안·청원만
 * details_fetched_at이 비어 있는 의안만 받으므로 중단해도 이어서 돌릴 수 있다.
 */
@Injectable()
@JobStep('ingest.bill-details')
export class BillDetailsStep implements JobHandler {
  private readonly logger = new Logger('ingest.bill-details');

  constructor(
    private readonly ds: DataSource,
    private readonly api: AssemblyApi,
  ) {}

  async run(ctx: JobContext) {
    const p = parseParams(ctx.payload);
    const out: Record<
      number,
      { done: number; withSummary: number; problems: string[] }
    > = {};
    for (const age of p.ages ?? [CURRENT_AGE])
      out[age] = await this.load(age, p);
    return out;
  }

  private async load(age: number, opts: { force?: boolean; limit?: number }) {
    const qb = this.ds
      .getRepository(Bill)
      .createQueryBuilder('b')
      .select(['b.billId', 'b.billNo', 'b.kind', 'b.name'])
      .where('b.age = :age', { age })
      .andWhere(
        (sub) =>
          `EXISTS ${sub.subQuery().select('1').from(RollCall, 'rc').where('rc.billId = b.billId').getQuery()}`,
      )
      .orderBy('b.billId', 'ASC');
    if (!opts.force) qb.andWhere('b.detailsFetchedAt IS NULL');
    if (opts.limit) qb.limit(opts.limit);
    const todo = await qb.getMany();
    this.logger.log(`${age}대 받을 의안 ${todo.length}건`);

    const problems: string[] = [];
    let done = 0;
    let withSummary = 0;
    await pool(todo, WORKERS, async (b) => {
      let fetched;
      try {
        fetched = await fetchDetail(
          this.api,
          b.billId,
          b.billNo,
          SUMMARY_KINDS.has(b.kind ?? ''),
        );
      } catch (e) {
        problems.push(`${b.billId} ${b.name}: ${(e as Error).message}`);
        return; // details_fetched_at을 비워 두어 다음 실행에서 다시 받는다
      }
      const { detail, summary } = fetched;
      if (!detail) problems.push(`${b.billId} ${b.name}: 상세 없음`);
      if (summary) withSummary++;

      await this.ds
        .createQueryBuilder()
        .update(Bill)
        .set({
          summary,
          // 제안자·제안일은 상세에 없으면 이미 있는 값, 위원회는 이미 있는 값이 우선
          proposer: () => 'coalesce(:ppsr, proposer)',
          proposerKind: text(detail?.PPSR_KIND),
          proposedAt: () => 'coalesce(CAST(:ppslDt AS date), proposed_at)',
          committee: () => 'coalesce(committee, :jrcmit)',
          ...progressFields(detail),
          detailsFetchedAt: () => 'now()',
        })
        .where('bill_id = :id', { id: b.billId })
        .setParameters({
          ppsr: text(detail?.PPSR),
          ppslDt: day(detail?.PPSL_DT),
          jrcmit: text(detail?.JRCMIT_NM),
        })
        .execute();
      done++;
      if (done % 200 === 0 || done === todo.length) {
        this.logger.log(
          `${age}대 ${done}/${todo.length} · 주요내용 ${withSummary}`,
        );
      }
    });
    if (problems.length) this.logger.warn(`${age}대 문제 ${problems.length}건`);
    return { done, withSummary, problems: problems.slice(0, 50) };
  }
}

/**
 * 위원회 의안 중 본회의 표결이 없는(bills에 없는) 의안의 상세와 제안이유 및 주요내용 (기존 ingest committee-bill-details).
 * 한 번도 받지 않은 의안, 계류 중이면서 받은 지 7일이 지난 의안, 처리됐는데 받을 때는 결과가 없던 의안만 받는다.
 */
@Injectable()
@JobStep('ingest.committee-bill-details')
export class CommitteeBillDetailsStep implements JobHandler {
  private readonly logger = new Logger('ingest.committee-bill-details');

  constructor(
    private readonly ds: DataSource,
    private readonly api: AssemblyApi,
  ) {}

  async run(ctx: JobContext) {
    const opts = parseParams(ctx.payload);
    const qb = this.ds
      .createQueryBuilder()
      .select([
        'cb.billId AS "billId"',
        'cb.billNo AS "billNo"',
        'cb.name AS "name"',
      ])
      .from(CommitteeBill, 'cb')
      .leftJoin(BillDetail, 'd', 'd.billId = cb.billId')
      .where(
        (sub) =>
          `NOT EXISTS ${sub.subQuery().select('1').from(Bill, 'b').where('b.billId = cb.billId').getQuery()}`,
      )
      .orderBy(`(cb.status = 'pending')`, 'DESC')
      .addOrderBy(
        'coalesce(cb.processedAt, cb.referredAt, cb.proposedAt)',
        'DESC',
        'NULLS LAST',
      );
    if (!opts.force) {
      qb.andWhere(
        `(d.billId IS NULL
          OR (cb.status = 'pending' AND d.fetchedAt < now() - interval '7 days')
          OR (cb.status = 'processed' AND d.plenaryResult IS NULL AND d.committeeResult IS NULL AND d.fetchedAt < cb.processedAt))`,
      );
    }
    if (opts.limit) qb.limit(opts.limit);
    const todo = await qb.getRawMany<{
      billId: string;
      billNo: string | null;
      name: string;
    }>();
    this.logger.log(`받을 의안 ${todo.length}건`);

    const problems: string[] = [];
    let done = 0;
    await pool(todo, WORKERS, async (b) => {
      let fetched;
      try {
        fetched = await fetchDetail(this.api, b.billId, b.billNo, true);
      } catch (e) {
        problems.push(`${b.billId} ${b.name}: ${(e as Error).message}`);
        return;
      }
      const { detail, summary } = fetched;
      await this.ds.getRepository(BillDetail).upsert(
        {
          billId: b.billId,
          summary,
          proposer: text(detail?.PPSR),
          proposerKind: text(detail?.PPSR_KIND),
          proposedAt: day(detail?.PPSL_DT),
          committee: text(detail?.JRCMIT_NM),
          ...progressFields(detail),
          fetchedAt: new Date(),
        },
        ['billId'],
      );
      done++;
      if (done % 500 === 0 || done === todo.length)
        this.logger.log(`${done}/${todo.length}`);
    });
    if (problems.length) this.logger.warn(`문제 ${problems.length}건`);
    return { done, problems: problems.slice(0, 50) };
  }
}
