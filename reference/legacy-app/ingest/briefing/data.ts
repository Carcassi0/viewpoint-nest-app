/**
 * 주간 브리핑 데이터 추출 (docs/plan-v2.md 8.1 1단계).
 * 그 주(월~일)의 본회의 표결을 모아 content/briefings/{week}.data.json으로 저장한다.
 * 초안(사람이든 LLM이든)은 이 파일에 있는 사실만 쓰고, 숫자 검증기(check.ts)도 이 파일을 기준으로 삼는다.
 *
 * 퍼센트처럼 문장에 쓸 만한 값은 여기서 미리 계산해 넣는다. 초안이 직접 계산한 숫자는 검증기를 통과하지 못한다.
 */
import type postgres from "postgres";
import { weekRange } from "@/lib/briefing/week";

type Sql = postgres.Sql;

export type BriefingVote = {
  id: number;
  age: number;
  billName: string;
  billKind: string | null;
  committee: string | null;
  date: string;
  result: string | null;
  yea: number;
  nay: number;
  abstain: number;
  absent: number;
  /** 갈린 표결 사유 (dissent | party_split | boycott). 비어 있으면 갈리지 않은 표결 */
  contested: string[];
  /** 정당 다수와 다르게 투표한 의원 수 */
  deviations: number;
  boycottParties: string[];
};

export type BriefingPartyVote = { rollCallId: number; partyName: string; members: number; yea: number; nay: number; abstain: number; absent: number; majority: string | null; boycott: boolean };
export type BriefingDeviator = { rollCallId: number; monaCd: string; name: string; partyName: string; choice: string; partyMajority: string };
export type BriefingLaw = { billId: string; billName: string; lawName: string | null; promulgatedAt: string; promulgationNo: string | null; rollCallId: number | null };

export type BriefingData = {
  week: string;
  from: string;
  to: string;
  generatedAt: string;
  plenaryDays: string[];
  summary: {
    rollCalls: number;
    passed: number;
    rejected: number;
    contested: number;
    partySplit: number;
    boycottRollCalls: number;
    deviations: number;
    /** 그 주 표결 중 가결 비율(%) 소수 첫째 자리 */
    passedPct: number;
    contestedPct: number;
  };
  votes: BriefingVote[];
  /** 갈린 표결의 정당별 분포 */
  partyVotes: BriefingPartyVote[];
  deviators: BriefingDeviator[];
  boycotts: { partyName: string; rollCalls: number }[];
  promulgated: BriefingLaw[];
};

const DATE = (sql: Sql) => sql`coalesce((rc.voted_at at time zone 'Asia/Seoul')::date, rc.proc_date)`;

const pct1 = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0);

export async function buildBriefingData(sql: Sql, week: string): Promise<BriefingData> {
  const { from, to } = weekRange(week);
  const votes = await sql<BriefingVote[]>`
    select rc.id, rc.age, b.name "billName", b.kind "billKind", b.committee,
      to_char(${DATE(sql)}, 'YYYY-MM-DD') date, rc.result,
      s.yea, s.nay, s.abstain, s.absent,
      coalesce(c.reasons, '{}') contested,
      coalesce((
        select count(*) from votes v join mv_party_roll_call p on p.roll_call_id = v.roll_call_id and p.party_id = v.party_id_at_vote
        join parties pt on pt.id = p.party_id
        where v.roll_call_id = rc.id and v.choice in ('yea','nay') and p.majority is not null and pt.key <> '무소속' and v.choice::text <> p.majority
      ), 0)::int deviations,
      coalesce((
        select array_agg(pt.name order by pt.name) from mv_party_boycott pb join parties pt on pt.id = pb.party_id
        where pb.roll_call_id = rc.id and pb.is_boycott
      ), '{}') "boycottParties"
    from roll_calls rc join bills b using (bill_id)
    join mv_roll_call_summary s on s.roll_call_id = rc.id
    left join mv_contested_roll_calls c on c.roll_call_id = rc.id
    where ${DATE(sql)} between ${from} and ${to}
    order by ${DATE(sql)}, rc.id`;
  const ids = votes.map((v) => v.id);
  const contestedIds = votes.filter((v) => v.contested.length).map((v) => v.id);

  const partyVotes = contestedIds.length
    ? await sql<BriefingPartyVote[]>`
        select p.roll_call_id "rollCallId", coalesce(pt.name, '정당 미상') "partyName", p.members, p.yea, p.nay, p.abstain, p.absent,
          p.majority, coalesce(pb.is_boycott, false) boycott
        from mv_party_roll_call p left join parties pt on pt.id = p.party_id
        left join mv_party_boycott pb on pb.roll_call_id = p.roll_call_id and pb.party_id = p.party_id
        where p.roll_call_id = any(${contestedIds}::int[])
        order by p.roll_call_id, p.members desc`
    : [];

  const deviators = ids.length
    ? await sql<BriefingDeviator[]>`
        select v.roll_call_id "rollCallId", v.mona_cd "monaCd", m.name, pt.name "partyName", v.choice::text choice, p.majority "partyMajority"
        from votes v join members m using (mona_cd)
        join mv_party_roll_call p on p.roll_call_id = v.roll_call_id and p.party_id = v.party_id_at_vote
        join parties pt on pt.id = p.party_id
        where v.roll_call_id = any(${ids}::int[]) and v.choice in ('yea','nay') and p.majority is not null
          and pt.key <> '무소속' and v.choice::text <> p.majority
        order by v.roll_call_id, pt.name, m.name`
    : [];

  const promulgated = await sql<BriefingLaw[]>`
    select b.bill_id "billId", b.name "billName", b.promulgated_law_name "lawName",
      to_char(b.promulgated_at, 'YYYY-MM-DD') "promulgatedAt", b.promulgation_no "promulgationNo",
      (select rc.id from roll_calls rc where rc.bill_id = b.bill_id order by rc.id limit 1) "rollCallId"
    from bills b where b.promulgated_at between ${from} and ${to}
    order by b.promulgated_at, b.name`;

  const boycottCount = new Map<string, number>();
  for (const v of votes) for (const p of v.boycottParties) boycottCount.set(p, (boycottCount.get(p) ?? 0) + 1);

  const n = votes.length;
  const passed = votes.filter((v) => v.result?.endsWith("가결")).length;
  const contested = contestedIds.length;
  return {
    week,
    from,
    to,
    generatedAt: new Date().toISOString(),
    plenaryDays: [...new Set(votes.map((v) => v.date))],
    summary: {
      rollCalls: n,
      passed,
      rejected: votes.filter((v) => v.result === "부결").length,
      contested,
      partySplit: votes.filter((v) => v.contested.includes("party_split")).length,
      boycottRollCalls: votes.filter((v) => v.boycottParties.length).length,
      deviations: votes.reduce((s, v) => s + v.deviations, 0),
      passedPct: pct1(passed, n),
      contestedPct: pct1(contested, n),
    },
    votes: votes.map((v) => ({ ...v })),
    partyVotes: partyVotes.map((p) => ({ ...p })),
    deviators: deviators.map((d) => ({ ...d })),
    boycotts: [...boycottCount].map(([partyName, rollCalls]) => ({ partyName, rollCalls })).sort((a, b) => b.rollCalls - a.rollCalls),
    promulgated: promulgated.map((p) => ({ ...p })),
  };
}
