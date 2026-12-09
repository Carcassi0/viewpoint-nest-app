/**
 * 의원의 외부 소통 경로 (블로그·X·페이스북·유튜브·홈페이지)
 * - 국회의원 SNS정보(negnlnyvatsjwocar)와 국회의원 인적사항(nwvrqwxyaytdsfvhu)의 HOMEPAGE.
 * - 두 서비스 모두 현직 의원만 준다(2026-12-04 확인: 299명). 응답에 없는 의원의 기존 값은 그대로 둔다.
 */
import { mergeLinks } from "@/lib/member/links";
import { fetchAll } from "../lib/assembly-api";
import { sql } from "../lib/db";

const str = (v: string | number | null | undefined) => (v == null ? null : String(v));

export async function loadLinks() {
  const sns = await fetchAll("negnlnyvatsjwocar", {});
  const info = await fetchAll("nwvrqwxyaytdsfvhu", {});
  const raws = new Map<string, (string | null)[]>();
  for (const r of sns) raws.set(String(r.MONA_CD), [str(r.B_URL), str(r.T_URL), str(r.F_URL), str(r.Y_URL)]);
  for (const r of info) {
    const id = String(r.MONA_CD);
    raws.set(id, [...(raws.get(id) ?? []), str(r.HOMEPAGE)]);
  }
  let updated = 0;
  let withLinks = 0;
  for (const [id, values] of raws) {
    const links = mergeLinks(values);
    // drizzle가 연결의 json 변환기를 바꿔 두어 sql.json을 쓸 수 없다
    const res = await sql`update members set links = ${JSON.stringify(links)}::text::jsonb where mona_cd = ${id}`;
    updated += res.count;
    if (res.count && links.length) withLinks++;
  }
  console.log(`[links] API ${raws.size}명 · 갱신 ${updated}명 · 링크 있는 의원 ${withLinks}명`);
}
