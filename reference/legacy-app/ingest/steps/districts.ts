/**
 * 지역구 찾기 대응표 적재: data/district/districts.json → districts, dongs, dong_districts
 * 대응표 생성은 `npm run ingest:district` (ingest/district/build.ts). 이 단계는 파일만 읽어 통째로 바꾼다.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { sql } from "../lib/db";
import type { DistrictsFile } from "../district/build";

export async function loadDistricts() {
  const file = JSON.parse(readFileSync(path.join(process.cwd(), "data", "district", "districts.json"), "utf8")) as DistrictsFile;
  const districtRows = Object.entries(file.ages).flatMap(([age, a]) =>
    a.districts.map((d) => ({ age: Number(age), district: d.district, label: d.label, sido: d.sido, aliases: d.aliases })),
  );
  const dongRows = file.dongs.map(({ code, sido, sigungu, emd }) => ({ code, sido, sigungu, emd }));
  const mapRows = file.dongs.flatMap((d) =>
    Object.entries(d.districts).flatMap(([age, list]) =>
      list.map((x) => ({ code: d.code, age: Number(age), district: x.district, share: x.share, partial: !!x.partial, approx: !!x.approx })),
    ),
  );

  await sql.begin(async (tx) => {
    await tx`delete from dong_districts`;
    await tx`delete from dongs`;
    await tx`delete from districts`;
    for (let i = 0; i < districtRows.length; i += 500) await tx`insert into districts ${tx(districtRows.slice(i, i + 500))}`;
    for (let i = 0; i < dongRows.length; i += 1000) await tx`insert into dongs ${tx(dongRows.slice(i, i + 1000))}`;
    for (let i = 0; i < mapRows.length; i += 1000) await tx`insert into dong_districts ${tx(mapRows.slice(i, i + 1000))}`;
  });

  // 의원 DB와 연결 확인: 대응표의 선거구(별칭 포함)가 member_terms에 있는지
  const [check] = await sql<{ missing: number }[]>`
    select count(*)::int missing from districts d
    where not exists (select 1 from member_terms mt where mt.age = d.age and (mt.district = d.district or mt.district = any(d.aliases)))`;
  console.log(
    `[districts] 선거구 ${districtRows.length} · 현재 행정동 ${dongRows.length} (${file.current}) · 대응 ${mapRows.length} · 의원 없는 선거구 ${check.missing}`,
  );
}
