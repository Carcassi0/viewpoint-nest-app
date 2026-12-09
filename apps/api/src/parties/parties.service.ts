import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import {
  Member,
  MemberTerm,
  Party,
  PartyMembership,
  PartyRollCallStat,
  RollCall,
  Vote,
} from '../database/entities/index.js';
import { MEMBERSHIP_END } from '../members/members.service.js';
import { day, rcDate } from '../common/sql.js';

export type PartySummary = {
  id: number;
  name: string;
  color: string;
  logo: string | null;
  members: number;
  rollCalls: number;
  cohesion: number | null;
};

export type PartyOption = {
  id: number;
  name: string;
  color: string;
  logo: string | null;
  members: number;
};

export type PartyDetail = {
  party: {
    id: number;
    name: string;
    key: string;
    color: string;
    logo: string | null;
  };
  ages: {
    age: number;
    members: number;
    rollCalls: number;
    cohesion: number | null;
  }[];
  agreement: {
    partyId: number;
    name: string;
    color: string;
    logo: string | null;
    shared: number;
    agreeRate: number;
  }[];
  deviators: {
    monaCd: string;
    name: string;
    deviations: number;
    base: number;
    rate: number;
  }[];
  members: {
    monaCd: string;
    name: string;
    district: string | null;
    start: string;
    end: string | null;
  }[];
  /** 월별 결집도 (그 달 표결이 5건 이상인 달만) */
  trend: { month: string; cohesion: number; rollCalls: number }[];
};

/**
 * 정당 결집도(Rice index): 표결별 |찬성-반대|/(찬성+반대)의 평균.
 * 찬반 투표자 2명 이상인 표결만(1명이면 항상 1이라 뜻이 없다). 별칭 p(PartyRollCallStat).
 */
const RICE = 'abs(p.yea - p.nay)::float / nullif(p.yea + p.nay, 0)';
const COHESION = `avg(${RICE}) filter (where p.yea + p.nay >= 2)`;
/** 정당 다수와 다른 표. 별칭 v(Vote), p(PartyRollCallStat) */
const OFF_MAJORITY = 'count(*) filter (where v.choice::text <> p.majority)';

@Injectable()
export class PartiesService {
  constructor(
    @InjectRepository(Party) private readonly parties: Repository<Party>,
    @InjectRepository(PartyMembership)
    private readonly memberships: Repository<PartyMembership>,
    @InjectRepository(PartyRollCallStat)
    private readonly stats: Repository<PartyRollCallStat>,
    @InjectRepository(Vote) private readonly votes: Repository<Vote>,
  ) {}

  /** 정당의 그 대수 소속 의원 수 (서브쿼리). ageExpr는 바깥 쿼리의 대수 식 */
  private memberCount(partyExpr: string, ageExpr: string): string {
    return this.memberships
      .createQueryBuilder()
      .subQuery()
      .select('count(distinct pm.monaCd)::int')
      .from(PartyMembership, 'pm')
      .where(`pm.partyId = ${partyExpr}`)
      .andWhere(`pm.age = ${ageExpr}`)
      .getQuery();
  }

  list(age: number): Promise<PartySummary[]> {
    return this.parties
      .createQueryBuilder('pt')
      .innerJoin(PartyRollCallStat, 'p', 'p.partyId = pt.id AND p.age = :age', {
        age,
      })
      .select('pt.id', 'id')
      .addSelect('pt.name', 'name')
      .addSelect('pt.color', 'color')
      .addSelect('pt.logo', 'logo')
      .addSelect(this.memberCount('pt.id', ':age'), 'members')
      .addSelect('count(p.*)::int', 'rollCalls')
      .addSelect(COHESION, 'cohesion')
      .where(`pt.key <> '무소속'`)
      .groupBy('pt.id')
      .orderBy('members', 'DESC')
      .addOrderBy('pt.name')
      .addOrderBy('pt.id')
      .getRawMany<PartySummary>();
  }

  /** 대수별 정당 선택지: 그 대수에 소속 구간이 있는 정당 */
  options(age: number): Promise<PartyOption[]> {
    return this.memberships
      .createQueryBuilder('pm')
      .innerJoin(Party, 'pt', 'pt.id = pm.partyId')
      .select('pt.id', 'id')
      .addSelect('pt.name', 'name')
      .addSelect('pt.color', 'color')
      .addSelect('pt.logo', 'logo')
      .addSelect('count(distinct pm.monaCd)::int', 'members')
      .where('pm.age = :age', { age })
      .groupBy('pt.id')
      .orderBy('members', 'DESC')
      .addOrderBy('pt.name')
      .addOrderBy('pt.id')
      .getRawMany<PartyOption>();
  }

  async detail(id: number, age: number): Promise<PartyDetail | null> {
    const party = await this.parties.findOne({
      select: { id: true, name: true, key: true, color: true, logo: true },
      where: { id },
    });
    if (!party) return null;

    const [ages, agreement, deviators, members, trend] = await Promise.all([
      this.stats
        .createQueryBuilder('p')
        .select('p.age', 'age')
        .addSelect(this.memberCount(':id', 'p.age'), 'members')
        .addSelect('count(*)::int', 'rollCalls')
        .addSelect(COHESION, 'cohesion')
        .where('p.partyId = :id', { id })
        .groupBy('p.age')
        .orderBy('p.age', 'DESC')
        .getRawMany<PartyDetail['ages'][number]>(),

      // 정당 간 일치율: 두 정당 모두 다수 의견(찬반 투표 5명 이상)이 있는 표결 중 같은 쪽인 비율
      this.stats
        .createQueryBuilder('a')
        .innerJoin(
          PartyRollCallStat,
          'o',
          'o.rollCallId = a.rollCallId AND o.partyId <> a.partyId',
        )
        .innerJoin(Party, 'pt', 'pt.id = o.partyId')
        .select('o.partyId', 'partyId')
        .addSelect('pt.name', 'name')
        .addSelect('pt.color', 'color')
        .addSelect('pt.logo', 'logo')
        .addSelect('count(*)::int', 'shared')
        .addSelect('avg((a.majority = o.majority)::int)::float', 'agreeRate')
        .where('a.partyId = :id', { id })
        .andWhere('a.age = :age', { age })
        .andWhere('a.majority IS NOT NULL AND o.majority IS NOT NULL')
        .andWhere('a.yea + a.nay >= 5 AND o.yea + o.nay >= 5')
        .andWhere(`pt.key <> '무소속'`)
        .groupBy('o.partyId')
        .addGroupBy('pt.name')
        .addGroupBy('pt.color')
        .addGroupBy('pt.logo')
        .having('count(*) >= 20')
        .orderBy('shared', 'DESC')
        .getRawMany<PartyDetail['agreement'][number]>(),

      this.votes
        .createQueryBuilder('v')
        .innerJoin(
          PartyRollCallStat,
          'p',
          'p.rollCallId = v.rollCallId AND p.partyId = v.partyIdAtVote',
        )
        .innerJoin(Member, 'm', 'm.monaCd = v.monaCd')
        .select('v.monaCd', 'monaCd')
        .addSelect('m.name', 'name')
        .addSelect(`${OFF_MAJORITY}::int`, 'deviations')
        .addSelect('count(*)::int', 'base')
        .addSelect(`(${OFF_MAJORITY})::float / count(*)`, 'rate')
        .where('v.partyIdAtVote = :id', { id })
        .andWhere('p.age = :age', { age })
        .andWhere(`v.choice in ('yea','nay')`)
        .andWhere('p.majority IS NOT NULL')
        .groupBy('v.monaCd')
        .addGroupBy('m.name')
        .having(`${OFF_MAJORITY} > 0`)
        .orderBy('rate', 'DESC')
        .addOrderBy('deviations', 'DESC')
        .limit(15)
        .getRawMany<PartyDetail['deviators'][number]>(),

      this.memberships
        .createQueryBuilder('pm')
        .innerJoin(Member, 'm', 'm.monaCd = pm.monaCd')
        .leftJoin(MemberTerm, 'mt', 'mt.monaCd = pm.monaCd AND mt.age = pm.age')
        .select('pm.monaCd', 'monaCd')
        .addSelect('m.name', 'name')
        .addSelect('mt.district', 'district')
        .addSelect(day('pm.startDate'), 'start')
        .addSelect(MEMBERSHIP_END, 'end')
        .where('pm.partyId = :id', { id })
        .andWhere('pm.age = :age', { age })
        .orderBy('m.name')
        .addOrderBy('pm.startDate')
        .getRawMany<PartyDetail['members'][number]>(),

      this.stats
        .createQueryBuilder('p')
        .innerJoin(RollCall, 'rc', 'rc.id = p.rollCallId')
        .select(`to_char(date_trunc('month', ${rcDate()}), 'YYYY-MM')`, 'month')
        .addSelect(`avg(${RICE})`, 'cohesion')
        .addSelect('count(*)::int', 'rollCalls')
        .where('p.partyId = :id', { id })
        .andWhere('p.age = :age', { age })
        .andWhere('p.yea + p.nay >= 2')
        .groupBy('1')
        .having('count(*) >= 5')
        .orderBy('1')
        .getRawMany<PartyDetail['trend'][number]>(),
    ]);
    return {
      party: party as PartyDetail['party'],
      ages,
      agreement,
      deviators,
      members,
      trend,
    };
  }
}
