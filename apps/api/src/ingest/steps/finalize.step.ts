import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Bill, RollCall, Vote } from '../../database/entities/index.js';
import {
  ContestedRollCall,
  MATERIALIZED_VIEWS_IN_ORDER,
  PartyBoycott,
} from '../../database/views/stats.views.js';
import {
  type JobContext,
  type JobHandler,
  JobStep,
} from '../../jobs/job-step.js';
import { CURRENT_AGE, parseParams } from '../ingest.util.js';

/** 표결 날짜(한국 시각): 표결 시각이 있으면 그 날짜, 없으면 처리일 */
const RC_DATE = `coalesce((rc.voted_at at time zone 'Asia/Seoul')::date, rc.proc_date)`;
/** 이 표(votes 행)의 의원·대수에 해당하는 소속 정당 구간 */
const MEMBERSHIPS = `FROM roll_calls rc
  JOIN party_memberships pm ON pm.mona_cd = votes.mona_cd AND pm.age = rc.age
  WHERE rc.id = votes.roll_call_id`;
const IN_INTERVAL = `${RC_DATE} >= pm.start_date AND (pm.end_date IS NULL OR ${RC_DATE} < pm.end_date)`;
const ENDS_THAT_DAY = `pm.end_date = ${RC_DATE}`;

/**
 * 적재 후 처리 (기존 ingest finalize)
 * 1. 표결 당시 정당(votes.party_id_at_vote)을 소속 정당 구간으로 계산
 * 2. 지표 materialized view 갱신
 * 3. roll_calls의 불참 수를 실제 표로 채움
 * 4. API 집계(찬성·반대·기권)와 의원별 표 합계를 비교해 불일치를 결과로 남김
 */
@Injectable()
@JobStep('finalize.refresh')
export class FinalizeStep implements JobHandler {
  private readonly logger = new Logger('finalize.refresh');

  constructor(private readonly ds: DataSource) {}

  async run(ctx: JobContext) {
    const ages = parseParams(ctx.payload).ages ?? [CURRENT_AGE];
    const out: Record<number, unknown> = {};
    for (const age of ages) out[age] = await this.finalize(age);
    return out;
  }

  /** 이 대수의 표 중 조건에 맞는 소속 정당 구간이 있는 표에 그 정당을 넣는다 */
  private assignParty(age: number, condition: string, onlyUnassigned: boolean) {
    const qb = this.ds
      .createQueryBuilder()
      .update(Vote)
      .set({
        // 구간이 겹치면 늦게 시작한 구간 (기존 UPDATE … FROM은 아무 행이나 골랐다)
        partyIdAtVote: () =>
          `(SELECT pm.party_id ${MEMBERSHIPS} AND ${condition} ORDER BY pm.start_date DESC, pm.id DESC LIMIT 1)`,
      })
      .where('roll_call_id IN (SELECT id FROM roll_calls WHERE age = :age)', {
        age,
      })
      .andWhere(`EXISTS (SELECT 1 ${MEMBERSHIPS} AND ${condition})`);
    if (onlyUnassigned) qb.andWhere('party_id_at_vote IS NULL');
    return qb.execute();
  }

  private async finalize(age: number) {
    const assigned = await this.assignParty(age, IN_INTERVAL, false);
    // 사퇴일 당일 표결: 사퇴는 보통 그날 본회의에서 처리되어 그날 명단에는 남아 있다.
    // 위에서 정당을 못 찾은 표 중 그날 끝나는 구간이 있으면 그 정당으로 본다.
    // (당적 변경일은 다음 구간이 그날 시작하므로 위에서 이미 배정된다.)
    await this.assignParty(age, ENDS_THAT_DAY, true);

    // 지표 뷰 갱신 (순서 중요: 정당별 집계 → 표결 요약·의원 지표 → 집단 불참 → 갈린 표결)
    // TypeORM에 REFRESH API가 없어 이 문장만 직접 쓴다
    for (const view of MATERIALIZED_VIEWS_IN_ORDER) {
      await this.ds.query(`REFRESH MATERIALIZED VIEW ${view}`);
    }

    const unassigned = await this.ds
      .getRepository(Vote)
      .createQueryBuilder('v')
      .innerJoin(RollCall, 'rc', 'rc.id = v.rollCallId')
      .where('rc.age = :age AND v.partyIdAtVote IS NULL', { age })
      .getCount();

    await this.ds
      .createQueryBuilder()
      .update(RollCall)
      .set({
        absent: () =>
          `(SELECT count(*) FILTER (WHERE v.choice = 'absent')::int FROM votes v WHERE v.roll_call_id = roll_calls.id)`,
      })
      .where('age = :age', { age })
      .andWhere(
        'EXISTS (SELECT 1 FROM votes v WHERE v.roll_call_id = roll_calls.id)',
      )
      .execute();

    const counted = (qb: import('typeorm').SelectQueryBuilder<Vote>) =>
      qb
        .select('v.rollCallId', 'roll_call_id')
        .addSelect(`count(*) FILTER (WHERE v.choice = 'yea')::int`, 'yea')
        .addSelect(`count(*) FILTER (WHERE v.choice = 'nay')::int`, 'nay')
        .addSelect(
          `count(*) FILTER (WHERE v.choice = 'abstain')::int`,
          'abstain',
        )
        .from(Vote, 'v')
        .groupBy('v.rollCallId');
    const mismatches = await this.ds
      .createQueryBuilder()
      .select('rc.billId', 'billId')
      .addSelect('b.name', 'name')
      .addSelect(`concat_ws('/', rc.yea, rc.nay, rc.abstain)`, 'api')
      .addSelect(`concat_ws('/', c.yea, c.nay, c.abstain)`, 'counted')
      .from(RollCall, 'rc')
      .innerJoin(Bill, 'b', 'b.billId = rc.billId')
      .innerJoin((qb) => counted(qb as never), 'c', 'c.roll_call_id = rc.id')
      .where('rc.age = :age', { age })
      .andWhere(
        '(rc.yea, rc.nay, rc.abstain) IS DISTINCT FROM (c.yea, c.nay, c.abstain)',
      )
      .getRawMany<{
        billId: string;
        name: string;
        api: string;
        counted: string;
      }>();

    const rollCalls = await this.ds.getRepository(RollCall).countBy({ age });
    const withVotes = await this.ds
      .getRepository(RollCall)
      .createQueryBuilder('rc')
      .where('rc.age = :age', { age })
      .andWhere(
        (sub) =>
          `EXISTS ${sub.subQuery().select('1').from(Vote, 'v').where('v.rollCallId = rc.id').getQuery()}`,
      )
      .getCount();
    const votes = await this.ds
      .getRepository(Vote)
      .createQueryBuilder('v')
      .innerJoin(RollCall, 'rc', 'rc.id = v.rollCallId')
      .where('rc.age = :age', { age })
      .getCount();
    const boycotts = await this.ds
      .getRepository(PartyBoycott)
      .countBy({ age, isBoycott: true });
    const contested = await this.ds
      .getRepository(ContestedRollCall)
      .countBy({ age });

    const result = {
      rollCalls,
      withVotes,
      votes,
      assigned: assigned.affected ?? 0,
      unassigned,
      boycotts,
      contested,
      mismatches: mismatches.slice(0, 50),
    };
    this.logger.log(
      `${age}대 표결 ${rollCalls} (표 있음 ${withVotes}) · 표 ${votes} · 정당 배정 ${result.assigned} · ` +
        `정당 미배정 ${unassigned} · 집계 불일치 ${mismatches.length} · 집단 불참 ${boycotts} · 갈린 표결 ${contested}`,
    );
    return result;
  }
}
