import "server-only";
import { cacheLife } from "next/cache";
import { sql } from "@/lib/db";

export type SitemapIds = {
  rollCalls: { id: number; date: string | null }[];
  bills: { billId: string; date: string | null }[];
  members: { monaCd: string }[];
  parties: { id: number }[];
  committees: { id: string }[];
};

/**
 * sitemap.xml에 넣을 상세 페이지 목록. 표결·의안은 표결일을 lastmod로 쓴다.
 * 데이터는 하루 한 번 늘어나므로 하루 캐시한다(운영 DB 서버가 작아서 자주 돌리지 않는다).
 */
export async function getSitemapIds(): Promise<SitemapIds> {
  "use cache";
  cacheLife("days");
  const [rollCalls, bills, members, parties, committees] = await Promise.all([
    sql<SitemapIds["rollCalls"]>`
      select id, to_char(coalesce((voted_at at time zone 'Asia/Seoul')::date, proc_date), 'YYYY-MM-DD') date
      from roll_calls order by id`,
    sql<SitemapIds["bills"]>`
      select rc.bill_id "billId",
        to_char(max(coalesce((rc.voted_at at time zone 'Asia/Seoul')::date, rc.proc_date)), 'YYYY-MM-DD') date
      from roll_calls rc group by rc.bill_id order by rc.bill_id`,
    sql<SitemapIds["members"]>`select distinct mona_cd "monaCd" from member_terms order by 1`,
    sql<SitemapIds["parties"]>`select distinct party_id id from mv_party_roll_call where party_id is not null order by 1`,
    sql<SitemapIds["committees"]>`select committee_id id from committees order by age desc, sort`,
  ]);
  const plain = <T>(rows: readonly T[]) => rows.map((r) => ({ ...r }));
  return {
    rollCalls: plain(rollCalls),
    bills: plain(bills),
    members: plain(members),
    parties: plain(parties),
    committees: plain(committees),
  };
}
