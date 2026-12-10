import "server-only";
import { api, apiCache, ROUTES } from "@/lib/api";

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
  apiCache("days");
  return api<SitemapIds>(ROUTES.getSitemapIds());
}
