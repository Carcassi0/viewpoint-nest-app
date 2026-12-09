import 'server-only';
import { cacheLife } from 'next/cache';
import { sql } from '@/lib/db';
import {
    committeeLineageIds,
    COMMITTEE_PREDECESSORS,
    PASSED_RESULTS,
    roleRank,
} from './lineage';

function cached() {
    cacheLife('hours');
}

function plain<T>(rows: readonly T[]): T[] {
    return rows.map((r) => ({ ...r }));
}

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

/** 위원 명단: 정당은 우리 소속 정당 구간의 마지막 정당, 없으면 명단의 정당 이름 */
async function membersOf(ids: string[]) {
    const rows = await sql<(CommitteeMember & { committeeId: string })[]>`
    select cm.committee_id "committeeId", cm.mona_cd "monaCd", coalesce(m.name, cm.name) name, cm.role, mt.district,
      coalesce(pt.name, cm.party_name, '무소속') "partyName", coalesce(pt.color, '#9AA0A6') color, pt.logo "partyLogo", m.photo
    from committee_members cm
    join committees c using (committee_id)
    left join members m on m.mona_cd = cm.mona_cd
    left join member_terms mt on mt.mona_cd = cm.mona_cd and mt.age = c.age
    left join lateral (
      select party_id from party_memberships pm where pm.mona_cd = cm.mona_cd and pm.age = c.age
      order by start_date desc limit 1) lp on true
    left join parties pt on pt.id = lp.party_id
    where cm.committee_id in ${sql(ids)}`;
    // 위원장 → 간사 → 위원, 같은 자리 안에서는 위원이 많은 정당부터, 이름 순
    const partySize = new Map<string, number>();
    for (const r of rows)
        partySize.set(
            `${r.committeeId}:${r.partyName}`,
            (partySize.get(`${r.committeeId}:${r.partyName}`) ?? 0) + 1,
        );
    return plain(rows).sort(
        (a, b) =>
            roleRank(a.role) - roleRank(b.role) ||
            partySize.get(`${b.committeeId}:${b.partyName}`)! -
                partySize.get(`${a.committeeId}:${a.partyName}`)! ||
            a.partyName.localeCompare(b.partyName, 'ko') ||
            a.name.localeCompare(b.name, 'ko'),
    );
}

export async function getCommittees(): Promise<CommitteeSummary[]> {
    'use cache';
    cached();
    const list = await sql<
        { id: string; name: string; seatsLimit: number | null; age: number }[]
    >`
    select committee_id id, name, seats_limit "seatsLimit", age from committees order by age desc, sort`;
    if (!list.length) return [];
    const members = await membersOf(list.map((c) => c.id));
    const counts = await sql<{ id: string; status: string; n: number }[]>`
    select committee_id id, status, count(*)::int n from committee_bills
    where committee_id is not null group by 1, 2`;
    const count = (ids: string[], status: string) =>
        counts
            .filter((r) => ids.includes(r.id) && r.status === status)
            .reduce((s, r) => s + r.n, 0);
    return list.map((c) => {
        const ms = members.filter((m) => m.committeeId === c.id);
        const chair = ms.find((m) => m.role === '위원장') ?? null;
        return {
            id: c.id,
            name: c.name,
            seatsLimit: c.seatsLimit,
            members: ms.length,
            chair: chair && stripCommittee(chair),
            pending: count([c.id], 'pending'),
            processed: count(committeeLineageIds(c.id), 'processed'),
        };
    });
}

function stripCommittee(
    m: CommitteeMember & { committeeId: string },
): CommitteeMember {
    const { committeeId, ...rest } = m;
    void committeeId;
    return rest;
}

export async function getCommittee(
    id: string,
): Promise<CommitteeDetail | null> {
    'use cache';
    cached();
    const [c] = await sql<
        {
            name: string;
            age: number;
            seatsLimit: number | null;
            fetchedAt: Date;
        }[]
    >`
    select name, age, seats_limit "seatsLimit", fetched_at "fetchedAt" from committees where committee_id = ${id}`;
    if (!c) return null;
    const ids = committeeLineageIds(id);
    const predecessorName = new Map(
        (COMMITTEE_PREDECESSORS[id] ?? []).map((p) => [p.id, p.name]),
    );

    const [members, [totals], pending, processed] = await Promise.all([
        membersOf([id]),
        sql<{ pending: number; processed: number; passed: number }[]>`
      select count(*) filter (where status = 'pending' and committee_id = ${id})::int pending,
        count(*) filter (where status = 'processed')::int processed,
        count(*) filter (where status = 'processed' and result in ${sql(PASSED_RESULTS)})::int passed
      from committee_bills where committee_id in ${sql(ids)}`,
        sql<(CommitteeBill & { committeeId: string })[]>`
      select b.bill_id "billId", b.name, b.proposer, b.proposed_at::text "proposedAt", b.referred_at::text "referredAt",
        null "processedAt", null result, b.committee_id "committeeId"
      from committee_bills b where b.committee_id = ${id} and b.status = 'pending'
      order by b.referred_at desc nulls last, b.proposed_at desc nulls last, b.bill_no desc
      limit ${COMMITTEE_BILL_LIMIT}`,
        sql<(CommitteeBill & { committeeId: string })[]>`
      select b.bill_id "billId", b.name, b.proposer, b.proposed_at::text "proposedAt", b.referred_at::text "referredAt",
        b.processed_at::text "processedAt", b.result, b.committee_id "committeeId"
      from committee_bills b where b.committee_id in ${sql(ids)} and b.status = 'processed'
      order by b.processed_at desc nulls last, b.bill_no desc
      limit ${COMMITTEE_BILL_LIMIT}`,
    ]);
    const bill = ({
        committeeId,
        ...b
    }: CommitteeBill & { committeeId: string }): CommitteeBill => ({
        ...b,
        predecessor: predecessorName.get(committeeId) ?? null,
    });

    return {
        id,
        name: c.name,
        age: c.age,
        seatsLimit: c.seatsLimit,
        fetchedAt: new Date(c.fetchedAt).toISOString(),
        members: members.map(stripCommittee),
        pendingTotal: totals.pending,
        processedTotal: totals.processed,
        passedTotal: totals.passed,
        pending: pending.map(bill),
        processed: processed.map(bill),
    };
}
