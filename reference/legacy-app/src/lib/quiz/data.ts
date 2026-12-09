import "server-only";
import { cacheLife } from "next/cache";
import { QUIZ_V1 } from "@content/quiz/v1";
import { sql } from "@/lib/db";
import type { QuizData, QuizItem, QuizMember, QuizParty } from "./compute";

const AGE = 22;
/** 정당 일치도에 넣는 정당: 문항 표결 당시 소속 의원이 이만큼 이상인 정당 */
const MIN_PARTY_MEMBERS = 3;

/**
 * 성향 테스트 데이터. 22대 현직 의원(임기가 끝나지 않은 의원)의 문항별 선택과 표결 당시 정당별 다수 의견.
 * 계산은 브라우저에서 하고, 이 데이터는 페이지에 그대로 실린다 (docs/plan-v2.md 6.2).
 */
export async function getQuizData(): Promise<QuizData> {
  "use cache";
  cacheLife("hours");
  const src = QUIZ_V1.items;
  const ids = src.map((i) => i.rollCall);

  const rcs = await sql<
    { id: number; billName: string; date: string; result: string | null; yea: number; nay: number; abstain: number; absent: number }[]
  >`
    select rc.id, b.name "billName", to_char(coalesce((rc.voted_at at time zone 'Asia/Seoul')::date, rc.proc_date), 'YYYY-MM-DD') date,
      rc.result, s.yea, s.nay, s.abstain, s.absent
    from roll_calls rc join bills b using (bill_id) join mv_roll_call_summary s on s.roll_call_id = rc.id
    where rc.id = any(${ids}::int[])`;

  const pvs = await sql<
    {
      rollCallId: number;
      partyId: number;
      members: number;
      majority: string | null;
      boycott: boolean;
      yea: number;
      nay: number;
      abstain: number;
      absent: number;
    }[]
  >`
    select p.roll_call_id "rollCallId", p.party_id "partyId", p.members, p.majority, coalesce(pb.is_boycott, false) boycott,
      p.yea, p.nay, p.abstain, p.absent
    from mv_party_roll_call p join parties pt on pt.id = p.party_id
    left join mv_party_boycott pb on pb.roll_call_id = p.roll_call_id and pb.party_id = p.party_id
    where p.roll_call_id = any(${ids}::int[]) and pt.key <> '무소속'`;

  const partyIds = [...new Set(pvs.filter((p) => p.members >= MIN_PARTY_MEMBERS).map((p) => p.partyId))];
  const parties = await sql<QuizParty[]>`
    select id, name, color, logo from parties where id = any(${partyIds}::int[])`;

  const members = await sql<(Omit<QuizMember, "choices"> & { votes: Record<string, string> | null })[]>`
    select m.mona_cd "monaCd", m.name, m.photo, t.district,
      (select pm.party_id from party_memberships pm where pm.mona_cd = m.mona_cd and pm.age = ${AGE}
        order by pm.start_date desc limit 1) "partyId",
      (select jsonb_object_agg(v.roll_call_id::text,
          case when v.choice = 'yea' then 'y' when v.choice = 'nay' then 'n' when v.choice = 'abstain' then 'a'
               when coalesce(pb.is_boycott, false) then 'b' else 'x' end)
        from votes v left join mv_party_boycott pb on pb.roll_call_id = v.roll_call_id and pb.party_id = v.party_id_at_vote
        where v.mona_cd = m.mona_cd and v.roll_call_id = any(${ids}::int[])) votes
    from member_terms t join members m using (mona_cd)
    where t.age = ${AGE} and (t.term_end is null or t.term_end >= current_date)
    order by m.name`;

  const byId = new Map(rcs.map((r) => [r.id, r]));
  const items: QuizItem[] = src.map((s) => {
    const rc = byId.get(s.rollCall);
    if (!rc) throw new Error(`성향 테스트 문항의 표결 ${s.rollCall}이 DB에 없어요`);
    return {
      ...s,
      ...rc,
      parties: pvs
        .filter((p) => p.rollCallId === s.rollCall && partyIds.includes(p.partyId))
        .map((p) => ({
          partyId: p.partyId,
          majority: p.majority === "yea" || p.majority === "nay" ? p.majority : null,
          boycott: p.boycott,
          yea: p.yea,
          nay: p.nay,
          abstain: p.abstain,
          absent: p.absent,
        })),
    };
  });

  // 정당은 마지막 문항 기준 의원 수 순서로
  const size = new Map(pvs.map((p) => [p.partyId, p.members]));
  return {
    version: QUIZ_V1.version,
    status: QUIZ_V1.status,
    items,
    parties: parties.map((p) => ({ ...p })).sort((a, b) => (size.get(b.id) ?? 0) - (size.get(a.id) ?? 0)),
    members: members.map(({ votes, ...m }) => ({ ...m, choices: ids.map((id) => votes?.[String(id)] ?? "-").join("") })),
  };
}
