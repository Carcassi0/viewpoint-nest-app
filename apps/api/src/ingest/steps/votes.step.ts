import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  Member,
  RollCall,
  Vote,
  type VoteChoice,
} from '../../database/entities/index.js';
import {
  type JobContext,
  type JobHandler,
  JobStep,
} from '../../jobs/job-step.js';
import { AssemblyApi, type Row } from '../assembly-api.js';
import {
  CURRENT_AGE,
  type Scalar,
  chunks,
  parseParams,
} from '../ingest.util.js';

const CHOICE: Record<string, VoteChoice> = {
  찬성: 'yea',
  반대: 'nay',
  기권: 'abstain',
  불참: 'absent',
};

/** "20191227 174902" → "2019-12-27T17:49:02+09:00" */
export function parseVoteDate(v: Scalar): string | null {
  const m = /^(\d{4})(\d{2})(\d{2})\s*(\d{2})(\d{2})(\d{2})?/.exec(
    String(v ?? ''),
  );
  return m
    ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] ?? '00'}+09:00`
    : null;
}

/**
 * 의원별 표결 (nojepdqqaweusdfbi). 표결 한 건에 API 한 번 (기존 ingest votes).
 * 이미 표가 들어간 표결은 건너뛴다(force로 다시 받기). 표결 하나씩 트랜잭션으로 넣으므로
 * 중간에 실패해 재시도되면 남은 것부터 이어서 받는다.
 */
@Injectable()
@JobStep('ingest.votes')
export class VotesStep implements JobHandler {
  private readonly logger = new Logger('ingest.votes');

  constructor(
    private readonly ds: DataSource,
    private readonly api: AssemblyApi,
  ) {}

  async run(ctx: JobContext) {
    const p = parseParams(ctx.payload);
    const out: Record<
      number,
      { rollCalls: number; votes: number; problems: string[] }
    > = {};
    for (const age of p.ages ?? [CURRENT_AGE])
      out[age] = await this.load(age, p);
    return out;
  }

  private async load(age: number, opts: { force?: boolean; limit?: number }) {
    const qb = this.ds
      .getRepository(RollCall)
      .createQueryBuilder('rc')
      .select(['rc.id', 'rc.billId', 'rc.memberTotal'])
      .where('rc.age = :age', { age })
      .orderBy('rc.procDate', 'ASC')
      .addOrderBy('rc.id', 'ASC');
    if (!opts.force) {
      qb.andWhere((sub) => {
        const q = sub
          .subQuery()
          .select('1')
          .from(Vote, 'v')
          .where('v.rollCallId = rc.id')
          .getQuery();
        return `NOT EXISTS ${q}`;
      });
    }
    if (opts.limit) qb.limit(opts.limit);
    const todo = await qb.getMany();

    const known = new Set(
      (
        await this.ds.getRepository(Member).find({ select: { monaCd: true } })
      ).map((m) => m.monaCd),
    );
    this.logger.log(`${age}대 받을 표결 ${todo.length}건`);
    const problems: string[] = [];
    let done = 0;
    let total = 0;
    const started = Date.now();

    for (const rc of todo) {
      const { rows } = await this.api.callPage('nojepdqqaweusdfbi', {
        AGE: age,
        BILL_ID: rc.billId,
      });
      if (!rows.length) {
        problems.push(`${rc.billId}: 의원별 표결 없음`);
        continue;
      }
      if (rc.memberTotal && rows.length !== rc.memberTotal) {
        problems.push(
          `${rc.billId}: 행 ${rows.length} ≠ 재적 ${rc.memberTotal}`,
        );
      }

      // 의원 테이블에 없는 의원은 최소 정보로 추가하고 기록한다
      for (const r of rows.filter((x) => !known.has(String(x.MONA_CD)))) {
        await this.ds
          .createQueryBuilder()
          .insert()
          .into(Member)
          .values({
            monaCd: String(r.MONA_CD),
            name: String(r.HG_NM),
            nameHanja: r.HJ_NM ? String(r.HJ_NM) : null,
          })
          .orIgnore()
          .execute();
        known.add(String(r.MONA_CD));
        problems.push(
          `${rc.billId}: 의원 목록에 없던 ${r.HG_NM}(${r.MONA_CD}) 추가`,
        );
      }

      const voteRows = rows.flatMap((r: Row) => {
        const choice = CHOICE[String(r.RESULT_VOTE_MOD)];
        if (!choice) {
          problems.push(
            `${rc.billId}: 알 수 없는 표결값 '${r.RESULT_VOTE_MOD}' (${r.HG_NM})`,
          );
          return [];
        }
        return [
          {
            rollCallId: rc.id,
            monaCd: String(r.MONA_CD),
            choice,
            apiPartyName: r.POLY_NM ? String(r.POLY_NM) : null,
          },
        ];
      });
      // 같은 의원이 두 번 나오면 마지막 행을 쓴다
      const unique = [...new Map(voteRows.map((v) => [v.monaCd, v])).values()];

      const first = rows[0];
      const votedAt = parseVoteDate(first.VOTE_DATE);
      await this.ds.transaction(async (m) => {
        await m.delete(Vote, { rollCallId: rc.id });
        for (const part of chunks(unique)) await m.insert(Vote, part);
        await m.update(RollCall, rc.id, {
          votedAt: votedAt ? new Date(votedAt) : null,
          sessionCd: first.SESSION_CD == null ? null : Number(first.SESSION_CD),
          currentsCd:
            first.CURRENTS_CD == null ? null : Number(first.CURRENTS_CD),
        });
      });

      done++;
      total += unique.length;
      if (done % 100 === 0 || done === todo.length) {
        const rate = done / ((Date.now() - started) / 1000);
        const eta = Math.round((todo.length - done) / rate / 60);
        this.logger.log(
          `${age}대 ${done}/${todo.length} · 표 ${total} · 남은 시간 약 ${eta}분`,
        );
      }
    }
    if (problems.length)
      this.logger.warn(`${age}대 확인 필요 ${problems.length}건`);
    return { rollCalls: done, votes: total, problems: problems.slice(0, 50) };
  }
}
