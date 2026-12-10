import 'server-only';
import { api, apiCache, apiDetail, ROUTES } from '@/lib/api';

function cached() {
    apiCache('hours');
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

export async function getCommittees(): Promise<CommitteeSummary[]> {
  'use cache';
  cached();
  return api<CommitteeSummary[]>(ROUTES.getCommittees());
}

export async function getCommittee(
    id: string,
): Promise<CommitteeDetail | null> {
  'use cache';
  cached();
  return apiDetail<CommitteeDetail>(ROUTES.getCommittee(id));
}
