/**
 * 기본 데이터: 대수, 정당, 정당 계보, 의원, 대수별 임기, 소속 정당 구간
 * 입력: 열린국회정보 의원 API + data/party/party-history-{age}.json
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fetchAll, unitCd, type Row } from "../lib/assembly-api";
import { sql } from "../lib/db";
import { DEFAULT_PARTY_COLOR, PARTY_COLORS } from "../party/colors";
import { displayPartyName } from "../party/wikitext";
import { INDEPENDENT, type Interval, type PartyTransition, type PersonalEvent } from "@/lib/party/history";

export const TERMS: Record<number, { start: string; end: string }> = {
  20: { start: "2016-05-30", end: "2020-05-30" },
  21: { start: "2020-05-30", end: "2024-05-30" },
  22: { start: "2024-05-30", end: "2028-05-30" },
};

type PartyHistoryFile = {
  age: number;
  source: { url: string; revid: number };
  renames: PartyTransition[];
  mergers: (PartyTransition & { count: number })[];
  members: {
    monaCd: string | null;
    name: string;
    electedParty: string;
    events: PersonalEvent[];
    intervals: Interval[];
    seatStart: string;
    seatEnd: string | null;
  }[];
};

export function readPartyHistory(age: number): PartyHistoryFile {
  return JSON.parse(readFileSync(path.join(process.cwd(), "data", "party", `party-history-${age}.json`), "utf8"));
}

const s = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));

export async function loadBase(ages: number[]) {
  const histories = ages.map(readPartyHistory);

  // 1. 대수
  for (const age of ages) {
    const t = TERMS[age];
    await sql`insert into assemblies (age, unit_cd, start_date, end_date)
      values (${age}, ${unitCd(age)}, ${t.start}, ${t.end})
      on conflict (age) do update set unit_cd = excluded.unit_cd, start_date = excluded.start_date, end_date = excluded.end_date`;
  }

  // 2. 정당: 당적 이력에 나오는 모든 키
  const keys = new Set<string>([INDEPENDENT]);
  for (const h of histories) {
    for (const t of [...h.renames, ...h.mergers]) keys.add(t.from).add(t.to);
    for (const m of h.members) {
      keys.add(m.electedParty);
      m.intervals.forEach((i) => keys.add(i.party));
      m.events.forEach((e) => e.party && keys.add(e.party));
    }
  }
  // 로고는 npm run ingest:logos가 만든 목록(data/party/logos.json)에서 가져온다. 없으면 화면에서 이름 글자로 대신한다.
  const logoFile = path.join(process.cwd(), "data/party/logos.json");
  const logos: Record<string, { logo: string }> = existsSync(logoFile) ? JSON.parse(readFileSync(logoFile, "utf8")).logos : {};
  const partyRows = [...keys].map((key) => {
    const name = displayPartyName(key);
    return { key, name, color: PARTY_COLORS[name] ?? DEFAULT_PARTY_COLOR, logo: logos[key]?.logo ?? null };
  });
  await sql`insert into parties ${sql(partyRows, "key", "name", "color", "logo")}
    on conflict (key) do update set name = excluded.name, color = excluded.color, logo = excluded.logo`;
  const partyId = new Map<string, number>(
    (await sql<{ id: number; key: string }[]>`select id, key from parties`).map((r) => [r.key, r.id]),
  );

  // 3. 정당 계보 (당명 변경 + 합당)
  const lineage = new Map<string, { from_party_id: number; to_party_id: number; date: string; kind: string; source_url: string }>();
  for (const h of histories) {
    for (const t of h.renames)
      lineage.set(`${t.date}|${t.from}|${t.to}`, { from_party_id: partyId.get(t.from)!, to_party_id: partyId.get(t.to)!, date: t.date, kind: "당명변경", source_url: h.source.url });
    for (const t of h.mergers)
      lineage.set(`${t.date}|${t.from}|${t.to}`, { from_party_id: partyId.get(t.from)!, to_party_id: partyId.get(t.to)!, date: t.date, kind: "합당", source_url: h.source.url });
  }
  if (lineage.size)
    await sql`insert into party_lineage ${sql([...lineage.values()])}
      on conflict (from_party_id, to_party_id, date) do update set kind = excluded.kind, source_url = excluded.source_url`;

  // 4. 의원 + 임기
  for (const h of histories) {
    const age = h.age;
    const past = await fetchAll("npffdutiapkzbfyvr", { UNIT_CD: unitCd(age) });
    const seen = new Set(past.map((r) => String(r.MONA_CD)));
    const current = TERMS[age].end > new Date().toISOString().slice(0, 10) ? (await fetchAll("nwvrqwxyaytdsfvhu", {})).filter((r) => !seen.has(String(r.MONA_CD))) : [];
    const api = new Map<string, Row>([...past, ...current].map((r) => [String(r.MONA_CD), r]));

    const memberRows = [...api.values()].map((r) => ({
      mona_cd: String(r.MONA_CD),
      name: String(r.HG_NM),
      name_hanja: s(r.HJ_NM),
      name_en: s(r.ENG_NM),
      birth_date: s(r.BTH_DATE),
      sex: s(r.SEX_GBN_NM),
    }));
    await sql`insert into members ${sql(memberRows)}
      on conflict (mona_cd) do update set name = excluded.name, name_hanja = excluded.name_hanja,
        name_en = excluded.name_en, birth_date = excluded.birth_date, sex = excluded.sex`;

    const termRows = h.members
      .filter((m) => m.monaCd && api.has(m.monaCd))
      .map((m) => {
        const r = api.get(m.monaCd!)!;
        return {
          mona_cd: m.monaCd!,
          age,
          district: s(r.ORIG_NM),
          elect_type: s(r.ELECT_GBN_NM),
          elected_party_id: partyId.get(m.electedParty) ?? null,
          reelection: s(r.REELE_GBN_NM),
          term_start: m.seatStart,
          term_end: m.seatEnd,
        };
      });
    await sql`insert into member_terms ${sql(termRows)}
      on conflict (mona_cd, age) do update set district = excluded.district, elect_type = excluded.elect_type,
        elected_party_id = excluded.elected_party_id, reelection = excluded.reelection,
        term_start = excluded.term_start, term_end = excluded.term_end`;

    // 5. 소속 정당 구간: 대수 단위로 지우고 다시 넣는다
    const pmRows = h.members
      .filter((m) => m.monaCd && api.has(m.monaCd))
      .flatMap((m) =>
        m.intervals.map((i) => ({
          mona_cd: m.monaCd!,
          age,
          party_id: partyId.get(i.party)!,
          start_date: i.start,
          end_date: i.end,
          source: "wikipedia",
          source_url: h.source.url,
        })),
      );
    await sql.begin(async (tx) => {
      await tx`delete from party_memberships where age = ${age}`;
      if (pmRows.length) await tx`insert into party_memberships ${tx(pmRows)}`;
    });

    console.log(`[base ${age}대] 의원 ${memberRows.length} · 임기 ${termRows.length} · 정당 구간 ${pmRows.length}`);
  }
  console.log(`[base] 정당 ${partyRows.length} · 계보 ${lineage.size}`);
}
