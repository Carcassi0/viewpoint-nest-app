import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, type Repository } from 'typeorm';
import {
  Committee,
  CommitteeBill as CommitteeBillRow,
  CommitteeMember as CommitteeMemberRow,
  Member,
  MemberTerm,
  Party,
} from '../database/entities/index.js';
import { NO_PARTY_COLOR, leftJoinLastParty } from '../common/sql.js';
import {
  COMMITTEE_PREDECESSORS,
  PASSED_RESULTS,
  committeeLineageIds,
  roleRank,
} from './lineage.js';

/** 목록·상세에 보여 줄 의안 수 */
export const COMMITTEE_BILL_LIMIT = 20;

export type CommitteeMember = {
  monaCd: string;
  name: string;
  role: string;
  district: string | null;
  partyName: string;
  color: string;
  partyLogo: string | null;
  photo: string | null;
};

export type CommitteeSummary = {
  id: string;
  name: string;
  seatsLimit: number | null;
  members: number;
  chair: CommitteeMember | null;
  pending: number;
  processed: number;
};

export type CommitteeBill = {
  billId: string;
  name: string;
  proposer: string | null;
  proposedAt: string | null;
  referredAt: string | null;
  processedAt: string | null;
  result: string | null;
  /** 이전 위원회가 처리한 의안이면 그 이름 */
  predecessor: string | null;
};

export type CommitteeDetail = {
  id: string;
  name: string;
  age: number;
  seatsLimit: number | null;
  fetchedAt: string;
  members: CommitteeMember[];
  pendingTotal: number;
  processedTotal: number;
  passedTotal: number;
  pending: CommitteeBill[];
  processed: CommitteeBill[];
};

type MemberRow = CommitteeMember & { committeeId: string };

function stripCommittee(m: MemberRow): CommitteeMember {
  return {
    monaCd: m.monaCd,
    name: m.name,
    role: m.role,
    district: m.district,
    partyName: m.partyName,
    color: m.color,
    partyLogo: m.partyLogo,
    photo: m.photo,
  };
}

@Injectable()
export class CommitteesService {
  constructor(
    @InjectRepository(Committee)
    private readonly committees: Repository<Committee>,
    @InjectRepository(CommitteeMemberRow)
    private readonly committeeMembers: Repository<CommitteeMemberRow>,
    @InjectRepository(CommitteeBillRow)
    private readonly committeeBills: Repository<CommitteeBillRow>,
  ) {}

  /**
   * 위원 명단: 정당은 우리 소속 정당 구간의 마지막 정당, 없으면 명단의 정당 이름.
   * 위원장 → 간사 → 위원, 같은 자리 안에서는 위원이 많은 정당부터, 이름 순.
   */
  private async membersOf(ids: string[]): Promise<MemberRow[]> {
    const qb = this.committeeMembers
      .createQueryBuilder('cm')
      .innerJoin(Committee, 'c', 'c.committeeId = cm.committeeId')
      .leftJoin(Member, 'm', 'm.monaCd = cm.monaCd')
      .leftJoin(MemberTerm, 'mt', 'mt.monaCd = cm.monaCd AND mt.age = c.age');
    const rows = await leftJoinLastParty(qb, 'lp', 'cm.monaCd', 'c.age')
      .leftJoin(Party, 'pt', 'pt.id = lp.party_id')
      .select('cm.committeeId', 'committeeId')
      .addSelect('cm.monaCd', 'monaCd')
      .addSelect('coalesce(m.name, cm.name)', 'name')
      .addSelect('cm.role', 'role')
      .addSelect('mt.district', 'district')
      .addSelect(`coalesce(pt.name, cm.partyName, '무소속')`, 'partyName')
      .addSelect(`coalesce(pt.color, '${NO_PARTY_COLOR}')`, 'color')
      .addSelect('pt.logo', 'partyLogo')
      .addSelect('m.photo', 'photo')
      .where('cm.committeeId IN (:...ids)', { ids })
      .getRawMany<MemberRow>();

    const sizeKey = (r: MemberRow) => `${r.committeeId}:${r.partyName}`;
    const partySize = new Map<string, number>();
    for (const r of rows)
      partySize.set(sizeKey(r), (partySize.get(sizeKey(r)) ?? 0) + 1);
    return rows.sort(
      (a, b) =>
        roleRank(a.role) - roleRank(b.role) ||
        partySize.get(sizeKey(b))! - partySize.get(sizeKey(a))! ||
        a.partyName.localeCompare(b.partyName, 'ko') ||
        a.name.localeCompare(b.name, 'ko') ||
        a.monaCd.localeCompare(b.monaCd),
    );
  }

  async list(): Promise<CommitteeSummary[]> {
    const list = await this.committees.find({
      select: { committeeId: true, name: true, seatsLimit: true, age: true },
      order: { age: 'DESC', sort: 'ASC' },
    });
    if (!list.length) return [];
    const [members, counts] = await Promise.all([
      this.membersOf(list.map((c) => c.committeeId)),
      this.committeeBills
        .createQueryBuilder('b')
        .select('b.committeeId', 'id')
        .addSelect('b.status', 'status')
        .addSelect('count(*)::int', 'n')
        .where('b.committeeId IS NOT NULL')
        .groupBy('b.committeeId')
        .addGroupBy('b.status')
        .getRawMany<{ id: string; status: string; n: number }>(),
    ]);
    const count = (ids: string[], status: string) =>
      counts
        .filter((r) => ids.includes(r.id) && r.status === status)
        .reduce((s, r) => s + r.n, 0);
    return list.map((c) => {
      const ms = members.filter((m) => m.committeeId === c.committeeId);
      const chair = ms.find((m) => m.role === '위원장') ?? null;
      return {
        id: c.committeeId,
        name: c.name,
        seatsLimit: c.seatsLimit,
        members: ms.length,
        chair: chair && stripCommittee(chair),
        pending: count([c.committeeId], 'pending'),
        processed: count(committeeLineageIds(c.committeeId), 'processed'),
      };
    });
  }

  async detail(id: string): Promise<CommitteeDetail | null> {
    const c = await this.committees.findOneBy({ committeeId: id });
    if (!c) return null;
    const ids = committeeLineageIds(id);
    const predecessorName = new Map(
      (COMMITTEE_PREDECESSORS[id] ?? []).map((p) => [p.id, p.name]),
    );
    const bills = (status: 'pending' | 'processed') =>
      this.committeeBills.find({
        select: {
          billId: true,
          name: true,
          proposer: true,
          proposedAt: true,
          referredAt: true,
          processedAt: true,
          result: true,
          committeeId: true,
        },
        where:
          status === 'pending'
            ? { committeeId: id, status }
            : { committeeId: In(ids), status },
        order:
          status === 'pending'
            ? {
                referredAt: { direction: 'DESC', nulls: 'LAST' },
                proposedAt: { direction: 'DESC', nulls: 'LAST' },
                billNo: 'DESC',
              }
            : {
                processedAt: { direction: 'DESC', nulls: 'LAST' },
                billNo: 'DESC',
              },
        take: COMMITTEE_BILL_LIMIT,
      });

    const [members, totals, pending, processed] = await Promise.all([
      this.membersOf([id]),
      this.committeeBills
        .createQueryBuilder('b')
        .select(
          `count(*) filter (where b.status = 'pending' and b.committeeId = :id)::int`,
          'pending',
        )
        .addSelect(
          `count(*) filter (where b.status = 'processed')::int`,
          'processed',
        )
        .addSelect(
          `count(*) filter (where b.status = 'processed' and b.result in (:...passed))::int`,
          'passed',
        )
        .where('b.committeeId IN (:...ids)', {
          ids,
          id,
          passed: PASSED_RESULTS,
        })
        .getRawOne<{ pending: number; processed: number; passed: number }>(),
      bills('pending'),
      bills('processed'),
    ]);
    const bill = (
      b: CommitteeBillRow,
      status: 'pending' | 'processed',
    ): CommitteeBill => ({
      billId: b.billId,
      name: b.name,
      proposer: b.proposer,
      proposedAt: b.proposedAt,
      referredAt: b.referredAt,
      // 계류 의안은 처리 정보를 비운다
      processedAt: status === 'pending' ? null : b.processedAt,
      result: status === 'pending' ? null : b.result,
      predecessor: predecessorName.get(b.committeeId ?? '') ?? null,
    });

    return {
      id,
      name: c.name,
      age: c.age,
      seatsLimit: c.seatsLimit,
      fetchedAt: c.fetchedAt.toISOString(),
      members: members.map(stripCommittee),
      pendingTotal: totals!.pending,
      processedTotal: totals!.processed,
      passedTotal: totals!.passed,
      pending: pending.map((b) => bill(b, 'pending')),
      processed: processed.map((b) => bill(b, 'processed')),
    };
  }
}
