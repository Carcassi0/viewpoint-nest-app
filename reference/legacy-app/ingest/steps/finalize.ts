/**
 * 적재 후 처리
 * 1. 표결 당시 정당(votes.party_id_at_vote)을 소속 정당 구간으로 계산
 * 2. roll_calls의 불참 수를 실제 표로 채움
 * 3. API 집계(찬성·반대·기권)와 의원별 표 합계를 비교해 불일치를 보고
 */
import { sql } from "../lib/db";

export async function finalize(age: number) {
  const assigned = await sql`
    update votes v set party_id_at_vote = pm.party_id
    from roll_calls rc, party_memberships pm
    where v.roll_call_id = rc.id and rc.age = ${age}
      and pm.mona_cd = v.mona_cd and pm.age = rc.age
      and coalesce((rc.voted_at at time zone 'Asia/Seoul')::date, rc.proc_date) >= pm.start_date
      and (pm.end_date is null or coalesce((rc.voted_at at time zone 'Asia/Seoul')::date, rc.proc_date) < pm.end_date)`;

  // 사퇴일 당일 표결: 사퇴는 보통 그날 본회의에서 처리되어 그날 명단에는 남아 있다.
  // 위에서 정당을 못 찾은 표 중 그날 끝나는 구간이 있으면 그 정당으로 본다.
  // (당적 변경일은 다음 구간이 그날 시작하므로 위 단계에서 이미 배정되어 여기 오지 않는다.)
  await sql`
    update votes v set party_id_at_vote = pm.party_id
    from roll_calls rc, party_memberships pm
    where v.roll_call_id = rc.id and rc.age = ${age} and v.party_id_at_vote is null
      and pm.mona_cd = v.mona_cd and pm.age = rc.age
      and pm.end_date = coalesce((rc.voted_at at time zone 'Asia/Seoul')::date, rc.proc_date)`;

  // 지표 뷰 갱신 (순서 중요: 정당별 집계 → 표결 요약·의원 지표 → 집단 불참 → 갈린 표결)
  await sql`refresh materialized view mv_party_roll_call`;
  await sql`refresh materialized view mv_roll_call_summary`;
  await sql`refresh materialized view mv_member_stats`;
  await sql`refresh materialized view mv_party_boycott`;
  await sql`refresh materialized view mv_contested_roll_calls`;

  const [unassigned] = await sql<{ n: number }[]>`
    select count(*)::int n from votes v join roll_calls rc on rc.id = v.roll_call_id
    where rc.age = ${age} and v.party_id_at_vote is null`;

  await sql`
    update roll_calls rc set absent = c.absent
    from (select roll_call_id, count(*) filter (where choice = 'absent')::int absent from votes group by roll_call_id) c
    where c.roll_call_id = rc.id and rc.age = ${age}`;

  const mismatches = await sql<{ bill_id: string; name: string; api: string; counted: string }[]>`
    select rc.bill_id, b.name,
      concat_ws('/', rc.yea, rc.nay, rc.abstain) api,
      concat_ws('/', c.yea, c.nay, c.abstain) counted
    from roll_calls rc join bills b using (bill_id)
    join (select roll_call_id,
            count(*) filter (where choice = 'yea')::int yea,
            count(*) filter (where choice = 'nay')::int nay,
            count(*) filter (where choice = 'abstain')::int abstain
          from votes group by roll_call_id) c on c.roll_call_id = rc.id
    where rc.age = ${age} and (rc.yea, rc.nay, rc.abstain) is distinct from (c.yea, c.nay, c.abstain)`;

  const [stat] = await sql<{ roll_calls: number; with_votes: number; votes: number }[]>`
    select count(*)::int roll_calls,
      count(*) filter (where exists (select 1 from votes v where v.roll_call_id = rc.id))::int with_votes,
      (select count(*)::int from votes v join roll_calls r on r.id = v.roll_call_id where r.age = ${age}) votes
    from roll_calls rc where rc.age = ${age}`;

  console.log(
    `[finalize ${age}대] 표결 ${stat.roll_calls} (표 있음 ${stat.with_votes}) · 표 ${stat.votes} · 정당 배정 ${assigned.count} · 정당 미배정 ${unassigned.n} · 집계 불일치 ${mismatches.length}`,
  );
  const [flags] = await sql<{ boycotts: number; contested: number }[]>`
    select
      (select count(*)::int from mv_party_boycott where age = ${age} and is_boycott) boycotts,
      (select count(*)::int from mv_contested_roll_calls where age = ${age}) contested`;
  console.log(`   정당 집단 불참 ${flags.boycotts} (표결×정당) · 갈린 표결 ${flags.contested}`);
  mismatches.slice(0, 20).forEach((m) => console.log(`   - ${m.bill_id} ${m.name.slice(0, 30)}: API ${m.api} / 집계 ${m.counted}`));
  if (unassigned.n) {
    const sample = await sql`
      select m.name, v.mona_cd, rc.proc_date, count(*)::int n from votes v
      join roll_calls rc on rc.id = v.roll_call_id join members m using (mona_cd)
      where rc.age = ${age} and v.party_id_at_vote is null
      group by 1, 2, 3 order by n desc limit 10`;
    sample.forEach((r) => console.log(`   ? 정당 미배정: ${r.name}(${r.mona_cd}) ${r.proc_date}`));
  }
}
