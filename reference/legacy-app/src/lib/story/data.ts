/**
 * 기획 글(content/stories) 내장 컴포넌트가 읽는 데이터.
 *
 * 모든 함수는 글의 기준일(asOf)을 받아 그날까지의 표결만 센다(docs/plan-v2.md 7.1).
 * 나중에 수집이 진행돼도 본문 문장과 숫자가 어긋나지 않게 하기 위해서다.
 * 표결 날짜는 화면과 같은 식(투표 시각의 한국 날짜, 없으면 처리일)을 쓴다.
 *
 * 이 파일은 연결(sql)을 인자로 받아 테스트에서 직접 부를 수 있다. 화면은 ./queries.ts의 캐시 래퍼를 쓴다.
 */
import type postgres from "postgres";

type Sql = postgres.Sql;

/** 표결 날짜 식. 별칭 rc(roll_calls)가 있어야 한다. */
function rcDate(sql: Sql) {
  return sql`coalesce((rc.voted_at at time zone 'Asia/Seoul')::date, rc.proc_date)`;
}

/** postgres 결과를 캐시 직렬화가 가능한 일반 배열로 바꾼다. */
function plain<T>(rows: readonly T[]): T[] {
  return rows.map((r) => ({ ...r }));
}

export const ASOF_RE = /^\d{4}-\d{2}-\d{2}$/;

export function assertAsOf(asOf: string) {
  if (!ASOF_RE.test(asOf)) throw new Error(`기준일 형식이 잘못되었습니다: ${asOf} (YYYY-MM-DD)`);
}

// ---------- 표결 한 건 ----------

export type StoryChoice = "yea" | "nay" | "abstain" | "absent";

export type StoryRollCall =
  | { status: "missing"; id: number }
  | { status: "after"; id: number; date: string; asOf: string }
  | {
      status: "ok";
      id: number;
      age: number;
      billName: string;
      date: string;
      result: string | null;
      parties: { partyId: number | null; partyName: string; color: string; logo: string | null; yea: number; nay: number; abstain: number; absent: number; boycott: boolean }[];
      members: { monaCd: string; name: string; partyName: string; partyColor: string; choice: StoryChoice }[];
    };

/** 표결 한 건. 기준일 이후 표결이면 status "after"를 돌려 글이 미래 데이터를 인용하지 못하게 한다. */
export async function fetchRollCall(sql: Sql, id: number, asOf: string): Promise<StoryRollCall> {
  assertAsOf(asOf);
  const [rc] = await sql<{ id: number; age: number; billName: string; date: string; result: string | null }[]>`
    select rc.id, rc.age, b.name "billName", to_char(${rcDate(sql)}, 'YYYY-MM-DD') date, rc.result
    from roll_calls rc join bills b using (bill_id) where rc.id = ${id}`;
  if (!rc) return { status: "missing", id };
  if (rc.date > asOf) return { status: "after", id, date: rc.date, asOf };
  const parties = await sql<Extract<StoryRollCall, { status: "ok" }>["parties"]>`
    select p.party_id "partyId", coalesce(pt.name, '정당 미상') "partyName", coalesce(pt.color, '#9AA0A6') color, pt.logo,
      p.yea, p.nay, p.abstain, p.absent, coalesce(pb.is_boycott, false) boycott
    from mv_party_roll_call p left join parties pt on pt.id = p.party_id
    left join mv_party_boycott pb on pb.roll_call_id = p.roll_call_id and pb.party_id = p.party_id
    where p.roll_call_id = ${id} order by p.members desc`;
  const members = await sql<Extract<StoryRollCall, { status: "ok" }>["members"]>`
    select v.mona_cd "monaCd", m.name, coalesce(pt.name, '정당 미상') "partyName",
      coalesce(pt.color, '#9AA0A6') "partyColor", v.choice
    from votes v join members m using (mona_cd) left join parties pt on pt.id = v.party_id_at_vote
    where v.roll_call_id = ${id} order by m.name`;
  return { status: "ok", ...rc, parties: plain(parties), members: plain(members) };
}

// ---------- 정당 다수와 다르게 투표 (이탈) ----------
// 정의는 mv_member_stats와 같다: 본인이 찬·반을 했고 표결 당시 정당에 다수 의견이 있는 표결이 분모, 무소속 제외.

export type DeviationOverviewRow = {
  age: number;
  rollCalls: number;
  rollCallsWithDeviation: number;
  deviations: number;
  /** 그중 정당 간 대립 표결(mv_roll_call_summary.party_split)에서 나온 이탈 표 */
  splitDeviations: number;
  base: number;
  rate: number;
};

/** 대수별 이탈 합계 */
export async function fetchDeviationOverview(sql: Sql, asOf: string): Promise<DeviationOverviewRow[]> {
  assertAsOf(asOf);
  const rows = await sql<DeviationOverviewRow[]>`
    with rc as (
      select rc.id, rc.age from roll_calls rc where ${rcDate(sql)} <= ${asOf}
    ), d as (
      select rc.age, v.roll_call_id, bool_or(s.party_split) split,
        count(*) filter (where v.choice::text <> p.majority)::int dev, count(*)::int base
      from votes v join rc on rc.id = v.roll_call_id
      join mv_roll_call_summary s on s.roll_call_id = v.roll_call_id
      join mv_party_roll_call p on p.roll_call_id = v.roll_call_id and p.party_id = v.party_id_at_vote
      join parties pt on pt.id = p.party_id
      where v.choice in ('yea', 'nay') and p.majority is not null and pt.key <> '무소속'
      group by rc.age, v.roll_call_id
    )
    select rc.age, count(distinct rc.id)::int "rollCalls",
      count(distinct d.roll_call_id) filter (where d.dev > 0)::int "rollCallsWithDeviation",
      coalesce(sum(d.dev), 0)::int deviations, coalesce(sum(d.dev) filter (where d.split), 0)::int "splitDeviations",
      coalesce(sum(d.base), 0)::int base,
      coalesce(sum(d.dev)::float / nullif(sum(d.base), 0), 0) rate
    from rc left join d on d.roll_call_id = rc.id
    group by rc.age order by rc.age desc`;
  return plain(rows);
}

export type DeviationPartyRow = { partyId: number; partyName: string; color: string; logo: string | null; deviations: number; base: number; rate: number };

/** 정당(표결 당시 소속)별 이탈률. 찬반 표가 minBase 미만인 정당은 뺀다. */
export async function fetchDeviationByParty(sql: Sql, o: { age: number; asOf: string; minBase?: number }): Promise<DeviationPartyRow[]> {
  assertAsOf(o.asOf);
  const rows = await sql<DeviationPartyRow[]>`
    select pt.id "partyId", pt.name "partyName", pt.color, pt.logo,
      count(*) filter (where v.choice::text <> p.majority)::int deviations, count(*)::int base,
      (count(*) filter (where v.choice::text <> p.majority))::float / count(*) rate
    from votes v join roll_calls rc on rc.id = v.roll_call_id
    join mv_party_roll_call p on p.roll_call_id = v.roll_call_id and p.party_id = v.party_id_at_vote
    join parties pt on pt.id = p.party_id
    where rc.age = ${o.age} and ${rcDate(sql)} <= ${o.asOf}
      and v.choice in ('yea', 'nay') and p.majority is not null and pt.key <> '무소속'
    group by pt.id, pt.name, pt.color, pt.logo
    having count(*) >= ${o.minBase ?? 1000}
    order by base desc`;
  return plain(rows);
}

export type DeviationLeader = { monaCd: string; name: string; partyName: string; color: string; logo: string | null; deviations: number; base: number; rate: number };

/**
 * 이탈률 상위 의원. 찬반 표가 minBase 미만이면 비율이 크게 흔들려 뺀다.
 * 정당은 기준일까지 마지막으로 표결한 때의 소속이다.
 */
export async function fetchDeviationLeaders(
  sql: Sql,
  o: { age: number; asOf: string; minBase?: number; limit?: number; partyId?: number },
): Promise<DeviationLeader[]> {
  assertAsOf(o.asOf);
  const rows = await sql<DeviationLeader[]>`
    with x as (
      select v.mona_cd, v.party_id_at_vote, v.choice, p.majority, ${rcDate(sql)} d, rc.id rc_id
      from votes v join roll_calls rc on rc.id = v.roll_call_id
      join mv_party_roll_call p on p.roll_call_id = v.roll_call_id and p.party_id = v.party_id_at_vote
      join parties pt on pt.id = p.party_id
      where rc.age = ${o.age} and ${rcDate(sql)} <= ${o.asOf}
        and v.choice in ('yea', 'nay') and p.majority is not null and pt.key <> '무소속'
        ${o.partyId ? sql`and v.party_id_at_vote = ${o.partyId}` : sql``}
    ), last as (
      select distinct on (mona_cd) mona_cd, party_id_at_vote from x order by mona_cd, d desc, rc_id desc
    )
    select x.mona_cd "monaCd", m.name, pt.name "partyName", pt.color, pt.logo,
      count(*) filter (where x.choice::text <> x.majority)::int deviations, count(*)::int base,
      (count(*) filter (where x.choice::text <> x.majority))::float / count(*) rate
    from x join members m using (mona_cd) join last l using (mona_cd) join parties pt on pt.id = l.party_id_at_vote
    group by x.mona_cd, m.name, pt.name, pt.color, pt.logo
    having count(*) >= ${o.minBase ?? 100}
    order by rate desc, deviations desc, m.name
    limit ${o.limit ?? 10}`;
  return plain(rows);
}

/** 목록에서 정당을 표시할 때 쓰는 최소 정보 (이름은 로고의 대체 텍스트) */
export type PartyRef = { name: string; color: string; logo: string | null };

export type DividedVote = { id: number; billName: string; date: string; result: string | null; deviations: number; parties: (PartyRef & { n: number })[] };

/** 정당 다수와 다르게 투표한 의원이 가장 많았던 표결 */
export async function fetchMostDeviatedVotes(sql: Sql, o: { age: number; asOf: string; limit?: number }): Promise<DividedVote[]> {
  assertAsOf(o.asOf);
  const rows = await sql<DividedVote[]>`
    with d as (
      select v.roll_call_id, pt.name, pt.color, pt.logo, count(*)::int n
      from votes v join roll_calls rc on rc.id = v.roll_call_id
      join mv_party_roll_call p on p.roll_call_id = v.roll_call_id and p.party_id = v.party_id_at_vote
      join parties pt on pt.id = p.party_id
      where rc.age = ${o.age} and ${rcDate(sql)} <= ${o.asOf}
        and v.choice in ('yea', 'nay') and p.majority is not null and pt.key <> '무소속' and v.choice::text <> p.majority
      group by v.roll_call_id, pt.name, pt.color, pt.logo
    )
    select rc.id, b.name "billName", to_char(${rcDate(sql)}, 'YYYY-MM-DD') date, rc.result,
      sum(d.n)::int deviations,
      json_agg(json_build_object('name', d.name, 'color', d.color, 'logo', d.logo, 'n', d.n) order by d.n desc, d.name) parties
    from d join roll_calls rc on rc.id = d.roll_call_id join bills b using (bill_id)
    group by rc.id, b.name, rc.voted_at, rc.proc_date, rc.result
    order by deviations desc, rc.id
    limit ${o.limit ?? 10}`;
  return plain(rows);
}

// ---------- 정당 집단 불참 ----------
// 판정은 mv_party_boycott(docs/plan-v2.md 2.1)을 그대로 쓴다.

export type BoycottOverviewRow = { age: number; rollCalls: number; boycottRollCalls: number; days: number };

export async function fetchBoycottOverview(sql: Sql, asOf: string): Promise<BoycottOverviewRow[]> {
  assertAsOf(asOf);
  const rows = await sql<BoycottOverviewRow[]>`
    select rc.age, count(*)::int "rollCalls",
      count(*) filter (where exists (select 1 from mv_party_boycott b where b.roll_call_id = rc.id and b.is_boycott))::int "boycottRollCalls",
      count(distinct ${rcDate(sql)}) filter (where exists (select 1 from mv_party_boycott b where b.roll_call_id = rc.id and b.is_boycott))::int days
    from roll_calls rc where ${rcDate(sql)} <= ${asOf}
    group by rc.age order by rc.age desc`;
  return plain(rows);
}

export type BoycottPartyRow = { partyId: number; partyName: string; color: string; logo: string | null; boycotts: number; days: number; rollCalls: number };

/** 정당별 집단 불참 표결 수와 날짜 수. rollCalls는 그 정당 의원이 한 명이라도 명단에 있던 표결 수. */
export async function fetchBoycottByParty(sql: Sql, o: { age: number; asOf: string }): Promise<BoycottPartyRow[]> {
  assertAsOf(o.asOf);
  const rows = await sql<BoycottPartyRow[]>`
    select pt.id "partyId", pt.name "partyName", pt.color, pt.logo,
      count(*) filter (where b.is_boycott)::int boycotts,
      count(distinct ${rcDate(sql)}) filter (where b.is_boycott)::int days,
      count(*)::int "rollCalls"
    from mv_party_boycott b join roll_calls rc on rc.id = b.roll_call_id join parties pt on pt.id = b.party_id
    where rc.age = ${o.age} and ${rcDate(sql)} <= ${o.asOf}
    group by pt.id, pt.name, pt.color, pt.logo
    having count(*) filter (where b.is_boycott) > 0
    order by boycotts desc, pt.name`;
  return plain(rows);
}

export type BoycottDay = { date: string; parties: PartyRef[]; boycottRollCalls: number; rollCalls: number; firstRollCallId: number };

/** 집단 불참 표결이 많았던 날. rollCalls는 그날 전체 표결 수. */
export async function fetchBoycottDays(sql: Sql, o: { age: number; asOf: string; limit?: number }): Promise<BoycottDay[]> {
  assertAsOf(o.asOf);
  const rows = await sql<BoycottDay[]>`
    with rc as (
      select rc.id, ${rcDate(sql)} d from roll_calls rc where rc.age = ${o.age} and ${rcDate(sql)} <= ${o.asOf}
    ), boy as (
      select rc.d, rc.id, pt.id party_id, pt.name, pt.color, pt.logo from rc join mv_party_boycott b on b.roll_call_id = rc.id and b.is_boycott
      join parties pt on pt.id = b.party_id
    )
    select to_char(boy.d, 'YYYY-MM-DD') date,
      (select json_agg(json_build_object('name', q.name, 'color', q.color, 'logo', q.logo) order by q.name)
        from (select distinct b2.party_id, b2.name, b2.color, b2.logo from boy b2 where b2.d = boy.d) q) parties,
      count(distinct boy.id)::int "boycottRollCalls",
      (select count(*)::int from rc where rc.d = boy.d) "rollCalls",
      min(boy.id)::int "firstRollCallId"
    from boy group by boy.d
    order by "boycottRollCalls" desc, boy.d
    limit ${o.limit ?? 10}`;
  return plain(rows);
}

export type BoycottYearRow = { year: number; rollCalls: number; boycottRollCalls: number };

/** 해(1~12월)별 집단 불참 표결 수. 대수가 바뀌는 해는 두 대수가 섞인다. */
export async function fetchBoycottByYear(sql: Sql, asOf: string): Promise<BoycottYearRow[]> {
  assertAsOf(asOf);
  const rows = await sql<BoycottYearRow[]>`
    select extract(year from ${rcDate(sql)})::int "year", count(*)::int "rollCalls",
      count(*) filter (where exists (select 1 from mv_party_boycott b where b.roll_call_id = rc.id and b.is_boycott))::int "boycottRollCalls"
    from roll_calls rc where ${rcDate(sql)} <= ${asOf}
    group by 1 order by 1`;
  return plain(rows);
}

// ---------- 의원 한 명 ----------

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

/** 의원의 한 대수 표결 요약(기준일까지). 그 대수 표결 기록이 없으면 null. */
export async function fetchMember(sql: Sql, o: { monaCd: string; age: number; asOf: string }): Promise<StoryMember | null> {
  assertAsOf(o.asOf);
  const [row] = await sql<StoryMember[]>`
    with x as (
      select v.choice, v.party_id_at_vote, p.majority, pt.key, coalesce(pb.is_boycott, false) boycott, ${rcDate(sql)} d, rc.id rc_id
      from votes v join roll_calls rc on rc.id = v.roll_call_id
      left join mv_party_roll_call p on p.roll_call_id = v.roll_call_id and p.party_id = v.party_id_at_vote
      left join mv_party_boycott pb on pb.roll_call_id = v.roll_call_id and pb.party_id = v.party_id_at_vote
      left join parties pt on pt.id = v.party_id_at_vote
      where v.mona_cd = ${o.monaCd} and rc.age = ${o.age} and ${rcDate(sql)} <= ${o.asOf}
    ), last as (select party_id_at_vote from x order by d desc, rc_id desc limit 1)
    select m.mona_cd "monaCd", m.name, m.photo, mt.district,
      coalesce(pt.name, '정당 미상') "partyName", coalesce(pt.color, '#9AA0A6') color, pt.logo,
      count(x.*)::int "rollCalls",
      count(*) filter (where x.choice = 'yea')::int yea,
      count(*) filter (where x.choice = 'nay')::int nay,
      count(*) filter (where x.choice = 'abstain')::int abstain,
      count(*) filter (where x.choice = 'absent')::int absent,
      count(*) filter (where x.choice in ('yea','nay') and x.majority is not null and x.key <> '무소속' and x.choice::text <> x.majority)::int deviations,
      count(*) filter (where x.choice in ('yea','nay') and x.majority is not null and x.key <> '무소속')::int "deviationBase",
      count(*) filter (where x.choice = 'absent' and x.boycott)::int "boycottAbsent"
    from x cross join members m
    left join last l on true left join parties pt on pt.id = l.party_id_at_vote
    left join member_terms mt on mt.mona_cd = m.mona_cd and mt.age = ${o.age}
    where m.mona_cd = ${o.monaCd}
    group by m.mona_cd, m.name, m.photo, mt.district, pt.name, pt.color, pt.logo`;
  return row && row.rollCalls > 0 ? { ...row } : null;
}

// ---------- 기간 표결 목록 (주간 브리핑) ----------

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

/** from~to(둘 다 포함) 사이 표결. to가 기준일보다 늦으면 기준일까지만 읽는다. */
export async function fetchRollCallRange(
  sql: Sql,
  o: { from: string; to: string; asOf: string; contestedOnly?: boolean },
): Promise<RangeRollCall[]> {
  assertAsOf(o.asOf);
  assertAsOf(o.from);
  assertAsOf(o.to);
  const to = o.to < o.asOf ? o.to : o.asOf;
  const rows = await sql<RangeRollCall[]>`
    select rc.id, b.name "billName", to_char(${rcDate(sql)}, 'YYYY-MM-DD') date, rc.result,
      s.yea, s.nay, s.abstain, s.absent, coalesce(c.reasons, '{}') contested
    from roll_calls rc join bills b using (bill_id)
    join mv_roll_call_summary s on s.roll_call_id = rc.id
    left join mv_contested_roll_calls c on c.roll_call_id = rc.id
    where ${rcDate(sql)} between ${o.from} and ${to}
      ${o.contestedOnly ? sql`and c.roll_call_id is not null` : sql``}
    order by ${rcDate(sql)}, rc.id`;
  return plain(rows);
}
