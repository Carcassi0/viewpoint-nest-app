/**
 * 기획 글(content/stories)과 주간 브리핑 내장 컴포넌트가 읽는 데이터.
 * 모든 조회는 기준일(asOf)까지의 표결만 센다. 표결 날짜는 화면과 같은 식(rcDate)을 쓴다.
 * 이탈 정의는 mv_member_stats와 같다: 본인이 찬·반을 했고 표결 당시 정당에 다수 의견이 있는 표결이 분모, 무소속 제외.
 */
import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import type { DataSource, Repository, SelectQueryBuilder } from 'typeorm';
import {
  Bill,
  ContestedRollCall,
  Member,
  MemberTerm,
  Party,
  PartyBoycott,
  PartyRollCallStat,
  RollCall,
  RollCallSummary,
  Vote,
} from '../database/entities/index.js';
import { NO_PARTY_COLOR, rcDate, rcDay } from '../common/sql.js';

export type StoryChoice = 'yea' | 'nay' | 'abstain' | 'absent';

export type StoryRollCall =
  | { status: 'missing'; id: number }
  | { status: 'after'; id: number; date: string; asOf: string }
  | {
      status: 'ok';
      id: number;
      age: number;
      billName: string;
      date: string;
      result: string | null;
      parties: {
        partyId: number | null;
        partyName: string;
        color: string;
        logo: string | null;
        yea: number;
        nay: number;
        abstain: number;
        absent: number;
        boycott: boolean;
      }[];
      members: {
        monaCd: string;
        name: string;
        partyName: string;
        partyColor: string;
        choice: StoryChoice;
      }[];
    };

export type DeviationOverviewRow = {
  age: number;
  rollCalls: number;
  rollCallsWithDeviation: number;
  deviations: number;
  /** 그중 정당 간 대립 표결에서 나온 이탈 표 */
  splitDeviations: number;
  base: number;
  rate: number;
};
export type DeviationPartyRow = {
  partyId: number;
  partyName: string;
  color: string;
  logo: string | null;
  deviations: number;
  base: number;
  rate: number;
};
export type DeviationLeader = {
  monaCd: string;
  name: string;
  partyName: string;
  color: string;
  logo: string | null;
  deviations: number;
  base: number;
  rate: number;
};
export type PartyRef = { name: string; color: string; logo: string | null };
export type DividedVote = {
  id: number;
  billName: string;
  date: string;
  result: string | null;
  deviations: number;
  parties: (PartyRef & { n: number })[];
};
export type BoycottOverviewRow = {
  age: number;
  rollCalls: number;
  boycottRollCalls: number;
  days: number;
};
export type BoycottPartyRow = {
  partyId: number;
  partyName: string;
  color: string;
  logo: string | null;
  boycotts: number;
  days: number;
  rollCalls: number;
};
export type BoycottDay = {
  date: string;
  parties: PartyRef[];
  boycottRollCalls: number;
  rollCalls: number;
  firstRollCallId: number;
};
export type BoycottYearRow = {
  year: number;
  rollCalls: number;
  boycottRollCalls: number;
};
export type StoryMember = {
  monaCd: string;
  name: string;
  photo: string | null;
  district: string | null;
  partyName: string;
  color: string;
  logo: string | null;
  rollCalls: number;
  yea: number;
  nay: number;
  abstain: number;
  absent: number;
  deviations: number;
  deviationBase: number;
  boycottAbsent: number;
};
export type RangeRollCall = {
  id: number;
  billName: string;
  date: string;
  result: string | null;
  yea: number;
  nay: number;
  abstain: number;
  absent: number;
  contested: string[];
};

/** 이탈 판정의 분모 조건. 별칭 v(Vote), p(PartyRollCallStat), pt(Party) */
const DEVIATION_BASE = `v.choice in ('yea', 'nay') AND p.majority IS NOT NULL AND pt.key <> '무소속'`;
const OFF_MAJORITY = 'count(*) filter (where v.choice::text <> p.majority)';

@Injectable()
export class StoriesService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(RollCall)
    private readonly rollCalls: Repository<RollCall>,
    @InjectRepository(Vote) private readonly votes: Repository<Vote>,
    @InjectRepository(PartyRollCallStat)
    private readonly partyStats: Repository<PartyRollCallStat>,
    @InjectRepository(PartyBoycott)
    private readonly boycotts: Repository<PartyBoycott>,
  ) {}

  /** 기준일까지, 이탈 분모에 드는 표 (v, rc, p, pt 별칭) */
  private deviationVotes(age: number, asOf: string): SelectQueryBuilder<Vote> {
    return this.votes
      .createQueryBuilder('v')
      .innerJoin(RollCall, 'rc', 'rc.id = v.rollCallId')
      .innerJoin(
        PartyRollCallStat,
        'p',
        'p.rollCallId = v.rollCallId AND p.partyId = v.partyIdAtVote',
      )
      .innerJoin(Party, 'pt', 'pt.id = p.partyId')
      .where('rc.age = :age', { age })
      .andWhere(`${rcDate()} <= :asOf`, { asOf })
      .andWhere(DEVIATION_BASE);
  }

  /** 표결에 정당 집단 불참이 있는지 (별칭 rc) */
  private hasBoycott(qb: SelectQueryBuilder<RollCall>): string {
    const sub = qb
      .subQuery()
      .select('1')
      .from(PartyBoycott, 'b')
      .where('b.rollCallId = rc.id')
      .andWhere('b.isBoycott')
      .getQuery();
    return `EXISTS ${sub}`;
  }

  /** 표결 한 건. 기준일 이후 표결이면 status "after"를 돌려 글이 미래 데이터를 인용하지 못하게 한다. */
  async rollCall(id: number, asOf: string): Promise<StoryRollCall> {
    const rc = await this.rollCalls
      .createQueryBuilder('rc')
      .innerJoin(Bill, 'b', 'b.billId = rc.billId')
      .select('rc.id', 'id')
      .addSelect('rc.age', 'age')
      .addSelect('b.name', 'billName')
      .addSelect(rcDay(), 'date')
      .addSelect('rc.result', 'result')
      .where('rc.id = :id', { id })
      .getRawOne<{
        id: number;
        age: number;
        billName: string;
        date: string;
        result: string | null;
      }>();
    if (!rc) return { status: 'missing', id };
    if (rc.date > asOf) return { status: 'after', id, date: rc.date, asOf };

    const [parties, members] = await Promise.all([
      this.partyStats
        .createQueryBuilder('p')
        .leftJoin(Party, 'pt', 'pt.id = p.partyId')
        .leftJoin(
          PartyBoycott,
          'pb',
          'pb.rollCallId = p.rollCallId AND pb.partyId = p.partyId',
        )
        .select('p.partyId', 'partyId')
        .addSelect(`coalesce(pt.name, '정당 미상')`, 'partyName')
        .addSelect(`coalesce(pt.color, '${NO_PARTY_COLOR}')`, 'color')
        .addSelect('pt.logo', 'logo')
        .addSelect('p.yea', 'yea')
        .addSelect('p.nay', 'nay')
        .addSelect('p.abstain', 'abstain')
        .addSelect('p.absent', 'absent')
        .addSelect('coalesce(pb.isBoycott, false)', 'boycott')
        .where('p.rollCallId = :id', { id })
        .orderBy('p.members', 'DESC')
        .addOrderBy('p.partyId')
        .getRawMany(),
      this.votes
        .createQueryBuilder('v')
        .innerJoin(Member, 'm', 'm.monaCd = v.monaCd')
        .leftJoin(Party, 'pt', 'pt.id = v.partyIdAtVote')
        .select('v.monaCd', 'monaCd')
        .addSelect('m.name', 'name')
        .addSelect(`coalesce(pt.name, '정당 미상')`, 'partyName')
        .addSelect(`coalesce(pt.color, '${NO_PARTY_COLOR}')`, 'partyColor')
        .addSelect('v.choice', 'choice')
        .where('v.rollCallId = :id', { id })
        .orderBy('m.name')
        .addOrderBy('v.monaCd')
        .getRawMany(),
    ]);
    return { status: 'ok', ...rc, parties, members };
  }

  /** 대수별 이탈 합계 */
  deviationOverview(asOf: string): Promise<DeviationOverviewRow[]> {
    const upTo = this.rollCalls
      .createQueryBuilder('rc')
      .select('rc.id', 'id')
      .addSelect('rc.age', 'age')
      .where(`${rcDate()} <= :asOf`, { asOf });
    // 표결별 이탈 표와 분모
    const perRollCall = this.votes
      .createQueryBuilder('v')
      .innerJoin('up_to', 'r', 'r.id = v.rollCallId')
      .innerJoin(RollCallSummary, 's', 's.rollCallId = v.rollCallId')
      .innerJoin(
        PartyRollCallStat,
        'p',
        'p.rollCallId = v.rollCallId AND p.partyId = v.partyIdAtVote',
      )
      .innerJoin(Party, 'pt', 'pt.id = p.partyId')
      .select('r.age', 'age')
      .addSelect('v.rollCallId', 'roll_call_id')
      .addSelect('bool_or(s.partySplit)', 'split')
      .addSelect(`${OFF_MAJORITY}::int`, 'dev')
      .addSelect('count(*)::int', 'base')
      .where(DEVIATION_BASE)
      .groupBy('r.age')
      .addGroupBy('v.rollCallId');

    return this.ds
      .createQueryBuilder()
      .addCommonTableExpression(upTo, 'up_to')
      .addCommonTableExpression(perRollCall, 'per_roll_call')
      .from('up_to', 'r')
      .leftJoin('per_roll_call', 'd', 'd.roll_call_id = r.id')
      .select('r.age', 'age')
      .addSelect('count(distinct r.id)::int', 'rollCalls')
      .addSelect(
        'count(distinct d.roll_call_id) filter (where d.dev > 0)::int',
        'rollCallsWithDeviation',
      )
      .addSelect('coalesce(sum(d.dev), 0)::int', 'deviations')
      .addSelect(
        'coalesce(sum(d.dev) filter (where d.split), 0)::int',
        'splitDeviations',
      )
      .addSelect('coalesce(sum(d.base), 0)::int', 'base')
      .addSelect(
        'coalesce(sum(d.dev)::float / nullif(sum(d.base), 0), 0)',
        'rate',
      )
      .groupBy('r.age')
      .orderBy('r.age', 'DESC')
      .getRawMany<DeviationOverviewRow>();
  }

  /** 정당(표결 당시 소속)별 이탈률. 찬반 표가 minBase 미만인 정당은 뺀다. */
  deviationByParty(
    age: number,
    asOf: string,
    minBase: number,
  ): Promise<DeviationPartyRow[]> {
    return this.deviationVotes(age, asOf)
      .select('pt.id', 'partyId')
      .addSelect('pt.name', 'partyName')
      .addSelect('pt.color', 'color')
      .addSelect('pt.logo', 'logo')
      .addSelect(`${OFF_MAJORITY}::int`, 'deviations')
      .addSelect('count(*)::int', 'base')
      .addSelect(`(${OFF_MAJORITY})::float / count(*)`, 'rate')
      .groupBy('pt.id')
      .addGroupBy('pt.name')
      .addGroupBy('pt.color')
      .addGroupBy('pt.logo')
      .having('count(*) >= :minBase', { minBase })
      .orderBy('base', 'DESC')
      .getRawMany<DeviationPartyRow>();
  }

  /**
   * 이탈률 상위 의원. 찬반 표가 minBase 미만이면 비율이 크게 흔들려 뺀다.
   * 정당은 기준일까지 마지막으로 표결한 때의 소속이다.
   */
  deviationLeaders(o: {
    age: number;
    asOf: string;
    minBase: number;
    limit: number;
    partyId?: number;
  }): Promise<DeviationLeader[]> {
    const x = this.deviationVotes(o.age, o.asOf)
      .select('v.monaCd', 'mona_cd')
      .addSelect('v.partyIdAtVote', 'party_id')
      .addSelect('v.choice', 'choice')
      .addSelect('p.majority', 'majority')
      .addSelect(rcDate(), 'd')
      .addSelect('rc.id', 'rc_id');
    if (o.partyId)
      x.andWhere('v.partyIdAtVote = :partyId', { partyId: o.partyId });

    return this.ds
      .createQueryBuilder()
      .addCommonTableExpression(x, 'x')
      .addCommonTableExpression(
        `select distinct on (mona_cd) mona_cd, party_id from x order by mona_cd, d desc, rc_id desc`,
        'last_party',
      )
      .from('x', 'x')
      .innerJoin(Member, 'm', 'm.monaCd = x.mona_cd')
      .innerJoin('last_party', 'l', 'l.mona_cd = x.mona_cd')
      .innerJoin(Party, 'pt', 'pt.id = l.party_id')
      .select('x.mona_cd', 'monaCd')
      .addSelect('m.name', 'name')
      .addSelect('pt.name', 'partyName')
      .addSelect('pt.color', 'color')
      .addSelect('pt.logo', 'logo')
      .addSelect(
        'count(*) filter (where x.choice::text <> x.majority)::int',
        'deviations',
      )
      .addSelect('count(*)::int', 'base')
      .addSelect(
        '(count(*) filter (where x.choice::text <> x.majority))::float / count(*)',
        'rate',
      )
      .groupBy('x.mona_cd')
      .addGroupBy('m.name')
      .addGroupBy('pt.name')
      .addGroupBy('pt.color')
      .addGroupBy('pt.logo')
      .having('count(*) >= :minBase', { minBase: o.minBase })
      .orderBy('rate', 'DESC')
      .addOrderBy('deviations', 'DESC')
      .addOrderBy('m.name')
      .limit(o.limit)
      .getRawMany<DeviationLeader>();
  }

  /** 정당 다수와 다르게 투표한 의원이 가장 많았던 표결 */
  mostDeviatedVotes(
    age: number,
    asOf: string,
    limit: number,
  ): Promise<DividedVote[]> {
    const perParty = this.deviationVotes(age, asOf)
      .andWhere('v.choice::text <> p.majority')
      .select('v.rollCallId', 'roll_call_id')
      .addSelect('pt.name', 'name')
      .addSelect('pt.color', 'color')
      .addSelect('pt.logo', 'logo')
      .addSelect('count(*)::int', 'n')
      .groupBy('v.rollCallId')
      .addGroupBy('pt.name')
      .addGroupBy('pt.color')
      .addGroupBy('pt.logo');

    return this.rollCalls
      .createQueryBuilder('rc')
      .addCommonTableExpression(perParty, 'per_party')
      .innerJoin('per_party', 'd', 'd.roll_call_id = rc.id')
      .innerJoin(Bill, 'b', 'b.billId = rc.billId')
      .select('rc.id', 'id')
      .addSelect('b.name', 'billName')
      .addSelect(rcDay(), 'date')
      .addSelect('rc.result', 'result')
      .addSelect('sum(d.n)::int', 'deviations')
      .addSelect(
        `json_agg(json_build_object('name', d.name, 'color', d.color, 'logo', d.logo, 'n', d.n) order by d.n desc, d.name)`,
        'parties',
      )
      .groupBy('rc.id')
      .addGroupBy('b.name')
      .orderBy('deviations', 'DESC')
      .addOrderBy('rc.id')
      .limit(limit)
      .getRawMany<DividedVote>();
  }

  /** 대수별 표결 수, 집단 불참 표결 수와 그 날짜 수 */
  boycottOverview(asOf: string): Promise<BoycottOverviewRow[]> {
    const qb = this.rollCalls.createQueryBuilder('rc');
    const boycott = this.hasBoycott(qb);
    return qb
      .select('rc.age', 'age')
      .addSelect('count(*)::int', 'rollCalls')
      .addSelect(`count(*) filter (where ${boycott})::int`, 'boycottRollCalls')
      .addSelect(
        `count(distinct ${rcDate()}) filter (where ${boycott})::int`,
        'days',
      )
      .where(`${rcDate()} <= :asOf`, { asOf })
      .groupBy('rc.age')
      .orderBy('rc.age', 'DESC')
      .getRawMany<BoycottOverviewRow>();
  }

  /** 정당별 집단 불참 표결 수와 날짜 수. rollCalls는 그 정당 의원이 한 명이라도 명단에 있던 표결 수. */
  boycottByParty(age: number, asOf: string): Promise<BoycottPartyRow[]> {
    return this.boycotts
      .createQueryBuilder('b')
      .innerJoin(RollCall, 'rc', 'rc.id = b.rollCallId')
      .innerJoin(Party, 'pt', 'pt.id = b.partyId')
      .select('pt.id', 'partyId')
      .addSelect('pt.name', 'partyName')
      .addSelect('pt.color', 'color')
      .addSelect('pt.logo', 'logo')
      .addSelect('count(*) filter (where b.isBoycott)::int', 'boycotts')
      .addSelect(
        `count(distinct ${rcDate()}) filter (where b.isBoycott)::int`,
        'days',
      )
      .addSelect('count(*)::int', 'rollCalls')
      .where('rc.age = :age', { age })
      .andWhere(`${rcDate()} <= :asOf`, { asOf })
      .groupBy('pt.id')
      .addGroupBy('pt.name')
      .addGroupBy('pt.color')
      .addGroupBy('pt.logo')
      .having('count(*) filter (where b.isBoycott) > 0')
      .orderBy('boycotts', 'DESC')
      .addOrderBy('pt.name')
      .getRawMany<BoycottPartyRow>();
  }

  /** 집단 불참 표결이 많았던 날. rollCalls는 그날 전체 표결 수. */
  boycottDays(age: number, asOf: string, limit: number): Promise<BoycottDay[]> {
    const days = this.rollCalls
      .createQueryBuilder('rc')
      .select('rc.id', 'id')
      .addSelect(rcDate(), 'd')
      .where('rc.age = :age', { age })
      .andWhere(`${rcDate()} <= :asOf`, { asOf });
    const boy = this.ds
      .createQueryBuilder()
      .from('days', 'r')
      .innerJoin(PartyBoycott, 'b', 'b.rollCallId = r.id AND b.isBoycott')
      .innerJoin(Party, 'pt', 'pt.id = b.partyId')
      .select('r.d', 'd')
      .addSelect('r.id', 'id')
      .addSelect('pt.id', 'party_id')
      .addSelect('pt.name', 'name')
      .addSelect('pt.color', 'color')
      .addSelect('pt.logo', 'logo');

    return this.ds
      .createQueryBuilder()
      .addCommonTableExpression(days, 'days')
      .addCommonTableExpression(boy, 'boy')
      .from('boy', 'boy')
      .select(`to_char(boy.d, 'YYYY-MM-DD')`, 'date')
      .addSelect(
        `(select json_agg(json_build_object('name', q.name, 'color', q.color, 'logo', q.logo) order by q.name)
          from (select distinct b2.party_id, b2.name, b2.color, b2.logo from boy b2 where b2.d = boy.d) q)`,
        'parties',
      )
      .addSelect('count(distinct boy.id)::int', 'boycottRollCalls')
      .addSelect(
        '(select count(*)::int from days r where r.d = boy.d)',
        'rollCalls',
      )
      .addSelect('min(boy.id)::int', 'firstRollCallId')
      .groupBy('boy.d')
      .orderBy('"boycottRollCalls"', 'DESC')
      .addOrderBy('boy.d')
      .limit(limit)
      .getRawMany<BoycottDay>();
  }

  /** 해(1~12월)별 집단 불참 표결 수. 대수가 바뀌는 해는 두 대수가 섞인다. */
  boycottByYear(asOf: string): Promise<BoycottYearRow[]> {
    const qb = this.rollCalls.createQueryBuilder('rc');
    return qb
      .select(`extract(year from ${rcDate()})::int`, 'year')
      .addSelect('count(*)::int', 'rollCalls')
      .addSelect(
        `count(*) filter (where ${this.hasBoycott(qb)})::int`,
        'boycottRollCalls',
      )
      .where(`${rcDate()} <= :asOf`, { asOf })
      .groupBy('1')
      .orderBy('1')
      .getRawMany<BoycottYearRow>();
  }

  /** 의원의 한 대수 표결 요약(기준일까지). 그 대수 표결 기록이 없으면 null. */
  async member(
    monaCd: string,
    age: number,
    asOf: string,
  ): Promise<StoryMember | null> {
    const x = this.votes
      .createQueryBuilder('v')
      .innerJoin(RollCall, 'rc', 'rc.id = v.rollCallId')
      .leftJoin(
        PartyRollCallStat,
        'p',
        'p.rollCallId = v.rollCallId AND p.partyId = v.partyIdAtVote',
      )
      .leftJoin(
        PartyBoycott,
        'pb',
        'pb.rollCallId = v.rollCallId AND pb.partyId = v.partyIdAtVote',
      )
      .leftJoin(Party, 'pt', 'pt.id = v.partyIdAtVote')
      .select('v.choice', 'choice')
      .addSelect('v.partyIdAtVote', 'party_id')
      .addSelect('p.majority', 'majority')
      .addSelect('pt.key', 'key')
      .addSelect('coalesce(pb.isBoycott, false)', 'boycott')
      .addSelect(rcDate(), 'd')
      .addSelect('rc.id', 'rc_id')
      .where('v.monaCd = :monaCd', { monaCd })
      .andWhere('rc.age = :age', { age })
      .andWhere(`${rcDate()} <= :asOf`, { asOf });

    const on = (cond: string) => `count(*) filter (where ${cond})::int`;
    const base = `x.choice in ('yea','nay') and x.majority is not null and x.key <> '무소속'`;
    const row = await this.ds
      .createQueryBuilder()
      .addCommonTableExpression(x, 'x')
      .addCommonTableExpression(
        'select party_id from x order by d desc, rc_id desc limit 1',
        'last_party',
      )
      .from('x', 'x')
      .innerJoin(Member, 'm', 'm.monaCd = :monaCd')
      .leftJoin('last_party', 'l', 'true')
      .leftJoin(Party, 'pt', 'pt.id = l.party_id')
      .leftJoin(MemberTerm, 'mt', 'mt.monaCd = m.monaCd AND mt.age = :age')
      .select('m.monaCd', 'monaCd')
      .addSelect('m.name', 'name')
      .addSelect('m.photo', 'photo')
      .addSelect('mt.district', 'district')
      .addSelect(`coalesce(pt.name, '정당 미상')`, 'partyName')
      .addSelect(`coalesce(pt.color, '${NO_PARTY_COLOR}')`, 'color')
      .addSelect('pt.logo', 'logo')
      .addSelect('count(*)::int', 'rollCalls')
      .addSelect(on(`x.choice = 'yea'`), 'yea')
      .addSelect(on(`x.choice = 'nay'`), 'nay')
      .addSelect(on(`x.choice = 'abstain'`), 'abstain')
      .addSelect(on(`x.choice = 'absent'`), 'absent')
      .addSelect(on(`${base} and x.choice::text <> x.majority`), 'deviations')
      .addSelect(on(base), 'deviationBase')
      .addSelect(on(`x.choice = 'absent' and x.boycott`), 'boycottAbsent')
      .groupBy('m.monaCd')
      .addGroupBy('m.name')
      .addGroupBy('m.photo')
      .addGroupBy('mt.district')
      .addGroupBy('pt.name')
      .addGroupBy('pt.color')
      .addGroupBy('pt.logo')
      .getRawOne<StoryMember>();
    return row && row.rollCalls > 0 ? row : null;
  }

  /** from~to(둘 다 포함) 사이 표결. to가 기준일보다 늦으면 기준일까지만 읽는다. */
  rollCallRange(o: {
    from: string;
    to: string;
    asOf: string;
    contestedOnly?: boolean;
  }): Promise<RangeRollCall[]> {
    const to = o.to < o.asOf ? o.to : o.asOf;
    const qb = this.rollCalls
      .createQueryBuilder('rc')
      .innerJoin(Bill, 'b', 'b.billId = rc.billId')
      .innerJoin(RollCallSummary, 's', 's.rollCallId = rc.id')
      .leftJoin(ContestedRollCall, 'c', 'c.rollCallId = rc.id')
      .select('rc.id', 'id')
      .addSelect('b.name', 'billName')
      .addSelect(rcDay(), 'date')
      .addSelect('rc.result', 'result')
      .addSelect('s.yea', 'yea')
      .addSelect('s.nay', 'nay')
      .addSelect('s.abstain', 'abstain')
      .addSelect('s.absent', 'absent')
      .addSelect(`coalesce(c.reasons, '{}')`, 'contested')
      .where(`${rcDate()} BETWEEN :from AND :to`, { from: o.from, to });
    if (o.contestedOnly) qb.andWhere('c.rollCallId IS NOT NULL');
    return qb.orderBy(rcDate()).addOrderBy('rc.id').getRawMany<RangeRollCall>();
  }
}
