/**
 * 지역구 찾기용 대응표: 현재 행정동 → 대수별 선거구
 *
 *   npm run ingest:district
 *
 * 방법 (docs/plan-v2.md 3.1)
 * 1. 선거구 구역: 한국어 위키백과 「대한민국의 국회의원 선거구 목록」(CC BY-SA 4.0)의 표.
 *    「공직선거법」 별표 2 「국회의원지역선거구구역표」를 옮긴 것이다. 대수별로 그 선거구가 유효하던 때의 판(revid)을 고정한다.
 * 2. 구역표의 읍면동 이름을 행정동 경계와 맞춘다. 구역표는 여러 시점의 행정동 이름이 섞여 있어(예: 21대 구역표의 부천시 대신동은
 *    2019년 광역동 개편 전 이름) 대수마다 후보 시점을 우선순위대로 두고, 이름마다 처음 맞는 시점의 경계를 쓴다.
 * 3. 사용자가 고르는 목록은 현재 행정동(CURRENT)이다. 현재 행정동과 구역표 경계가 겹치는 면적 비율로 대수별 선거구를 정한다.
 *    그래서 지금 사는 동 하나로 20~22대 선거구를 모두 찾는다.
 *    행정동 경계: vuski/admdongkor (CC BY 4.0, 원자료 통계청 SGIS 행정동 경계, 공공누리 제1유형)
 *
 * 검증: 모든 구역표 조각이 경계와 맞는지, 모든 현재 행정동이 대수마다 선거구를 받는지, 모든 선거구가 의원 DB와 연결되는지.
 * 원자료로 풀리지 않는 것은 data/district/corrections.json에 근거와 함께 적는다.
 * 위키 원문은 data/district/raw/, 경계 원본은 data/district/.cache/(용량이 커서 저장소 밖)에 두고, 있으면 다시 받지 않는다.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { area, bbox, centroid, distance, featureCollection, intersect } from "@turf/turf";
import type { BBox, Feature, MultiPolygon, Polygon } from "geojson";
import { sql } from "../lib/db";
import { districtKey, memberDistrictKeys, MERGED_SIDO, parseAreas, parseWikiDistricts, samePlace, splitAdmName } from "./parse";

const WIKI_TITLE = "대한민국의 국회의원 선거구 목록";
const WIKI_UA = "viewpoint-research/0.1 (non-commercial civic data project)";
const ADM_REPO = "vuski/admdongkor";

/** 사용자가 고르는 현재 행정동 판 */
export const CURRENT = "ver20261001";

/**
 * 대수별 출처. versions는 구역표 이름을 맞출 행정동 판의 우선순위(앞이 먼저).
 * 첫 판은 이름이 가장 많이 맞는 판이다(2026-12-05 측정: 20대 99.6%, 21대 99.0%, 22대 99.5%).
 * 나머지는 첫 판에 없는 이름(획정 직후 신설·개편 또는 옛 이름)을 찾기 위한 앞뒤 판이다.
 */
const SOURCES: Record<number, { wikiRevid: number; wikiDate: string; versions: string[] }> = {
  20: { wikiRevid: 24061783, wikiDate: "2019-04-18", versions: ["ver20160201", "ver20121210", "ver20171016", "ver20180724"] }, // 2018-07 판: 인천 남구 → 미추홀구 이름
  21: { wikiRevid: 33795720, wikiDate: "2022-12-15", versions: ["ver20200101", "ver20200401", "ver20191001", "ver20180724", "ver20160201", "ver20121210"] },
  22: { wikiRevid: 42479587, wikiDate: "2026-09-13", versions: ["ver20240101", "ver20240401", "ver20231001", "ver20230101", "ver20220101", "ver20200101"] },
};

/** 겹치는 면적이 현재 행정동의 이 비율 미만인 선거구는 버린다(경계 데이터 판 사이의 차이) */
const MIN_SHARE = 0.1;

const DIR = path.join(process.cwd(), "data", "district");
const RAW = path.join(DIR, "raw");
const CACHE = path.join(DIR, ".cache");

type Geom = Feature<Polygon | MultiPolygon>;
type Dong = { code: string; sido: string; sigungu: string; emd: string; geom: Geom; box: BBox };
/** 구역표 한 조각. primary: 처음 맞은 판의 경계, older: 다른 판의 같은 이름 경계(신설 동이 옛 동에서 떨어져 나온 경우 대비) */
type Piece = { district: string; partial: boolean; sigungu: string; primary: Dong[]; older: Dong[] };

type Corrections = Record<
  string,
  {
    /** 위키 표기 → 행정동 표기 (오기·옛 이름·시군구 착오). toSigungu가 있으면 시군구도 바꾼다 */
    rename?: { sido: string; sigungu: string; from: string; to: string; toSigungu?: string; note: string }[];
    /** 위키 표의 잘못된 구역 조각을 무시 (district: 의원 DB 선거구명, area: "시군구 읍면동" 또는 "시군구 전 지역") */
    ignore?: { district: string; area: string; note: string }[];
    /** 위키 선거구명("시도약칭 이름") → 의원 DB 선거구명 */
    memberDistrict?: { wiki: string; member: string; note: string }[];
  }
>;

export type DistrictsFile = {
  generatedAt: string;
  current: string;
  sources: Record<string, string>;
  ages: Record<string, { wiki: string; versions: string[]; districts: { district: string; label: string; sido: string; aliases: string[] }[] }>;
  /** 현재 행정동. districts[대수] = 그 대수 선거구들(대부분 1개). share: 겹치는 면적 비율, partial: 구역표가 이 읍면동을 나눠 적음 */
  dongs: {
    code: string;
    sido: string;
    sigungu: string;
    emd: string;
    districts: Record<string, { district: string; share: number; partial?: boolean; approx?: boolean }[]>;
  }[];
};

// ---------- 원자료 ----------

async function wikitext(revid: number): Promise<string> {
  const file = path.join(RAW, `wiki-${revid}.wikitext`);
  if (existsSync(file)) return readFileSync(file, "utf8");
  const qs = new URLSearchParams({ action: "parse", oldid: String(revid), prop: "wikitext", format: "json", formatversion: "2" });
  const res = await fetch(`https://ko.wikipedia.org/w/api.php?${qs}`, { headers: { "User-Agent": WIKI_UA } });
  const body = (await res.json()) as { parse?: { title: string; wikitext: string } };
  if (!body.parse || body.parse.title !== WIKI_TITLE) throw new Error(`위키백과 판을 가져오지 못했습니다: ${revid}`);
  writeFileSync(file, body.parse.wikitext);
  return body.parse.wikitext;
}

const versionCache = new Map<string, Dong[]>();

async function loadVersion(ver: string): Promise<Dong[]> {
  if (versionCache.has(ver)) return versionCache.get(ver)!;
  const file = path.join(CACHE, `${ver}.geojson`);
  if (!existsSync(file)) {
    const res0 = await fetch(`https://api.github.com/repos/${ADM_REPO}/contents/${ver}`, { headers: { "User-Agent": WIKI_UA } });
    const list = (await res0.json()) as { name: string }[];
    const name = list.find((x) => x.name.startsWith("HangJeongDong") && x.name.endsWith(".geojson"))?.name;
    if (!name) throw new Error(`행정동 경계 파일이 없습니다: ${ver}`);
    console.log(`   경계 받는 중: ${ver}/${name}`);
    const res = await fetch(`https://raw.githubusercontent.com/${ADM_REPO}/master/${ver}/${encodeURIComponent(name)}`);
    if (!res.ok) throw new Error(`행정동 경계를 받지 못했습니다: ${ver} ${res.status}`);
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  const geo = JSON.parse(readFileSync(file, "utf8")) as { features: (Geom & { properties: { adm_cd: string; adm_nm: string } })[] };
  const dongs = geo.features
    .filter((f) => f.geometry)
    .map((f) => ({ code: f.properties.adm_cd, ...splitAdmName(f.properties.adm_nm), geom: f as Geom, box: bbox(f) }));
  versionCache.set(ver, dongs);
  return dongs;
}

// ---------- 계산 ----------

const boxesOverlap = (a: BBox, b: BBox) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];

/** 구역표 한 대수를 "선거구 → 경계 조각들"로 만든다 */
async function lawPieces(age: number, fix: Corrections[string], memberRows: string[], problems: string[]) {
  const src = SOURCES[age];
  const rows = parseWikiDistricts(await wikitext(src.wikiRevid));

  // 위키 판이 통합 시도로 적혀 있으면(22대 광주·전남) 통합 전 행정동의 시도를 통합 이름으로 본다
  const wikiSidos = new Set(rows.map((r) => r.sido));
  const remap = new Map<string, string>();
  for (const [merged, olds] of Object.entries(MERGED_SIDO)) if (wikiSidos.has(merged)) olds.forEach((o) => remap.set(o, merged));
  const versions = await Promise.all(
    src.versions.map(async (v) => (await loadVersion(v)).map((d) => ({ ...d, sido: remap.get(d.sido) ?? d.sido }))),
  );
  const sigunguBySido = new Map<string, string[]>();
  for (const d of versions.flat()) {
    const list = sigunguBySido.get(d.sido) ?? [];
    if (!list.includes(d.sigungu)) list.push(d.sigungu);
    sigunguBySido.set(d.sido, list);
  }

  // 의원 DB 선거구명: 키 → 이름들 (같은 선거구가 시도 통합 전후 두 이름으로 있을 수 있다)
  const memberByKey = new Map<string, string[]>();
  for (const name of memberRows) for (const k of memberDistrictKeys(name)) memberByKey.set(k, [...(memberByKey.get(k) ?? []), name]);
  const override = new Map((fix.memberDistrict ?? []).map((m) => [m.wiki, m.member]));

  const districts: DistrictsFile["ages"][string]["districts"] = [];
  const pieces: Piece[] = [];
  const covered = new Set<string>();

  for (const row of rows) {
    const key = districtKey(row.sido, row.name);
    const forced = override.get(`${row.sido} ${row.name}`);
    const names = forced ? [forced] : (memberByKey.get(key) ?? []);
    if (!names.length) {
      problems.push(`의원 DB에 없는 선거구: ${row.sido} ${row.name}`);
      continue;
    }
    const member = names.find((n) => n.replace(/[\s·.ㆍ]/g, "") === key) ?? names[0];
    names.forEach((n) => covered.add(n));
    districts.push({ district: member, label: row.name, sido: row.sido, aliases: names.filter((n) => n !== member) });

    const { areas, errors } = parseAreas(row.areaText, sigunguBySido.get(row.sido) ?? [], row.name);
    errors.forEach((e) => problems.push(`${member}: ${e}`));
    for (const a of areas) {
      const label = `${a.sigungu} ${a.emd ?? "전 지역"}`;
      if ((fix.ignore ?? []).some((x) => x.district === member && x.area === label)) continue;
      const renamed = (fix.rename ?? []).find((r) => r.sido === row.sido && r.sigungu === a.sigungu && a.emd !== null && samePlace(r.from, a.emd));
      const emd = renamed ? renamed.to : a.emd;
      const sigungu = renamed?.toSigungu ?? a.sigungu;
      const matches = (d: Dong) => d.sido === row.sido && d.sigungu === sigungu && (emd === null || samePlace(d.emd, emd));
      // 우선순위가 높은 판부터 찾는다
      const idx = versions.findIndex((v) => v.some(matches));
      if (idx < 0) {
        problems.push(`${member}: 행정동 경계에 없음 "${label}"`);
        continue;
      }
      pieces.push({
        district: member,
        partial: !!a.partial,
        sigungu,
        primary: versions[idx].filter(matches),
        older: versions.flatMap((v, j) => (j === idx ? [] : v.filter(matches))),
      });
    }
  }
  for (const name of memberRows) if (!covered.has(name) && name !== "비례대표") problems.push(`구역표에 없는 의원 DB 선거구: ${name}`);
  return { districts, pieces };
}

type Share = { district: string; share: number; partial?: boolean; approx?: boolean };

/** 현재 행정동 하나가 각 선거구 경계와 겹치는 비율 */
function overlapShares(dong: Dong, dongArea: number, pieces: Piece[], which: "primary" | "older") {
  const shares = new Map<string, { share: number; partial: boolean; sigungus: Set<string> }>();
  for (const p of pieces) {
    for (const g of p[which]) {
      if (!boxesOverlap(dong.box, g.box)) continue;
      const inter = intersect(featureCollection([dong.geom, g.geom]));
      if (!inter) continue;
      const prev = shares.get(p.district) ?? { share: 0, partial: false, sigungus: new Set<string>() };
      prev.share += area(inter) / dongArea;
      prev.partial ||= p.partial;
      prev.sigungus.add(p.sigungu);
      shares.set(p.district, prev);
    }
  }
  return shares;
}

/**
 * 현재 행정동 → 선거구들
 * 1. 처음 맞은 판의 경계와 겹치는 면적
 * 2. 겹치는 곳이 거의 없으면(획정 뒤 옛 동에서 떨어져 나온 신설 동) 다른 판의 같은 이름 경계로 다시
 * 3. 그래도 없으면(매립지 등 옛 경계에 없던 땅) 같은 시군구에서 가장 가까운 조각의 선거구로 추정(approx)
 * 같은 시군구 이름의 선거구가 있으면 다른 시군구 선거구는 버린다: 하천 경계처럼 판마다 다르게 그린 가장자리에서 생기는 겹침이다.
 */
function assign(dong: Dong, dongArea: number, pieces: Piece[]): Share[] {
  let shares = overlapShares(dong, dongArea, pieces, "primary");
  const total = [...shares.values()].reduce((s, x) => s + x.share, 0);
  if (total < 0.5) {
    const older = overlapShares(dong, dongArea, pieces, "older");
    for (const [k, v] of older) if (!shares.has(k)) shares.set(k, v);
  }
  const sameSigungu = [...shares.entries()].filter(([, v]) => v.sigungus.has(dong.sigungu) && v.share >= MIN_SHARE);
  if (sameSigungu.length) shares = new Map(sameSigungu);
  const list: Share[] = [...shares.entries()]
    .filter(([, s]) => s.share >= MIN_SHARE)
    .sort((a, b) => b[1].share - a[1].share)
    .map(([district, s]) => ({ district, share: Math.round(Math.min(s.share, 1) * 100) / 100, ...(s.partial ? { partial: true } : {}) }));
  if (list.length) return list;

  // 3. 가장 가까운 조각 (현재 시군구가 구역표 시군구와 같거나 그 일반구인 경우만: "화성시만세구" ↔ "화성시")
  const c = centroid(dong.geom);
  let best: { district: string; km: number } | null = null;
  for (const p of pieces) {
    if (!(dong.sigungu === p.sigungu || dong.sigungu.startsWith(p.sigungu) || p.sigungu.startsWith(dong.sigungu))) continue;
    for (const g of p.primary) {
      const km = distance(c, centroid(g.geom));
      if (!best || km < best.km) best = { district: p.district, km };
    }
  }
  return best ? [{ district: best.district, share: 1, approx: true }] : [];
}

async function main() {
  mkdirSync(RAW, { recursive: true });
  mkdirSync(CACHE, { recursive: true });
  const corrFile = path.join(DIR, "corrections.json");
  const corrections: Corrections = existsSync(corrFile) ? JSON.parse(readFileSync(corrFile, "utf8")) : {};
  const current = await loadVersion(CURRENT);
  const currentArea = new Map(current.map((d) => [d.code, area(d.geom)]));

  const out: DistrictsFile = {
    generatedAt: new Date().toISOString().slice(0, 10),
    current: CURRENT,
    sources: {
      wiki: "한국어 위키백과 「대한민국의 국회의원 선거구 목록」 (CC BY-SA 4.0), 대수별 판은 ages[].wiki",
      admdong: `https://github.com/${ADM_REPO} (CC BY 4.0, 원자료 통계청 SGIS 행정동 경계, 공공누리 제1유형)`,
    },
    ages: {},
    dongs: current.map((d) => ({ code: d.code, sido: d.sido, sigungu: d.sigungu, emd: d.emd, districts: {} })),
  };
  let total = 0;
  const ages = Object.keys(SOURCES).map(Number).sort();

  for (const age of ages) {
    const problems: string[] = [];
    const memberRows = (
      await sql<{ district: string }[]>`
        select distinct district from member_terms where age = ${age} and elect_type = '지역구' and district is not null`
    ).map((r) => r.district);
    const { districts, pieces } = await lawPieces(age, corrections[String(age)] ?? {}, memberRows, problems);
    out.ages[age] = {
      wiki: `https://ko.wikipedia.org/w/index.php?oldid=${SOURCES[age].wikiRevid} (${SOURCES[age].wikiDate} 판)`,
      versions: SOURCES[age].versions,
      districts: districts.sort((a, b) => a.district.localeCompare(b.district, "ko")),
    };

    let split = 0;
    const notes: string[] = [];
    for (const [i, d] of current.entries()) {
      const list = assign(d, currentArea.get(d.code)!, pieces);
      out.dongs[i].districts[age] = list;
      const name = `${d.sido} ${d.sigungu} ${d.emd}`;
      if (!list.length) problems.push(`선거구가 없는 현재 행정동: ${name}`);
      else if (list[0].approx) notes.push(`가장 가까운 선거구로 추정: ${name} → ${list[0].district}`);
      else if (list.length > 1 && !list.every((x) => x.partial)) {
        split++;
        notes.push(`두 선거구에 걸친 현재 행정동: ${name} → ${list.map((x) => `${x.district} ${Math.round(x.share * 100)}%`).join(", ")}`);
      }
    }
    const used = new Set(out.dongs.flatMap((d) => d.districts[age].map((x) => x.district)));
    for (const x of districts) if (!used.has(x.district)) problems.push(`현재 행정동이 하나도 연결되지 않은 선거구: ${x.district}`);

    console.log(`[district ${age}대] 선거구 ${districts.length} (의원 DB ${memberRows.length}) · 구역 조각 ${pieces.length} · 걸친 행정동 ${split} · 문제 ${problems.length}`);
    problems.forEach((p) => console.log(`   ! ${p}`));
    notes.forEach((p) => console.log(`   · ${p}`));
    total += problems.length;
    // 뒤 대수에서 쓰지 않는 판은 메모리에서 내린다
    const later = new Set(ages.filter((a) => a > age).flatMap((a) => SOURCES[a].versions));
    for (const v of SOURCES[age].versions) if (!later.has(v)) versionCache.delete(v);
  }

  const head = JSON.stringify({ ...out, dongs: "__DONGS__" }, null, 1);
  const body = out.dongs.map((d) => JSON.stringify(d)).join(",\n");
  writeFileSync(path.join(DIR, "districts.json"), head.replace('"__DONGS__"', `[\n${body}\n]`) + "\n");
  console.log(`→ data/district/districts.json (현재 행정동 ${out.dongs.length}개, 문제 ${total}건)`);
  if (total) process.exitCode = 1;
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => sql.end());
