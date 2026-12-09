import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository, SelectQueryBuilder } from 'typeorm';
import {
  Bill,
  Member,
  MemberTerm,
  Party,
  PartyBoycott,
  PartyRollCallStat,
  RollCall,
  RollCallSummary,
  Vote,
} from '../database/entities/index.js';
import {
  DEVIATED,
  NO_PARTY_COLOR,
  PAGE_SIZE,
  day,
  rcDay,
  rcTime,
} from '../common/sql.js';
import type { Choice, RollCallFilter } from './roll-calls.dto.js';

export type RollCallListItem = {
  id: number;
  billName: string;
  kind: string | null;
  committee: string | null;
  result: string | null;
  date: string;
  yea: number;
  nay: number;
  abstain: number;
  absent: number;
  partySplit: boolean;
  /** 집단 불참한 정당 이름 (없으면 빈 배열) */
  boycottParties: string[];
};

export type PartyBreakdown = {
  partyId: number | null;
  partyName: string;
  color: string;
  logo: string | null;
  yea: number;
  nay: number;
  abstain: number;
  absent: number;
  majority: Choice | null;
  boycott: boolean;
};

export type MemberVote = {
  monaCd: string;
  name: string;
  partyId: number | null;
  partyName: string;
  color: string;
  logo: string | null;
  district: string | null;
  reelection: string | null;
  photo: string | null;
  choice: Choice;
  deviated: boolean;
  boycott: boolean;
};

/** 의원별 표가 있으면 그 합계, 아직 없으면 API 요약 수치 */
const HAS_VOTES = 's.yea + s.nay + s.abstain + s.absent > 0';

@Injectable()
export class RollCallsService {
  constructor(
    @InjectRepository(RollCall)
    private readonly rollCalls: Repository<RollCall>,
    @InjectRepository(Vote) private readonly votes: Repository<Vote>,
    @InjectRepository(PartyRollCallStat)
    private readonly partyStats: Repository<PartyRollCallStat>,
  ) {}

  /** 목록 필터. 행 조회와 건수 조회가 같이 쓴다. */
  private filtered(f: RollCallFilter): SelectQueryBuilder<RollCall> {
    const qb = this.rollCalls
      .createQueryBuilder('rc')
      .innerJoin(Bill, 'b', 'b.billId = rc.billId')
      .leftJoin(RollCallSummary, 's', 's.rollCallId = rc.id')
      .where('rc.age = :age', { age: f.age });
    if (f.q) qb.andWhere('b.name ILIKE :q', { q: `%${f.q}%` });
    if (f.result === '가결') qb.andWhere(`rc.result LIKE '%가결'`);
    if (f.result === '부결') qb.andWhere(`rc.result = '부결'`);
    if (f.kind) qb.andWhere('b.kind = :kind', { kind: f.kind });
    if (f.split) qb.andWhere('s.partySplit');
    if (f.boycott) {
      qb.andWhere((w) => {
        const sub = w
          .subQuery()
          .select('1')
          .from(PartyBoycott, 'pb')
          .where('pb.rollCallId = rc.id')
          .andWhere('pb.isBoycott')
          .getQuery();
        return `EXISTS ${sub}`;
      });
    }
    return qb;
  }

  async list(f: RollCallFilter) {
    const qb = this.filtered(f);
    const boycottParties = qb
      .subQuery()
      .select('pt.name')
      .from(PartyBoycott, 'pb')
      .innerJoin(Party, 'pt', 'pt.id = pb.partyId')
      .where('pb.rollCallId = rc.id')
      .andWhere('pb.isBoycott')
      .orderBy('pb.members', 'DESC')
      .getQuery();
    const [rows, total] = await Promise.all([
      qb
        .clone()
        .select('rc.id', 'id')
        .addSelect('b.name', 'billName')
        .addSelect('b.kind', 'kind')
        .addSelect('b.committee', 'committee')
        .addSelect('rc.result', 'result')
        .addSelect(rcDay(), 'date')
        .addSelect(
          `case when ${HAS_VOTES} then s.yea else coalesce(rc.yea, 0) end`,
          'yea',
        )
        .addSelect(
          `case when ${HAS_VOTES} then s.nay else coalesce(rc.nay, 0) end`,
          'nay',
        )
        .addSelect(
          `case when ${HAS_VOTES} then s.abstain else coalesce(rc.abstain, 0) end`,
          'abstain',
        )
        .addSelect(
          `case when ${HAS_VOTES} then s.absent
            else greatest(coalesce(rc.memberTotal, 0) - coalesce(rc.voteTotal, 0), 0) end`,
          'absent',
        )
        .addSelect('coalesce(s.partySplit, false)', 'partySplit')
        .addSelect(`ARRAY${boycottParties}`, 'boycottParties')
        .orderBy(rcTime(), 'DESC')
        .addOrderBy('rc.id', 'DESC')
        .limit(PAGE_SIZE)
        .offset((f.page - 1) * PAGE_SIZE)
        .getRawMany<RollCallListItem>(),
      qb.getCount(),
    ]);
    return { rows, total };
  }

  async kinds(age: number) {
    return this.rollCalls
      .createQueryBuilder('rc')
      .innerJoin(Bill, 'b', 'b.billId = rc.billId')
      .select('b.kind', 'kind')
      .addSelect('count(*)::int', 'n')
      .where('rc.age = :age', { age })
      .andWhere('b.kind IS NOT NULL')
      .groupBy('b.kind')
      .orderBy('n', 'DESC')
      .getRawMany<{ kind: string; n: number }>();
  }

  async detail(id: number) {
    const detail = await this.rollCalls
      .createQueryBuilder('rc')
      .innerJoin(Bill, 'b', 'b.billId = rc.billId')
      .select('rc.id', 'id')
      .addSelect('rc.age', 'age')
      .addSelect('b.billId', 'billId')
      .addSelect('b.billNo', 'billNo')
      .addSelect('b.name', 'billName')
      .addSelect('b.kind', 'kind')
      .addSelect('b.committee', 'committee')
      .addSelect('b.proposer', 'proposer')
      .addSelect('rc.result', 'result')
      .addSelect(rcDay(), 'date')
      .addSelect(
        `to_char(rc.votedAt at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI')`,
        'votedAt',
      )
      .addSelect('b.detailUrl', 'detailUrl')
      .addSelect('rc.memberTotal', 'memberTotal')
      .addSelect('rc.yea', 'apiYea')
      .addSelect('rc.nay', 'apiNay')
      .addSelect('rc.abstain', 'apiAbstain')
      .addSelect('b.summary', 'summary')
      .addSelect('b.proposerKind', 'proposerKind')
      .addSelect(day('b.proposedAt'), 'proposedAt')
      .addSelect(day('b.committeeReferredAt'), 'committeeReferredAt')
      .addSelect(day('b.committeePresentedAt'), 'committeePresentedAt')
      .addSelect(day('b.committeeProcessedAt'), 'committeeProcessedAt')
      .addSelect('b.committeeResult', 'committeeResult')
      .addSelect(day('b.lawReferredAt'), 'lawReferredAt')
      .addSelect(day('b.lawProcessedAt'), 'lawProcessedAt')
      .addSelect('b.lawResult', 'lawResult')
      .addSelect(day('b.plenaryResolvedAt'), 'plenaryResolvedAt')
      .addSelect('b.plenaryConfName', 'plenaryConfName')
      .addSelect('b.plenaryResult', 'plenaryResult')
      .addSelect(day('b.govTransferredAt'), 'govTransferredAt')
      .addSelect(day('b.promulgatedAt'), 'promulgatedAt')
      .addSelect('b.promulgationNo', 'promulgationNo')
      .addSelect('b.promulgatedLawName', 'promulgatedLawName')
      .where('rc.id = :id', { id })
      .getRawOne<Record<string, unknown> & { age: number }>();
    if (!detail) return null;

    const [parties, members] = await Promise.all([
      this.partyBreakdown(id),
      this.votes
        .createQueryBuilder('v')
        .innerJoin(Member, 'm', 'm.monaCd = v.monaCd')
        .leftJoin(Party, 'pt', 'pt.id = v.partyIdAtVote')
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
        .leftJoin(MemberTerm, 'mt', 'mt.monaCd = v.monaCd AND mt.age = :age', {
          age: detail.age,
        })
        .select('v.monaCd', 'monaCd')
        .addSelect('m.name', 'name')
        .addSelect('v.partyIdAtVote', 'partyId')
        .addSelect(`coalesce(pt.name, '정당 미상')`, 'partyName')
        .addSelect(`coalesce(pt.color, '${NO_PARTY_COLOR}')`, 'color')
        .addSelect('pt.logo', 'logo')
        .addSelect('mt.district', 'district')
        .addSelect('mt.reelection', 'reelection')
        .addSelect('m.photo', 'photo')
        .addSelect('v.choice', 'choice')
        .addSelect(DEVIATED, 'deviated')
        .addSelect(
          `(v.choice = 'absent' and coalesce(pb.isBoycott, false))`,
          'boycott',
        )
        .where('v.rollCallId = :id', { id })
        .orderBy('m.name')
        .addOrderBy('v.monaCd')
        .getRawMany<MemberVote>(),
    ]);
    return { detail, parties, members };
  }

  /** 표결 한 건의 정당별 집계 (소속 의원 많은 정당부터) */
  partyBreakdown(id: number) {
    return this.partyStats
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
      .addSelect('p.majority', 'majority')
      .addSelect('coalesce(pb.isBoycott, false)', 'boycott')
      .where('p.rollCallId = :id', { id })
      .orderBy('p.members', 'DESC')
      .addOrderBy('p.partyId')
      .getRawMany<PartyBreakdown>();
  }
}
