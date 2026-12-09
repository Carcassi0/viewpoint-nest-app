/**
 * 표결 당시 정당 계산용 당적 이력 파일을 만든다.
 *
 *   npx tsx ingest/party/build.ts            # 20~22대
 *   npx tsx ingest/party/build.ts 22         # 특정 대수
 *
 * 출처: 한국어 위키백과 「대한민국 제N대 국회의원 목록」(CC BY-SA 4.0). 문서 판(revid)을 파일에 기록한다.
 * 의원 식별: 열린국회정보 역대 국회의원 인적사항(npffdutiapkzbfyvr)의 MONA_CD와 이름·선거구로 연결한다.
 * 검증: 계산한 최종 정당이 위키백과 「종료시 정당」과 같은지 비교해 리포트에 남긴다.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fetchAll, unitCd, type Row } from "../lib/assembly-api";
import {
  computeHistory,
  INDEPENDENT,
  partyAt,
  type PartyTransition,
  type PersonalEvent,
} from "@/lib/party/history";
import { displayPartyName, parseMemberRows, parseRenames, type WikiMemberRow } from "./wikitext";

const TERMS: Record<number, { start: string; end: string }> = {
  20: { start: "2016-05-30", end: "2020-05-30" },
  21: { start: "2020-05-30", end: "2024-05-30" },
  22: { start: "2024-05-30", end: "2028-05-30" },
};
const WIKI_UA = "viewpoint-research/0.1 (non-commercial civic data project)";
const OUT_DIR = path.join(process.cwd(), "data", "party");
const today = new Date().toISOString().slice(0, 10);

async function fetchWiki(title: string) {
  const qs = new URLSearchParams({ action: "parse", page: title, prop: "wikitext|revid", format: "json", formatversion: "2" });
  const res = await fetch(`https://ko.wikipedia.org/w/api.php?${qs}`, { headers: { "User-Agent": WIKI_UA } });
  const body = (await res.json()) as { parse?: { title: string; revid: number; wikitext: string }; error?: unknown };
  if (!body.parse) throw new Error(`위키백과 문서를 가져오지 못했습니다: ${title} ${JSON.stringify(body.error)}`);
  return body.parse;
}

const norm = (s: string | null | undefined) => (s ?? "").replace(/[\s·.,()\-]/g, "");

/** 메모 속 정당 이름(예: 국민의당)을 그 문서의 템플릿 키(예: 국민의당2016)로 맞춘다. */
function makePartyResolver(rows: WikiMemberRow[], renames: PartyTransition[]) {
  const keys = new Set<string>();
  for (const r of rows) {
    keys.add(r.electedParty);
    if (r.endParty) keys.add(r.endParty);
  }
  for (const t of renames) keys.add(t.from).add(t.to);
  const byDisplay = new Map<string, string[]>();
  for (const k of keys) byDisplay.set(displayPartyName(k), [...(byDisplay.get(displayPartyName(k)) ?? []), k]);

  return (name: string, date: string, warn: (m: string) => void): string => {
    if (keys.has(name)) return name;
    const cands = byDisplay.get(name) ?? [];
    if (cands.length === 1) return cands[0];
    if (cands.length > 1) {
      // 같은 이름 정당이 여럿이면
      // 1) 그 날짜 이전에 당명 변경으로 생긴 키 중 가장 최근 것 (예: 우리공화당2017 / 2020)
      // 2) 없으면 키 끝의 창당 연도가 그 날짜 연도 이하인 것 중 가장 최근 것 (예: 국민의당2016 / 2020)
      const dated = renames.filter((t) => cands.includes(t.to) && t.date <= date).sort((a, b) => b.date.localeCompare(a.date));
      const byYear = cands
        .map((k) => ({ k, y: Number(k.match(/(19|20)\d{2}$/)?.[0] ?? 0) }))
        .filter((c) => c.y <= Number(date.slice(0, 4)))
        .sort((a, b) => b.y - a.y);
      const pick = dated[0]?.to ?? byYear[0]?.k ?? cands.sort()[0];
      warn(`동명 정당 '${name}'(${date}) → ${pick}`);
      return pick;
    }
    return name; // 문서 표에 없는 정당(창당 직후 합당 등). 이름 그대로 키로 쓴다.
  };
}

function matchMember(row: WikiMemberRow, apiRows: Row[]): Row | null {
  const same = apiRows.filter((a) => norm(String(a.HG_NM)) === norm(row.name));
  if (same.length === 1) return same[0];
  if (same.length > 1 && row.district && !row.isProportional) {
    const d = norm(row.district);
    const hit = same.filter((a) => norm(String(a.ORIG_NM)).includes(d));
    if (hit.length === 1) return hit[0];
  }
  if (same.length > 1 && row.isProportional) {
    const hit = same.filter((a) => String(a.ELECT_GBN_NM ?? "").includes("비례"));
    if (hit.length === 1) return hit[0];
  }
  return null;
}

type Correction = { age: number; name: string; raw: string; date?: string; party?: string; drop?: boolean; note: string };
const CORRECTIONS: Correction[] = JSON.parse(readFileSync(path.join(OUT_DIR, "corrections.json"), "utf8")).corrections;

type WikiPage = Awaited<ReturnType<typeof fetchWiki>>;

async function buildAge(age: number, wiki: WikiPage, renames: PartyTransition[]) {
  const term = TERMS[age];
  const rows = parseMemberRows(wiki.wikitext);
  const resolve = makePartyResolver(rows, renames);
  // 역대 인적사항은 진행 중인 대수의 현직 의원을 빠뜨린다(22대는 퇴직자 22명만 옴). 현직 API와 합친다.
  const pastMembers = await fetchAll("npffdutiapkzbfyvr", { UNIT_CD: unitCd(age) });
  const seen = new Set(pastMembers.map((a) => String(a.MONA_CD)));
  const currentMembers =
    term.end > today ? (await fetchAll("nwvrqwxyaytdsfvhu", {})).filter((a) => !seen.has(String(a.MONA_CD))) : [];
  const apiMembers = [...pastMembers, ...currentMembers];

  const globalWarnings: string[] = [];
  const prepared = rows.map((row) => {
    const warnings: string[] = [];
    const warn = (m: string) => warnings.push(m);
    const events: (PersonalEvent & { correctedFrom?: string; correctionNote?: string })[] = [];
    let notSeatedYet = false;
    for (const original of row.events) {
      const fix = CORRECTIONS.find((c) => c.age === age && c.name === row.name && c.raw === original.raw);
      if (fix?.drop) continue;
      const ev = fix
        ? { ...original, date: fix.date ?? original.date, party: fix.party ?? original.party, correctedFrom: original.raw, correctionNote: fix.note }
        : original;
      if (ev.date > today) {
        warn(`미래 날짜 이벤트 제외: ${ev.raw}`);
        if (ev.kind === "seat-start") notSeatedYet = true;
        continue;
      }
      events.push(ev.party ? { ...ev, party: resolve(ev.party, ev.date, warn) } : ev);
    }
    events.sort((a, b) => a.date.localeCompare(b.date));
    return { row, events, warnings, notSeatedYet, api: matchMember(row, apiMembers) };
  });

  // 1차 계산으로 '합당' 이벤트의 이전 정당을 찾아 정당 단위 합당 계보를 만든다.
  const mergerCount = new Map<string, number>();
  for (const p of prepared) {
    const first = computeHistory({
      termStart: term.start,
      termEnd: term.end,
      electedParty: p.row.electedParty,
      events: p.events,
      renames,
    });
    for (const ev of p.events.filter((e) => e.kind === "merge" && e.party)) {
      const dayBefore = new Date(Date.parse(ev.date) - 86400000).toISOString().slice(0, 10);
      const from = partyAt(first.intervals, dayBefore) ?? p.row.electedParty;
      if (from !== ev.party && from !== INDEPENDENT) {
        const k = `${ev.date}|${from}|${ev.party}`;
        mergerCount.set(k, (mergerCount.get(k) ?? 0) + 1);
      }
    }
  }
  const mergers: PartyTransition[] = [...mergerCount.entries()]
    .map(([k, count]) => {
      const [date, from, to] = k.split("|");
      return { date, from, to, count };
    })
    .sort((a, b) => a.date.localeCompare(b.date));

  const members = prepared.map(({ row, events, warnings, notSeatedYet, api }) => {
    const h = computeHistory({
      termStart: term.start,
      termEnd: term.end,
      electedParty: row.electedParty,
      events,
      renames,
      mergers,
    });
    const endMatches = notSeatedYet || row.endParty === null || h.finalParty === row.endParty;
    if (!endMatches) warnings.push(`종료시 정당 불일치: 계산 ${h.finalParty} / 위키 ${row.endParty}`);
    return {
      monaCd: api ? String(api.MONA_CD) : null,
      name: row.name,
      wikiLink: row.link,
      district: row.district,
      isProportional: row.isProportional,
      section: row.section,
      electedParty: row.electedParty,
      endPartyWiki: row.endParty,
      events,
      intervals: notSeatedYet ? [] : h.intervals,
      seatStart: h.seatStart,
      seatEnd: h.seatEnd,
      warnings: [...warnings, ...h.warnings],
    };
  });

  const matched = new Set(members.map((m) => m.monaCd).filter(Boolean));
  const apiUnmatched = apiMembers.filter((a) => !matched.has(String(a.MONA_CD)));
  const wikiUnmatched = members.filter((m) => !m.monaCd);
  if (apiUnmatched.length) globalWarnings.push(`API 의원 중 위키백과와 연결 안 된 ${apiUnmatched.length}명`);

  const out = {
    age,
    generatedAt: new Date().toISOString(),
    source: {
      title: wiki.title,
      url: `https://ko.wikipedia.org/w/index.php?oldid=${wiki.revid}`,
      revid: wiki.revid,
      license: "CC BY-SA 4.0 (한국어 위키백과). 이 파일도 같은 조건으로 배포한다.",
    },
    term,
    renames,
    mergers,
    members,
    unmatched: {
      wiki: wikiUnmatched.map((m) => ({ name: m.name, district: m.district })),
      api: apiUnmatched.map((a) => ({ monaCd: a.MONA_CD, name: a.HG_NM, district: a.ORIG_NM })),
    },
    warnings: globalWarnings,
  };
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(path.join(OUT_DIR, `party-history-${age}.json`), JSON.stringify(out, null, 2) + "\n");

  const mismatches = members.filter((m) => m.warnings.some((w) => w.startsWith("종료시 정당 불일치")));
  const withWarnings = members.filter((m) => m.warnings.length);
  console.log(
    `[${age}대] 위키 ${rows.length}행 · API ${apiMembers.length}명 · 연결 ${matched.size} · 위키 미연결 ${wikiUnmatched.length} · API 미연결 ${apiUnmatched.length}`,
  );
  console.log(
    `       이벤트 ${members.reduce((a, m) => a + m.events.length, 0)} · 당명변경 ${renames.length} · 합당계보 ${mergers.length} · 종료시 정당 불일치 ${mismatches.length} · 경고 있는 의원 ${withWarnings.length}`,
  );
  for (const m of withWarnings.slice(0, 15)) console.log(`       - ${m.name}(${m.district}): ${m.warnings.join(" / ")}`);
  for (const m of wikiUnmatched) console.log(`       ? 위키 미연결: ${m.name} (${m.district})`);
  for (const a of apiUnmatched) console.log(`       ? API 미연결: ${a.HG_NM} (${a.ORIG_NM}) ${a.MONA_CD}`);
}

async function main() {
  const ages = process.argv.slice(2).map(Number).filter(Boolean);
  // 당명 변경은 대수를 넘어 적용해야 하므로(예: 21대 문서의 새진보연합→기본소득당이 22대 임기에도 영향) 세 문서를 모두 읽는다.
  const pages = new Map<number, WikiPage>();
  for (const age of Object.keys(TERMS).map(Number)) pages.set(age, await fetchWiki(`대한민국 제${age}대 국회의원 목록`));
  const renames = [...pages.values()]
    .flatMap((p) => parseRenames(p.wikitext))
    .filter((t, i, all) => all.findIndex((u) => u.date === t.date && u.from === t.from && u.to === t.to) === i)
    .sort((a, b) => a.date.localeCompare(b.date));
  for (const age of ages.length ? ages : [...pages.keys()]) await buildAge(age, pages.get(age)!, renames);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
