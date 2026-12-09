import "server-only";
import { cacheLife } from "next/cache";
import { sql } from "@/lib/db";
import type { MemberLink } from "@/lib/member/links";
import { BOYCOTT } from "@/lib/methodology";
import { sigunguLabel } from "@/lib/district";
import { cutAtEdge2, splitsDim2 } from "@/lib/map/cutline";

/** 데이터는 하루 한 번 수집되므로 조회 결과를 1시간 캐시한다. */
function cached() {
  cacheLife("hours");
}

/** postgres 결과(Array 하위 클래스)를 캐시 직렬화가 가능한 일반 배열로 바꾼다. */
function plain<T>(rows: readonly T[]): T[] {
  return rows.map((r) => ({ ...r }));
}

export const AGES = [22, 21, 20] as const;
export const DEFAULT_AGE = 22;
export const PAGE_SIZE = 30;

export type Choice = "yea" | "nay" | "abstain" | "absent";

// ---------- 표결 ----------

export type RollCallFilter = {
  age: number;
  q?: string;
  result?: string; // 가결 | 부결
  kind?: string;
  split?: boolean;
  /** 정당 집단 불참이 있는 표결만 */
  boycott?: boolean;
  page: number;
};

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

export async function getRollCalls(f: RollCallFilter) {
  "use cache";
  cached();
  const where = sql`
    rc.age = ${f.age}
    ${f.q ? sql`and b.name ilike ${"%" + f.q + "%"}` : sql``}
    ${f.result === "가결" ? sql`and rc.result like '%가결'` : f.result === "부결" ? sql`and rc.result = '부결'` : sql``}
    ${f.kind ? sql`and b.kind = ${f.kind}` : sql``}
    ${f.split ? sql`and s.party_split` : sql``}
    ${f.boycott ? sql`and exists (select 1 from mv_party_boycott pb where pb.roll_call_id = rc.id and pb.is_boycott)` : sql``}`;
  const rows = await sql<RollCallListItem[]>`
    select rc.id, b.name "billName", b.kind, b.committee, rc.result,
      to_char(coalesce((rc.voted_at at time zone 'Asia/Seoul')::date, rc.proc_date), 'YYYY-MM-DD') date,
      -- 의원별 표를 아직 못 받은 표결은 API 요약 수치를 쓴다
      case when s.yea + s.nay + s.abstain + s.absent > 0 then s.yea else coalesce(rc.yea, 0) end yea,
      case when s.yea + s.nay + s.abstain + s.absent > 0 then s.nay else coalesce(rc.nay, 0) end nay,
      case when s.yea + s.nay + s.abstain + s.absent > 0 then s.abstain else coalesce(rc.abstain, 0) end abstain,
      case when s.yea + s.nay + s.abstain + s.absent > 0 then s.absent
        else greatest(coalesce(rc.member_total, 0) - coalesce(rc.vote_total, 0), 0) end absent,
      coalesce(s.party_split, false) "partySplit",
      array(select pt.name from mv_party_boycott pb join parties pt on pt.id = pb.party_id
        where pb.roll_call_id = rc.id and pb.is_boycott order by pb.members desc) "boycottParties"
    from roll_calls rc join bills b using (bill_id)
    left join mv_roll_call_summary s on s.roll_call_id = rc.id
    where ${where}
    order by coalesce(rc.voted_at, rc.proc_date::timestamptz) desc, rc.id desc
    limit ${PAGE_SIZE} offset ${(f.page - 1) * PAGE_SIZE}`;
  const [{ total }] = await sql<{ total: number }[]>`
    select count(*)::int total from roll_calls rc join bills b using (bill_id)
    left join mv_roll_call_summary s on s.roll_call_id = rc.id where ${where}`;
  return { rows: plain(rows), total };
}

export async function getBillKinds(age: number) {
  "use cache";
  cached();
  const rows = await sql<{ kind: string; n: number }[]>`
    select b.kind, count(*)::int n from roll_calls rc join bills b using (bill_id)
    where rc.age = ${age} and b.kind is not null group by b.kind order by n desc`;
  return plain(rows);
}

export type RollCallDetail = {
  id: number;
  age: number;
  billId: string;
  billNo: string | null;
  billName: string;
  kind: string | null;
  committee: string | null;
  proposer: string | null;
  result: string | null;
  date: string;
  votedAt: string | null;
  detailUrl: string | null;
  memberTotal: number | null;
  apiYea: number | null;
  apiNay: number | null;
  apiAbstain: number | null;
  summary: string | null;
  proposerKind: string | null;
  proposedAt: string | null;
  committeeReferredAt: string | null;
  committeePresentedAt: string | null;
  committeeProcessedAt: string | null;
  committeeResult: string | null;
  lawReferredAt: string | null;
  lawProcessedAt: string | null;
  lawResult: string | null;
  plenaryResolvedAt: string | null;
  plenaryConfName: string | null;
  plenaryResult: string | null;
  govTransferredAt: string | null;
  promulgatedAt: string | null;
  promulgationNo: string | null;
  promulgatedLawName: string | null;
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
  /** 이 표결에서 정당 집단 불참으로 판정됨 (mv_party_boycott) */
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
  /** 초선·재선 등 (그 대수 기준) */
  reelection: string | null;
  /** 줄인 사진 경로(public 기준) */
  photo: string | null;
  choice: Choice;
  deviated: boolean;
  /** 불참이고, 소속 정당이 이 표결에서 집단 불참 */
  boycott: boolean;
};

export async function getRollCall(id: number) {
  "use cache";
  cached();
  const [detail] = await sql<RollCallDetail[]>`
    select rc.id, rc.age, b.bill_id "billId", b.bill_no "billNo", b.name "billName", b.kind, b.committee,
      b.proposer, rc.result,
      to_char(coalesce((rc.voted_at at time zone 'Asia/Seoul')::date, rc.proc_date), 'YYYY-MM-DD') date,
      to_char(rc.voted_at at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI') "votedAt",
      b.detail_url "detailUrl", rc.member_total "memberTotal",
      rc.yea "apiYea", rc.nay "apiNay", rc.abstain "apiAbstain",
      b.summary, b.proposer_kind "proposerKind",
      to_char(b.proposed_at, 'YYYY-MM-DD') "proposedAt",
      to_char(b.committee_referred_at, 'YYYY-MM-DD') "committeeReferredAt",
      to_char(b.committee_presented_at, 'YYYY-MM-DD') "committeePresentedAt",
      to_char(b.committee_processed_at, 'YYYY-MM-DD') "committeeProcessedAt",
      b.committee_result "committeeResult",
      to_char(b.law_referred_at, 'YYYY-MM-DD') "lawReferredAt",
      to_char(b.law_processed_at, 'YYYY-MM-DD') "lawProcessedAt",
      b.law_result "lawResult",
      to_char(b.plenary_resolved_at, 'YYYY-MM-DD') "plenaryResolvedAt",
      b.plenary_conf_name "plenaryConfName", b.plenary_result "plenaryResult",
      to_char(b.gov_transferred_at, 'YYYY-MM-DD') "govTransferredAt",
      to_char(b.promulgated_at, 'YYYY-MM-DD') "promulgatedAt",
      b.promulgation_no "promulgationNo", b.promulgated_law_name "promulgatedLawName"
    from roll_calls rc join bills b using (bill_id) where rc.id = ${id}`;
  if (!detail) return null;

  const parties = await sql<PartyBreakdown[]>`
    select p.party_id "partyId", coalesce(pt.name, '정당 미상') "partyName", coalesce(pt.color, '#9AA0A6') color, pt.logo,
      p.yea, p.nay, p.abstain, p.absent, p.majority, coalesce(pb.is_boycott, false) boycott
    from mv_party_roll_call p left join parties pt on pt.id = p.party_id
    left join mv_party_boycott pb on pb.roll_call_id = p.roll_call_id and pb.party_id = p.party_id
    where p.roll_call_id = ${id}
    order by p.members desc`;

  const members = await sql<MemberVote[]>`
    select v.mona_cd "monaCd", m.name, v.party_id_at_vote "partyId",
      coalesce(pt.name, '정당 미상') "partyName", coalesce(pt.color, '#9AA0A6') color, pt.logo,
      mt.district, mt.reelection, m.photo, v.choice,
      (v.choice in ('yea','nay') and p.majority is not null and pt.key <> '무소속' and v.choice::text <> p.majority) deviated,
      (v.choice = 'absent' and coalesce(pb.is_boycott, false)) boycott
    from votes v join members m using (mona_cd)
    left join parties pt on pt.id = v.party_id_at_vote
    left join mv_party_roll_call p on p.roll_call_id = v.roll_call_id and p.party_id = v.party_id_at_vote
    left join mv_party_boycott pb on pb.roll_call_id = v.roll_call_id and pb.party_id = v.party_id_at_vote
    left join member_terms mt on mt.mona_cd = v.mona_cd and mt.age = ${detail.age}
    where v.roll_call_id = ${id}
    order by m.name`;
  return { detail: { ...detail }, parties: plain(parties), members: plain(members) };
}

// ---------- 의원 ----------

export type MemberFilter = { age: number; q?: string; party?: number; sort?: string; page: number };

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

/** 대수별 의원 목록. 정당은 그 대수 임기 마지막 구간의 정당 */
export async function getMembers(f: MemberFilter) {
  "use cache";
  cached();
  const order =
    f.sort === "participation"
      ? sql`participation asc nulls last, name`
      : f.sort === "deviation"
        ? sql`"deviationRate" desc nulls last, name`
        : sql`name`;
  const base = sql`
    select mt.mona_cd "monaCd", m.name, m.name_hanja "nameHanja", mt.district, mt.elect_type "electType",
      mt.reelection, lp.party_id "partyId", coalesce(pt.name, '무소속') "partyName", coalesce(pt.color, '#9AA0A6') color,
      pt.logo "partyLogo", m.photo,
      coalesce(s.total, 0) total,
      case when s.total > 0 then (s.yea + s.nay + s.abstain)::float / s.total end participation,
      case when s.deviation_base > 0 then s.deviations::float / s.deviation_base end "deviationRate",
      coalesce(s.deviations, 0) deviations
    from member_terms mt join members m using (mona_cd)
    left join lateral (
      select party_id from party_memberships pm where pm.mona_cd = mt.mona_cd and pm.age = mt.age
      order by start_date desc limit 1) lp on true
    left join parties pt on pt.id = lp.party_id
    left join mv_member_stats s on s.mona_cd = mt.mona_cd and s.age = mt.age
    where mt.age = ${f.age}
      ${f.q ? sql`and (m.name like ${"%" + f.q + "%"} or mt.district like ${"%" + f.q + "%"})` : sql``}`;
  const filtered = sql`select * from (${base}) x ${f.party ? sql`where "partyId" = ${f.party}` : sql``}`;
  const rows = await sql<MemberListItem[]>`
    ${filtered} order by ${order} limit ${PAGE_SIZE} offset ${(f.page - 1) * PAGE_SIZE}`;
  const [{ total }] = await sql<{ total: number }[]>`select count(*)::int total from (${filtered}) y`;
  return { rows: plain(rows), total };
}

export type PartyOption = { id: number; name: string; color: string; logo: string | null; members: number };

/** 대수별 정당 선택지: 그 대수에 소속 구간이 있는 정당 */
export async function getPartyOptions(age: number) {
  "use cache";
  cached();
  return plain(
    await sql<PartyOption[]>`
    select pt.id, pt.name, pt.color, pt.logo, count(distinct pm.mona_cd)::int members
    from party_memberships pm join parties pt on pt.id = pm.party_id
    where pm.age = ${age}
    group by pt.id order by members desc, pt.name`,
  );
}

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
  memberships: { age: number; partyId: number; partyName: string; color: string; logo: string | null; start: string; end: string | null }[];
};

export async function getMember(monaCd: string): Promise<MemberProfile | null> {
  "use cache";
  cached();
  const [m] = await sql<
    {
      monaCd: string;
      name: string;
      nameHanja: string | null;
      nameEn: string | null;
      birthDate: string | null;
      photo: string | null;
      links: MemberLink[];
    }[]
  >`
    select mona_cd "monaCd", name, name_hanja "nameHanja", name_en "nameEn", to_char(birth_date, 'YYYY-MM-DD') "birthDate",
      photo, coalesce(links, '[]'::jsonb) links
    from members where mona_cd = ${monaCd}`;
  if (!m) return null;
  const terms = await sql<MemberProfile["terms"]>`
    select mt.age, mt.district, mt.elect_type "electType", mt.reelection,
      to_char(mt.term_start, 'YYYY-MM-DD') "termStart", to_char(mt.term_end, 'YYYY-MM-DD') "termEnd",
      coalesce(s.total, 0) total,
      case when s.total > 0 then (s.yea + s.nay + s.abstain)::float / s.total end participation,
      case when s.deviation_base > 0 then s.deviations::float / s.deviation_base end "deviationRate",
      coalesce(s.deviations, 0) deviations, coalesce(s.yea, 0) yea, coalesce(s.nay, 0) nay,
      coalesce(s.abstain, 0) abstain, coalesce(s.absent, 0) absent,
      (select count(*)::int from votes v
        join mv_party_boycott pb on pb.roll_call_id = v.roll_call_id and pb.party_id = v.party_id_at_vote and pb.is_boycott
        where v.mona_cd = mt.mona_cd and pb.age = mt.age and v.choice = 'absent') "boycottAbsent"
    from member_terms mt left join mv_member_stats s on s.mona_cd = mt.mona_cd and s.age = mt.age
    where mt.mona_cd = ${monaCd} order by mt.age desc`;
  const memberships = await sql<MemberProfile["memberships"]>`
    select pm.age, pm.party_id "partyId", pt.name "partyName", pt.color, pt.logo,
      to_char(pm.start_date, 'YYYY-MM-DD') start,
      case when pm.end_date is null or pm.end_date > current_date then null
        else to_char(pm.end_date - 1, 'YYYY-MM-DD') end "end"
    from party_memberships pm join parties pt on pt.id = pm.party_id
    where pm.mona_cd = ${monaCd} order by pm.start_date`;
  return { ...m, terms: plain(terms), memberships: plain(memberships) };
}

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

export async function getMemberVotes(monaCd: string, age: number, opts: { onlyDeviations: boolean; page: number }) {
  "use cache";
  cached();
  const where = sql`
    v.mona_cd = ${monaCd} and rc.age = ${age}
    ${opts.onlyDeviations ? sql`and v.choice in ('yea','nay') and p.majority is not null and pt.key <> '무소속' and v.choice::text <> p.majority` : sql``}`;
  const rows = await sql<MemberVoteRecord[]>`
    select rc.id "rollCallId",
      to_char(coalesce((rc.voted_at at time zone 'Asia/Seoul')::date, rc.proc_date), 'YYYY-MM-DD') date,
      b.name "billName", rc.result, v.choice, coalesce(pt.name, '정당 미상') "partyName", p.majority "partyMajority",
      coalesce(v.choice in ('yea','nay') and p.majority is not null and pt.key <> '무소속' and v.choice::text <> p.majority, false) deviated,
      (v.choice = 'absent' and coalesce(pb.is_boycott, false)) boycott
    from votes v join roll_calls rc on rc.id = v.roll_call_id join bills b using (bill_id)
    left join parties pt on pt.id = v.party_id_at_vote
    left join mv_party_roll_call p on p.roll_call_id = v.roll_call_id and p.party_id = v.party_id_at_vote
    left join mv_party_boycott pb on pb.roll_call_id = v.roll_call_id and pb.party_id = v.party_id_at_vote
    where ${where}
    order by coalesce(rc.voted_at, rc.proc_date::timestamptz) desc
    limit ${PAGE_SIZE} offset ${(opts.page - 1) * PAGE_SIZE}`;
  const [{ total }] = await sql<{ total: number }[]>`
    select count(*)::int total
    from votes v join roll_calls rc on rc.id = v.roll_call_id
    left join parties pt on pt.id = v.party_id_at_vote
    left join mv_party_roll_call p on p.roll_call_id = v.roll_call_id and p.party_id = v.party_id_at_vote
    where ${where}`;
  return { rows: plain(rows), total };
}

// ---------- 정당 ----------

export type PartySummary = {
  id: number;
  name: string;
  color: string;
  logo: string | null;
  members: number;
  rollCalls: number;
  cohesion: number | null;
};

/** 정당 결집도(Rice index): 표결별 |찬성-반대|/(찬성+반대)의 평균. 찬반 투표자 2명 이상인 표결만(1명이면 항상 1이라 뜻이 없다) */
export async function getParties(age: number) {
  "use cache";
  cached();
  return plain(
    await sql<PartySummary[]>`
    select pt.id, pt.name, pt.color, pt.logo,
      (select count(distinct pm.mona_cd)::int from party_memberships pm where pm.party_id = pt.id and pm.age = ${age}) members,
      count(p.*)::int "rollCalls",
      avg(abs(p.yea - p.nay)::float / nullif(p.yea + p.nay, 0)) filter (where p.yea + p.nay >= 2) cohesion
    from parties pt join mv_party_roll_call p on p.party_id = pt.id and p.age = ${age}
    where pt.key <> '무소속'
    group by pt.id
    order by members desc, pt.name`,
  );
}

export type PartyDetail = {
  party: { id: number; name: string; key: string; color: string; logo: string | null };
  ages: { age: number; members: number; rollCalls: number; cohesion: number | null }[];
  agreement: { partyId: number; name: string; color: string; logo: string | null; shared: number; agreeRate: number }[];
  deviators: { monaCd: string; name: string; deviations: number; base: number; rate: number }[];
  members: { monaCd: string; name: string; district: string | null; start: string; end: string | null }[];
  /** 월별 결집도 (그 달 표결이 5건 이상인 달만) */
  trend: { month: string; cohesion: number; rollCalls: number }[];
};

export async function getParty(id: number, age: number): Promise<PartyDetail | null> {
  "use cache";
  cached();
  const [party] = await sql<PartyDetail["party"][]>`select id, name, key, color, logo from parties where id = ${id}`;
  if (!party) return null;
  const ages = await sql<PartyDetail["ages"]>`
    select p.age,
      (select count(distinct pm.mona_cd)::int from party_memberships pm where pm.party_id = ${id} and pm.age = p.age) members,
      count(*)::int "rollCalls",
      avg(abs(p.yea - p.nay)::float / nullif(p.yea + p.nay, 0)) filter (where p.yea + p.nay >= 2) cohesion
    from mv_party_roll_call p where p.party_id = ${id} group by p.age order by p.age desc`;
  // 정당 간 일치율: 두 정당 모두 다수 의견(찬반 투표 5명 이상)이 있는 표결 중 같은 쪽인 비율
  const agreement = await sql<PartyDetail["agreement"]>`
    select o.party_id "partyId", pt.name, pt.color, pt.logo, count(*)::int shared,
      avg((a.majority = o.majority)::int)::float "agreeRate"
    from mv_party_roll_call a
    join mv_party_roll_call o on o.roll_call_id = a.roll_call_id and o.party_id <> a.party_id
    join parties pt on pt.id = o.party_id
    where a.party_id = ${id} and a.age = ${age}
      and a.majority is not null and o.majority is not null
      and a.yea + a.nay >= 5 and o.yea + o.nay >= 5 and pt.key <> '무소속'
    group by o.party_id, pt.name, pt.color, pt.logo
    having count(*) >= 20
    order by shared desc`;
  const deviators = await sql<PartyDetail["deviators"]>`
    select v.mona_cd "monaCd", m.name,
      count(*) filter (where v.choice::text <> p.majority)::int deviations,
      count(*)::int base,
      (count(*) filter (where v.choice::text <> p.majority))::float / count(*) rate
    from votes v join mv_party_roll_call p on p.roll_call_id = v.roll_call_id and p.party_id = v.party_id_at_vote
    join members m using (mona_cd)
    where v.party_id_at_vote = ${id} and p.age = ${age} and v.choice in ('yea','nay') and p.majority is not null
    group by v.mona_cd, m.name
    having count(*) filter (where v.choice::text <> p.majority) > 0
    order by rate desc, deviations desc limit 15`;
  const members = await sql<PartyDetail["members"]>`
    select pm.mona_cd "monaCd", m.name, mt.district,
      to_char(pm.start_date, 'YYYY-MM-DD') start,
      case when pm.end_date is null or pm.end_date > current_date then null
        else to_char(pm.end_date - 1, 'YYYY-MM-DD') end "end"
    from party_memberships pm join members m using (mona_cd)
    left join member_terms mt on mt.mona_cd = pm.mona_cd and mt.age = pm.age
    where pm.party_id = ${id} and pm.age = ${age}
    order by m.name, pm.start_date`;
  const trend = await sql<PartyDetail["trend"]>`
    select to_char(date_trunc('month', coalesce((rc.voted_at at time zone 'Asia/Seoul')::date, rc.proc_date)), 'YYYY-MM') "month",
      avg(abs(p.yea - p.nay)::float / nullif(p.yea + p.nay, 0)) cohesion, count(*)::int "rollCalls"
    from mv_party_roll_call p join roll_calls rc on rc.id = p.roll_call_id
    where p.party_id = ${id} and p.age = ${age} and p.yea + p.nay >= 2
    group by 1 having count(*) >= 5 order by 1`;
  return {
    party: { ...party },
    ages: plain(ages),
    agreement: plain(agreement),
    deviators: plain(deviators),
    members: plain(members),
    trend: plain(trend),
  };
}

export async function getOverview(age: number) {
  "use cache";
  cached();
  const [o] = await sql<{ rollCalls: number; withVotes: number; members: number; splits: number; lastDate: string | null }[]>`
    select count(*)::int "rollCalls",
      count(*) filter (where s.yea + s.nay + s.abstain + s.absent > 0)::int "withVotes",
      (select count(*)::int from member_terms where age = ${age}) members,
      count(*) filter (where s.party_split)::int splits,
      to_char(max(rc.proc_date), 'YYYY-MM-DD') "lastDate"
    from roll_calls rc left join mv_roll_call_summary s on s.roll_call_id = rc.id
    where rc.age = ${age}`;
  return { ...o };
}

// ---------- 방법론 ----------

export type MethodologyStats = {
  ages: { age: number; rollCalls: number; contested: number; dissent: number; partySplit: number; boycott: number }[];
  /** 대수 × 정당별 집단 불참 건수 (기본 기준) */
  boycottsByParty: { age: number; partyName: string; color: string; logo: string | null; n: number }[];
  /** 정당 불참 비율 임계값별 집단 불참 건수(표결×정당). 다른 조건은 기본값 그대로 */
  sensitivity: { age: number; threshold: number; n: number }[];
};

export async function getMethodologyStats(thresholds: readonly number[]): Promise<MethodologyStats> {
  "use cache";
  cached();
  const ages = await sql<MethodologyStats["ages"]>`
    select rc.age, count(*)::int "rollCalls", count(c.roll_call_id)::int contested,
      count(*) filter (where 'dissent' = any(c.reasons))::int dissent,
      count(*) filter (where 'party_split' = any(c.reasons))::int "partySplit",
      count(*) filter (where 'boycott' = any(c.reasons))::int boycott
    from roll_calls rc left join mv_contested_roll_calls c on c.roll_call_id = rc.id
    group by rc.age order by rc.age desc`;
  const boycottsByParty = await sql<MethodologyStats["boycottsByParty"]>`
    select pb.age, pt.name "partyName", coalesce(pt.color, '#9AA0A6') color, pt.logo, count(*)::int n
    from mv_party_boycott pb join parties pt on pt.id = pb.party_id
    where pb.is_boycott group by pb.age, pt.id, pt.name, pt.color, pt.logo order by pb.age desc, n desc`;
  // 임계값은 백분율 정수로 받아 정수 비교 (SQL 정의와 같은 방식)
  const pcts = thresholds.map((t) => Math.round(t * 100));
  const sensitivity = await sql<MethodologyStats["sensitivity"]>`
    select pb.age, t.pct / 100.0 threshold,
      count(*) filter (where pb.members >= ${BOYCOTT.minMembers} and pb.absent * 100 >= pb.members * t.pct
        and pb.others_absent * 100 < pb.others * ${Math.round(BOYCOTT.othersAbsentRateBelow * 100)})::int n
    from mv_party_boycott pb cross join unnest(${pcts}::int[]) t(pct)
    group by pb.age, t.pct order by pb.age desc, t.pct`;
  return {
    ages: plain(ages),
    boycottsByParty: plain(boycottsByParty),
    sensitivity: plain(sensitivity).map((r) => ({ ...r, threshold: Number(r.threshold) })),
  };
}

// ---------- 지역구 찾기 ----------

export type PlaceOptions = {
  sidos: string[];
  sigungus: string[];
  dongs: { code: string; emd: string }[];
};

/** 선택 단계별 목록. sido를 주면 그 시도의 시군구, sigungu까지 주면 그 시군구의 읍면동 */
export async function getPlaceOptions(sido?: string, sigungu?: string): Promise<PlaceOptions> {
  "use cache";
  cached();
  const sidos = (await sql<{ sido: string }[]>`select distinct sido from dongs`).map((r) => r.sido);
  const sigungus = sido
    ? (await sql<{ sigungu: string }[]>`select distinct sigungu from dongs where sido = ${sido} order by sigungu`).map((r) => r.sigungu)
    : [];
  const dongs =
    sido && sigungu
      ? plain(
          await sql<
            { code: string; emd: string }[]
          >`select code, emd from dongs where sido = ${sido} and sigungu = ${sigungu} order by emd`,
        )
      : [];
  return { sidos, sigungus, dongs };
}

export type PlaceMember = {
  monaCd: string;
  name: string;
  photo: string | null;
  partyName: string;
  color: string;
  partyLogo: string | null;
  termStart: string | null;
  termEnd: string | null;
};

export type PlaceDistrict = {
  age: number;
  district: string;
  label: string;
  /** 고른 곳과 겹치는 면적 비율 (시군구 단위로 고른 경우 1) */
  share: number;
  partial: boolean;
  approx: boolean;
  members: PlaceMember[];
};

export type PlaceResult = {
  /** 읍면동을 더 골라야 하는지 (시군구 안에서 선거구가 나뉨) */
  needsDong: boolean;
  /** 시군구 안의 선거구 수 (대수별) */
  districtsByAge: Record<number, number>;
  dong: { code: string; sido: string; sigungu: string; emd: string } | null;
  results: PlaceDistrict[];
};

/** 고른 곳(시군구 또는 읍면동)의 대수별 선거구와 의원 */
export async function getPlaceDistricts(sido: string, sigungu: string, code?: string): Promise<PlaceResult | null> {
  "use cache";
  cached();
  const counts = await sql<{ age: number; n: number }[]>`
    select dd.age, count(distinct dd.district)::int n
    from dong_districts dd join dongs d using (code)
    where d.sido = ${sido} and d.sigungu = ${sigungu} group by dd.age`;
  if (!counts.length) return null;
  const districtsByAge = Object.fromEntries(counts.map((c) => [c.age, c.n]));
  const needsDong = counts.some((c) => c.n > 1);

  const [dong] = code
    ? await sql<{ code: string; sido: string; sigungu: string; emd: string }[]>`
        select code, sido, sigungu, emd from dongs where code = ${code} and sido = ${sido} and sigungu = ${sigungu}`
    : [];
  if (needsDong && !dong) return { needsDong, districtsByAge, dong: null, results: [] };

  const picked = dong
    ? await sql<Omit<PlaceDistrict, "members">[]>`
        select dd.age, dd.district, ds.label, dd.share, dd.partial, dd.approx
        from dong_districts dd join districts ds on ds.age = dd.age and ds.district = dd.district
        where dd.code = ${dong.code} order by dd.age desc, dd.share desc`
    : await sql<Omit<PlaceDistrict, "members">[]>`
        select distinct on (dd.age) dd.age, dd.district, ds.label, 1::real share, false partial, false approx
        from dong_districts dd join dongs d using (code) join districts ds on ds.age = dd.age and ds.district = dd.district
        where d.sido = ${sido} and d.sigungu = ${sigungu} order by dd.age desc`;

  const members = await sql<(PlaceMember & { age: number; district: string })[]>`
    select ds.age, ds.district, mt.mona_cd "monaCd", m.name, m.photo,
      coalesce(pt.name, '무소속') "partyName", coalesce(pt.color, '#9AA0A6') color, pt.logo "partyLogo",
      to_char(mt.term_start, 'YYYY-MM-DD') "termStart", to_char(mt.term_end, 'YYYY-MM-DD') "termEnd"
    from districts ds
    join member_terms mt on mt.age = ds.age and (mt.district = ds.district or mt.district = any(ds.aliases))
    join members m on m.mona_cd = mt.mona_cd
    left join lateral (
      select party_id from party_memberships pm where pm.mona_cd = mt.mona_cd and pm.age = mt.age
      order by start_date desc limit 1) lp on true
    left join parties pt on pt.id = lp.party_id
    where (ds.age, ds.district) in (
      select * from unnest(${picked.map((p) => p.age)}::int[], ${picked.map((p) => p.district)}::text[]))
    order by ds.age desc, mt.term_start nulls first`;

  return {
    needsDong,
    districtsByAge,
    dong: dong ? { ...dong } : null,
    results: picked.map((p) => ({
      ...p,
      share: Number(p.share),
      members: members
        .filter((m) => m.age === p.age && m.district === p.district)
        .map((m) => ({
          monaCd: m.monaCd,
          name: m.name,
          photo: m.photo,
          partyName: m.partyName,
          color: m.color,
          partyLogo: m.partyLogo,
          termStart: m.termStart,
          termEnd: m.termEnd,
        })),
    })),
  };
}

// ---------- 표결 지도 ----------
// 기본은 1차원 모형(variant=base). 화면에서 2차원, 집단 불참을 반대로 본 모형으로 바꿔 볼 수 있다. docs/plan-v2.md 4.4

/** 화면에서 고르는 지도 설정. URL의 dim=2, boycott=nay */
export type MapOptions = { dims: 1 | 2; boycottNay: boolean };
export const DEFAULT_MAP_OPTIONS: MapOptions = { dims: 1, boycottNay: false };

export function mapVariant(o: MapOptions): string {
  return `${o.boycottNay ? "boycott_nay" : "base"}${o.dims === 2 ? "_2d" : ""}`;
}

/** URL 검색 값에서 지도 설정 읽기 */
export function parseMapOptions(sp: Record<string, string | string[] | undefined>): MapOptions {
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  return { dims: first(sp.dim) === "2" ? 2 : 1, boycottNay: first(sp.boycott) === "nay" };
}

export type MapModel = {
  modelId: string;
  age: number;
  dims: 1 | 2;
  boycottNay: boolean;
  /** 2차원 분할선 법선에 쓰는 (w2/w1)². 1차원이면 1 */
  wr: number;
  correctClass: number;
  apre: number;
  rollCallsUsed: number;
  rollCallsTotal: number;
  legislators: number;
  computedAt: string;
};

export type MapPoint = {
  monaCd: string;
  name: string;
  partyId: number | null;
  partyName: string;
  color: string;
  logo: string | null;
  x: number;
  /** 2차원 모형일 때만 */
  y: number | null;
  nVotes: number;
};

export type VoteMapData = { model: MapModel; points: MapPoint[]; excluded: number };

/** 대수별 모형과 의원 좌표. 정당은 그 대수 마지막 소속 정당 */
export async function getVoteMap(age: number, options: MapOptions = DEFAULT_MAP_OPTIONS): Promise<VoteMapData | null> {
  "use cache";
  cached();
  const variant = mapVariant(options);
  const [m] = await sql<{ modelId: string; fit: Record<string, unknown>; params: Record<string, unknown>; computedAt: string }[]>`
    select model_id "modelId", fit, params, to_char(created_at at time zone 'Asia/Seoul', 'YYYY-MM-DD') "computedAt"
    from models where age = ${age} and variant = ${variant}`;
  if (!m) return null;
  const points = await sql<(Omit<MapPoint, "x"> & { x: number | null })[]>`
    select ip.mona_cd "monaCd", mb.name, lp.party_id "partyId", coalesce(pt.name, '무소속') "partyName",
      coalesce(pt.color, '#9AA0A6') color, pt.logo, ip.dim1 x, ip.dim2 y, ip.n_votes "nVotes"
    from ideal_points ip join members mb using (mona_cd)
    left join lateral (
      select party_id from party_memberships pm where pm.mona_cd = ip.mona_cd and pm.age = ${age}
      order by start_date desc limit 1) lp on true
    left join parties pt on pt.id = lp.party_id
    where ip.model_id = ${m.modelId}
    order by mb.name`;
  const fit = m.fit as { correctclass: number[]; apre: number[]; rollcalls_used: number; rollcalls_total: number; legislators: number };
  const dims = options.dims;
  const w = [m.params.weights].flat() as number[];
  // 2차원 모형의 요약 값은 2차원 값(배열 마지막)을 쓴다
  const last = (xs: number[]) => xs[xs.length - 1];
  const placed = points.filter((p) => p.x !== null && (dims === 1 || p.y !== null)) as MapPoint[];
  return {
    model: {
      modelId: m.modelId,
      age,
      dims,
      boycottNay: options.boycottNay,
      wr: dims === 2 && w.length === 2 ? (w[1] / w[0]) ** 2 : 1,
      correctClass: last(fit.correctclass),
      apre: last(fit.apre),
      rollCallsUsed: fit.rollcalls_used,
      rollCallsTotal: fit.rollcalls_total,
      legislators: fit.legislators,
      computedAt: m.computedAt,
    },
    points: plain(placed.map((p) => (dims === 1 ? { ...p, y: null } : p))),
    excluded: points.length - placed.length,
  };
}

export type Cutline = { m1: number; s1: number; m2: number; s2: number; pre: number | null; correct: number; wrong: number };

/** 표결의 분할점(선) 모수. 모형에서 빠진 표결(만장일치에 가까움)이면 null */
export async function getCutline(rollCallId: number, age: number, options: MapOptions = DEFAULT_MAP_OPTIONS): Promise<Cutline | null> {
  "use cache";
  cached();
  const [c] = await sql<Cutline[]>`
    select c.midpoint1 m1, c.spread1 s1, c.midpoint2 m2, c.spread2 s2, c.pre, c.correct, c.wrong
    from roll_call_cutlines c join models m using (model_id)
    where c.roll_call_id = ${rollCallId} and m.age = ${age} and m.variant = ${mapVariant(options)}`;
  return c ? { ...c } : null;
}

export type DividingVote = {
  id: number;
  billName: string;
  date: string;
  result: string | null;
  pre: number | null;
  minority: number;
  m1: number;
  m2: number;
  s1: number;
  s2: number;
};

/**
 * 의원을 가장 잘 가르는 표결: 소수 의견이 20명 이상이고 분할점(선)이 지도 안쪽에 있는 표결을 PRE·소수 의견 순으로.
 * 2차원이면 가로(1차원)로 가르는 표결과 세로(2차원)로 가르는 표결을 나눠 각각 limit건.
 */
export async function getDividingVotes(
  age: number,
  options: MapOptions = DEFAULT_MAP_OPTIONS,
  limit = 10,
): Promise<{ dim1: DividingVote[]; dim2: DividingVote[] }> {
  "use cache";
  cached();
  const variant = mapVariant(options);
  const [m] = await sql<{ params: Record<string, unknown> }[]>`select params from models where age = ${age} and variant = ${variant}`;
  if (!m) return { dim1: [], dim2: [] };
  const rows = await sql<DividingVote[]>`
    select c.roll_call_id id, b.name "billName",
      to_char(coalesce((rc.voted_at at time zone 'Asia/Seoul')::date, rc.proc_date), 'YYYY-MM-DD') date,
      rc.result, c.pre, least(rc.yea, rc.nay) minority, c.midpoint1 m1, c.midpoint2 m2, c.spread1 s1, c.spread2 s2
    from roll_call_cutlines c join models m using (model_id)
    join roll_calls rc on rc.id = c.roll_call_id join bills b using (bill_id)
    where m.age = ${age} and m.variant = ${variant} and least(rc.yea, rc.nay) >= 20
    order by c.pre desc nulls last, least(rc.yea, rc.nay) desc`;
  if (options.dims === 1) {
    return { dim1: plain(rows.filter((r) => Math.abs(r.m1) < 0.99).slice(0, limit)), dim2: [] };
  }
  const w = [m.params.weights].flat() as number[];
  const wr = w.length === 2 ? (w[1] / w[0]) ** 2 : 1;
  const inside = rows.filter((r) => !cutAtEdge2({ ...r, wr }));
  return {
    dim1: plain(inside.filter((r) => !splitsDim2({ ...r, wr })).slice(0, limit)),
    dim2: plain(inside.filter((r) => splitsDim2({ ...r, wr })).slice(0, limit)),
  };
}

/** 방법론 페이지용: 대수별 모형 적합도와 민감도(기본 모형과 1차원 좌표 상관) */
export type MapFitRow = {
  age: number;
  variant: string;
  dims: number;
  legislators: number;
  rollCallsUsed: number;
  rollCallsTotal: number;
  correctClass: number[];
  apre: number[];
  r1: number | null;
  /** 2차원 변형 모형과 2차원 기본 모형의 2차원 좌표 상관 */
  r2: number | null;
};

export async function getMapFits(): Promise<MapFitRow[]> {
  "use cache";
  cached();
  const rows = await sql<MapFitRow[]>`
    select m.age, m.variant, coalesce((m.params->>'dims')::int, 1) dims, (m.fit->>'legislators')::int legislators,
      (m.fit->>'rollcalls_used')::int "rollCallsUsed", (m.fit->>'rollcalls_total')::int "rollCallsTotal",
      array(select jsonb_array_elements_text(m.fit->'correctclass')::float) "correctClass",
      array(select jsonb_array_elements_text(m.fit->'apre')::float) apre,
      (select corr(a.dim1, b.dim1) from ideal_points a join ideal_points b using (mona_cd)
        where a.model_id = m.model_id and b.model_id = 'wnom-' || m.age || '-base') r1,
      case when m.variant like '%_2d' and m.variant <> 'base_2d' then
        (select corr(a.dim2, b.dim2) from ideal_points a join ideal_points b using (mona_cd)
          where a.model_id = m.model_id and b.model_id = 'wnom-' || m.age || '-base_2d') end r2
    from models m
    order by m.age desc, m.is_public desc,
      case m.variant when 'boycott_nay' then 1 when 'lop05' then 2 when 'base_2d' then 3 when 'boycott_nay_2d' then 4 else 5 end`;
  return plain(rows);
}

/** 지역 찾기의 이동 대상. URL(sido, sigungu, dong)에 그대로 넣는다 */
export type PlaceTarget = { sido: string; sigungu: string; dong: string | null };

/**
 * 선거구(22대 키)마다 대표 행정동 하나를 찾는다: 그 선거구에 통째로 들어가는 동 중 면적 비율이 가장 큰 곳.
 * 시군구 안에서 선거구가 나뉘지 않으면 동은 비운다(시군구까지만 고른 화면과 같게).
 */
async function districtTargets(keys: string[]): Promise<Map<string, PlaceTarget>> {
  if (!keys.length) return new Map();
  const rows = await sql<{ district: string; sido: string; sigungu: string; code: string; split: boolean }[]>`
    select distinct on (dd.district) dd.district, d.sido, d.sigungu, d.code,
      exists (select 1 from dong_districts x join dongs y using (code) where y.sido = d.sido and y.sigungu = d.sigungu
              group by x.age having count(distinct x.district) > 1) split
    from dong_districts dd join dongs d using (code)
    where dd.age = 22 and dd.district = any(${keys}::text[]) and not dd.partial and not dd.approx
    order by dd.district, dd.share desc, d.code`;
  return new Map(rows.map((r) => [r.district, { sido: r.sido, sigungu: r.sigungu, dong: r.split ? r.code : null }]));
}

export type DistrictExample = PlaceTarget & { key: string; label: string };

/** 예시 선거구 버튼. keys는 22대 선거구 키(districts.district) */
export async function getDistrictExamples(keys: string[]): Promise<DistrictExample[]> {
  "use cache";
  cached();
  const targets = await districtTargets(keys);
  const labels = await sql<{ district: string; sido: string; label: string }[]>`
    select district, sido, label from districts where age = 22 and district = any(${keys}::text[])`;
  return keys.flatMap((key) => {
    const t = targets.get(key);
    const l = labels.find((x) => x.district === key);
    return t && l ? [{ key, label: `${l.sido} ${l.label}`, ...t }] : [];
  });
}

export type PlaceHit =
  | (PlaceTarget & { kind: "place"; label: string })
  | (PlaceTarget & { kind: "member"; label: string; name: string; partyName: string; color: string; partyLogo: string | null });

/** 지역 이름(시도·시군구·읍면동)과 22대 지역구 의원 이름으로 찾는다. 띄어쓰기는 무시한다 */
export async function searchPlaces(q: string): Promise<PlaceHit[]> {
  "use cache";
  cached();
  const s = q.replace(/\s+/g, "");
  if (!s) return [];

  const members = await sql<
    { name: string; district: string; sido: string; label: string; partyName: string; color: string; partyLogo: string | null }[]
  >`
    select m.name, ds.district, ds.sido, ds.label,
      coalesce(pt.name, '무소속') "partyName", coalesce(pt.color, '#9AA0A6') color, pt.logo "partyLogo"
    from member_terms mt join members m using (mona_cd)
    join districts ds on ds.age = 22 and (mt.district = ds.district or mt.district = any(ds.aliases))
    left join lateral (select party_id from party_memberships pm where pm.mona_cd = mt.mona_cd and pm.age = 22
      order by start_date desc limit 1) lp on true
    left join parties pt on pt.id = lp.party_id
    where mt.age = 22 and strpos(m.name, ${s}) > 0
    order by (m.name = ${s}) desc, mt.term_start desc, m.name limit 5`;
  const targets = await districtTargets(members.map((m) => m.district));

  const sigungus = await sql<{ sido: string; sigungu: string }[]>`
    select sido, sigungu from dongs where strpos(sido || sigungu, ${s}) > 0
    group by sido, sigungu order by length(sigungu), sido, sigungu limit 5`;

  const dongs = await sql<{ code: string; sido: string; sigungu: string; emd: string }[]>`
    select code, sido, sigungu, emd from dongs
    where strpos(replace(sido || sigungu || emd, ' ', ''), ${s}) > 0 and strpos(sido || sigungu, ${s}) = 0
    order by (emd = ${s}) desc, length(emd), sido, sigungu, emd limit 8`;

  return [
    ...members.flatMap((m): PlaceHit[] => {
      const t = targets.get(m.district);
      return t
        ? [
            {
              kind: "member",
              ...t,
              name: m.name,
              label: `${m.sido} ${m.label}`,
              partyName: m.partyName,
              color: m.color,
              partyLogo: m.partyLogo,
            },
          ]
        : [];
    }),
    ...sigungus.map((g): PlaceHit => ({
      kind: "place",
      sido: g.sido,
      sigungu: g.sigungu,
      dong: null,
      label: `${g.sido} ${sigunguLabel(g.sigungu)}`,
    })),
    ...dongs.map((d): PlaceHit => ({
      kind: "place",
      sido: d.sido,
      sigungu: d.sigungu,
      dong: d.code,
      label: `${d.sido} ${sigunguLabel(d.sigungu)} ${d.emd}`,
    })),
  ];
}
