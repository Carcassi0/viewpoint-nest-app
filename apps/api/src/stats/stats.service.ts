import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import {
  ContestedRollCall,
  MemberTerm,
  Party,
  PartyBoycott,
  RollCall,
  RollCallSummary,
} from '../database/entities/index.js';
import { NO_PARTY_COLOR } from '../common/sql.js';
import { BOYCOTT } from './methodology.js';

export type Overview = {
  rollCalls: number;
  withVotes: number;
  members: number;
  splits: number;
  lastDate: string | null;
};

export type MethodologyStats = {
  ages: {
    age: number;
    rollCalls: number;
    contested: number;
    dissent: number;
    partySplit: number;
    boycott: number;
  }[];
  /** 대수 × 정당별 집단 불참 건수 (기본 기준) */
  boycottsByParty: {
    age: number;
    partyName: string;
    color: string;
    logo: string | null;
    n: number;
  }[];
  /** 정당 불참 비율 임계값별 집단 불참 건수(표결×정당). 다른 조건은 기본값 그대로 */
  sensitivity: { age: number; threshold: number; n: number }[];
};

@Injectable()
export class StatsService {
  constructor(
    @InjectRepository(RollCall)
    private readonly rollCalls: Repository<RollCall>,
    @InjectRepository(PartyBoycott)
    private readonly boycotts: Repository<PartyBoycott>,
  ) {}

  async overview(age: number): Promise<Overview> {
    const members = this.rollCalls
      .createQueryBuilder()
      .subQuery()
      .select('count(*)::int')
      .from(MemberTerm, 'mt')
      .where('mt.age = :age')
      .getQuery();
    const row = await this.rollCalls
      .createQueryBuilder('rc')
      .leftJoin(RollCallSummary, 's', 's.rollCallId = rc.id')
      .select('count(*)::int', 'rollCalls')
      .addSelect(
        'count(*) filter (where s.yea + s.nay + s.abstain + s.absent > 0)::int',
        'withVotes',
      )
      .addSelect(members, 'members')
      .addSelect('count(*) filter (where s.partySplit)::int', 'splits')
      .addSelect(`to_char(max(rc.procDate), 'YYYY-MM-DD')`, 'lastDate')
      .where('rc.age = :age', { age })
      .getRawOne<Overview>();
    return row!;
  }

  async methodology(thresholds: readonly number[]): Promise<MethodologyStats> {
    const reason = (r: string) =>
      `count(*) filter (where '${r}' = any(c.reasons))::int`;
    // 임계값은 백분율 정수로 받아 정수 비교 (SQL 정의와 같은 방식)
    const pcts = [...new Set(thresholds.map((t) => Math.round(t * 100)))].sort(
      (a, b) => a - b,
    );

    const [ages, boycottsByParty, byAge] = await Promise.all([
      this.rollCalls
        .createQueryBuilder('rc')
        .leftJoin(ContestedRollCall, 'c', 'c.rollCallId = rc.id')
        .select('rc.age', 'age')
        .addSelect('count(*)::int', 'rollCalls')
        .addSelect('count(c.rollCallId)::int', 'contested')
        .addSelect(reason('dissent'), 'dissent')
        .addSelect(reason('party_split'), 'partySplit')
        .addSelect(reason('boycott'), 'boycott')
        .groupBy('rc.age')
        .orderBy('rc.age', 'DESC')
        .getRawMany<MethodologyStats['ages'][number]>(),

      this.boycotts
        .createQueryBuilder('pb')
        .innerJoin(Party, 'pt', 'pt.id = pb.partyId')
        .select('pb.age', 'age')
        .addSelect('pt.name', 'partyName')
        .addSelect(`coalesce(pt.color, '${NO_PARTY_COLOR}')`, 'color')
        .addSelect('pt.logo', 'logo')
        .addSelect('count(*)::int', 'n')
        .where('pb.isBoycott')
        .groupBy('pb.age')
        .addGroupBy('pt.id')
        .addGroupBy('pt.name')
        .addGroupBy('pt.color')
        .addGroupBy('pt.logo')
        .orderBy('pb.age', 'DESC')
        .addOrderBy('n', 'DESC')
        .getRawMany<MethodologyStats['boycottsByParty'][number]>(),

      // 임계값마다 집계 열 하나: n0, n1, ...
      pcts
        .reduce(
          (qb, pct, i) =>
            qb
              .addSelect(
                `count(*) filter (where pb.members >= :minMembers
                and pb.absent * 100 >= pb.members * :pct${i}
                and pb.othersAbsent * 100 < pb.others * :othersPct)::int`,
                `n${i}`,
              )
              .setParameter(`pct${i}`, pct),
          this.boycotts
            .createQueryBuilder('pb')
            .select('pb.age', 'age')
            .setParameters({
              minMembers: BOYCOTT.minMembers,
              othersPct: Math.round(BOYCOTT.othersAbsentRateBelow * 100),
            }),
        )
        .groupBy('pb.age')
        .orderBy('pb.age', 'DESC')
        .getRawMany<{ age: number } & Record<string, number>>(),
    ]);

    const sensitivity = byAge.flatMap((r) =>
      pcts.map((pct, i) => ({
        age: r.age,
        threshold: pct / 100,
        n: r[`n${i}`],
      })),
    );
    return { ages, boycottsByParty, sensitivity };
  }
}
