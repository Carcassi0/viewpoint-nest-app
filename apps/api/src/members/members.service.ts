import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import {
  Bill,
  Member,
  MemberStat,
  MemberTerm,
  Party,
  PartyBoycott,
  PartyMembership,
  PartyRollCallStat,
  RollCall,
  Vote,
} from '../database/entities/index.js';
import type { MemberLink } from '../database/entities/member.entity.js';
import {
  DEVIATED,
  NO_PARTY_COLOR,
  PAGE_SIZE,
  day,
  leftJoinLastParty,
  rcDay,
  rcTime,
} from '../common/sql.js';
import type { Choice } from '../roll-calls/roll-calls.dto.js';
import type { MemberFilter, MemberVotesQuery } from './members.dto.js';

export type MemberListItem = {
  monaCd: string;
  name: string;
  nameHanja: string | null;
  district: string | null;
  electType: string | null;
  reelection: string | null;
  partyId: number | null;
  partyName: string;
  color: string;
  partyLogo: string | null;
  photo: string | null;
  total: number;
  participation: number | null;
  deviationRate: number | null;
  deviations: number;
};

export type MemberProfile = {
  monaCd: string;
  name: string;
  nameHanja: string | null;
  nameEn: string | null;
  birthDate: string | null;
  photo: string | null;
  links: MemberLink[];
  terms: {
    age: number;
    district: string | null;
    electType: string | null;
    reelection: string | null;
    termStart: string | null;
    termEnd: string | null;
    total: number;
    participation: number | null;
    deviationRate: number | null;
    deviations: number;
    yea: number;
    nay: number;
    abstain: number;
    absent: number;
    /** 불참 중 소속 정당 집단 불참에 해당하는 건수 */
    boycottAbsent: number;
  }[];
  memberships: {
    age: number;
    partyId: number;
    partyName: string;
    color: string;
    logo: string | null;
    start: string;
    end: string | null;
  }[];
};

export type MemberVoteRecord = {
  rollCallId: number;
  date: string;
  billName: string;
  result: string | null;
  choice: Choice;
  partyName: string;
  partyMajority: Choice | null;
  deviated: boolean;
  boycott: boolean;
};

/** 참여율(찬성·반대·기권 / 전체 표결)과 이탈률. 별칭 s(MemberStat)가 있어야 한다. */
const PARTICIPATION =
  'case when s.total > 0 then (s.yea + s.nay + s.abstain)::float / s.total end';
const DEVIATION_RATE =
  'case when s.deviationBase > 0 then s.deviations::float / s.deviationBase end';

/**
 * 당적 구간 종료일을 화면 표기로: 진행 중(종료일 없음·오늘 뒤)이면 null, 아니면 마지막 날(종료일 전날).
 * 별칭 pm(PartyMembership)이 있어야 한다.
 */
export const MEMBERSHIP_END = `case when pm.endDate is null or pm.endDate > current_date then null
  else to_char((pm.endDate) - 1, 'YYYY-MM-DD') end`;

@Injectable()
export class MembersService {
  constructor(
    @InjectRepository(Member) private readonly members: Repository<Member>,
    @InjectRepository(MemberTerm)
    private readonly terms: Repository<MemberTerm>,
    @InjectRepository(PartyMembership)
    private readonly memberships: Repository<PartyMembership>,
    @InjectRepository(Vote) private readonly votes: Repository<Vote>,
  ) {}

  /** 대수별 의원 목록. 정당은 그 대수 임기 마지막 구간의 정당 */
  async list(f: MemberFilter) {
    const qb = this.terms
      .createQueryBuilder('mt')
      .innerJoin(Member, 'm', 'm.monaCd = mt.monaCd');
    leftJoinLastParty(qb, 'lp', 'mt.monaCd', 'mt.age')
      .leftJoin(Party, 'pt', 'pt.id = lp.party_id')
      .leftJoin(MemberStat, 's', 's.monaCd = mt.monaCd AND s.age = mt.age')
      .where('mt.age = :age', { age: f.age });
    if (f.q) {
      qb.andWhere('(m.name LIKE :q OR mt.district LIKE :q)', { q: `%${f.q}%` });
    }
    if (f.party) qb.andWhere('lp.party_id = :party', { party: f.party });

    const rows = qb
      .clone()
      .select('mt.monaCd', 'monaCd')
      .addSelect('m.name', 'name')
      .addSelect('m.nameHanja', 'nameHanja')
      .addSelect('mt.district', 'district')
      .addSelect('mt.electType', 'electType')
      .addSelect('mt.reelection', 'reelection')
      .addSelect('lp.party_id', 'partyId')
      .addSelect(`coalesce(pt.name, '무소속')`, 'partyName')
      .addSelect(`coalesce(pt.color, '${NO_PARTY_COLOR}')`, 'color')
      .addSelect('pt.logo', 'partyLogo')
      .addSelect('m.photo', 'photo')
      .addSelect('coalesce(s.total, 0)', 'total')
      .addSelect(PARTICIPATION, 'participation')
      .addSelect(DEVIATION_RATE, 'deviationRate')
      .addSelect('coalesce(s.deviations, 0)', 'deviations');
    if (f.sort === 'participation')
      rows.orderBy('participation', 'ASC', 'NULLS LAST');
    else if (f.sort === 'deviation')
      rows.orderBy('"deviationRate"', 'DESC', 'NULLS LAST');
    rows.addOrderBy('m.name').addOrderBy('mt.monaCd');

    const [items, total] = await Promise.all([
      rows
        .limit(PAGE_SIZE)
        .offset((f.page - 1) * PAGE_SIZE)
        .getRawMany<MemberListItem>(),
      qb.getCount(),
    ]);
    return { rows: items, total };
  }

  async profile(monaCd: string): Promise<MemberProfile | null> {
    const m = await this.members.findOne({
      select: {
        monaCd: true,
        name: true,
        nameHanja: true,
        nameEn: true,
        birthDate: true,
        photo: true,
        links: true,
      },
      where: { monaCd },
    });
    if (!m) return null;

    const boycottAbsent = this.votes
      .createQueryBuilder()
      .subQuery()
      .select('count(*)::int')
      .from(Vote, 'v')
      .innerJoin(
        PartyBoycott,
        'pb',
        'pb.rollCallId = v.rollCallId AND pb.partyId = v.partyIdAtVote AND pb.isBoycott',
      )
      .where('v.monaCd = mt.monaCd')
      .andWhere('pb.age = mt.age')
      .andWhere(`v.choice = 'absent'`)
      .getQuery();

    const [terms, memberships] = await Promise.all([
      this.terms
        .createQueryBuilder('mt')
        .leftJoin(MemberStat, 's', 's.monaCd = mt.monaCd AND s.age = mt.age')
        .select('mt.age', 'age')
        .addSelect('mt.district', 'district')
        .addSelect('mt.electType', 'electType')
        .addSelect('mt.reelection', 'reelection')
        .addSelect(day('mt.termStart'), 'termStart')
        .addSelect(day('mt.termEnd'), 'termEnd')
        .addSelect('coalesce(s.total, 0)', 'total')
        .addSelect(PARTICIPATION, 'participation')
        .addSelect(DEVIATION_RATE, 'deviationRate')
        .addSelect('coalesce(s.deviations, 0)', 'deviations')
        .addSelect('coalesce(s.yea, 0)', 'yea')
        .addSelect('coalesce(s.nay, 0)', 'nay')
        .addSelect('coalesce(s.abstain, 0)', 'abstain')
        .addSelect('coalesce(s.absent, 0)', 'absent')
        .addSelect(boycottAbsent, 'boycottAbsent')
        .where('mt.monaCd = :monaCd', { monaCd })
        .orderBy('mt.age', 'DESC')
        .getRawMany<MemberProfile['terms'][number]>(),
      this.memberships
        .createQueryBuilder('pm')
        .innerJoin(Party, 'pt', 'pt.id = pm.partyId')
        .select('pm.age', 'age')
        .addSelect('pm.partyId', 'partyId')
        .addSelect('pt.name', 'partyName')
        .addSelect('pt.color', 'color')
        .addSelect('pt.logo', 'logo')
        .addSelect(day('pm.startDate'), 'start')
        .addSelect(MEMBERSHIP_END, 'end')
        .where('pm.monaCd = :monaCd', { monaCd })
        .orderBy('pm.startDate')
        .getRawMany<MemberProfile['memberships'][number]>(),
    ]);
    return {
      monaCd: m.monaCd,
      name: m.name,
      nameHanja: m.nameHanja,
      nameEn: m.nameEn,
      birthDate: m.birthDate,
      photo: m.photo,
      links: m.links ?? [],
      terms,
      memberships,
    };
  }

  async votesOf(monaCd: string, q: MemberVotesQuery) {
    const qb = this.votes
      .createQueryBuilder('v')
      .innerJoin(RollCall, 'rc', 'rc.id = v.rollCallId')
      .leftJoin(Party, 'pt', 'pt.id = v.partyIdAtVote')
      .leftJoin(
        PartyRollCallStat,
        'p',
        'p.rollCallId = v.rollCallId AND p.partyId = v.partyIdAtVote',
      )
      .where('v.monaCd = :monaCd', { monaCd })
      .andWhere('rc.age = :age', { age: q.age });
    if (q.deviations) qb.andWhere(DEVIATED);

    const [rows, total] = await Promise.all([
      qb
        .clone()
        .innerJoin(Bill, 'b', 'b.billId = rc.billId')
        .leftJoin(
          PartyBoycott,
          'pb',
          'pb.rollCallId = v.rollCallId AND pb.partyId = v.partyIdAtVote',
        )
        .select('rc.id', 'rollCallId')
        .addSelect(rcDay(), 'date')
        .addSelect('b.name', 'billName')
        .addSelect('rc.result', 'result')
        .addSelect('v.choice', 'choice')
        .addSelect(`coalesce(pt.name, '정당 미상')`, 'partyName')
        .addSelect('p.majority', 'partyMajority')
        .addSelect(`coalesce(${DEVIATED}, false)`, 'deviated')
        .addSelect(
          `(v.choice = 'absent' and coalesce(pb.isBoycott, false))`,
          'boycott',
        )
        .orderBy(rcTime(), 'DESC')
        .addOrderBy('rc.id', 'DESC')
        .limit(PAGE_SIZE)
        .offset((q.page - 1) * PAGE_SIZE)
        .getRawMany<MemberVoteRecord>(),
      qb.getCount(),
    ]);
    return { rows, total };
  }

  /** 사진 원본 주소 (열린국회정보) */
  async photoUrl(monaCd: string): Promise<string | null> {
    const m = await this.members.findOne({
      select: { photoUrl: true },
      where: { monaCd },
    });
    return m?.photoUrl ?? null;
  }
}
