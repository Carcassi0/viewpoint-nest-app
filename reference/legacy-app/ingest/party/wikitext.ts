/**
 * 위키백과 「대한민국 제N대 국회의원 목록」 위키텍스트 파서.
 * 각 의원 행에서 이름·선거구·당선시 정당·종료시 정당·비고(날짜별 당적 변동)를 뽑는다.
 */
import type { PartyTransition, PersonalEvent, PersonalEventKind } from "@/lib/party/history";

export type WikiMemberRow = {
  section: string; // 지역구 시·도 이름 또는 비례대표 정당
  isProportional: boolean;
  district: string | null; // 지역구 선거구 이름, 비례대표면 순번
  name: string;
  link: string;
  electedParty: string;
  endParty: string | null;
  events: PersonalEvent[];
  unparsedNotes: string[];
};

const PARTY_TEMPLATE = /\{\{정당색과 연결\|[^}]*?정당=([^}|]+?)\s*(?:\||\}\})/g;

/** 템플릿의 정당 키(예: 국민의당2016) → 표시 이름(국민의당) */
export function displayPartyName(key: string): string {
  return key.replace(/(19|20)\d{2}$/, "").trim();
}

function stripLinks(s: string): string {
  return s
    .replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, "$2")
    .replace(/\[\[([^\]]*)\]\]/g, "$1")
    .replace(/'''?/g, "")
    .trim();
}

function toIsoDate(y: string, m: string, d: string): string {
  return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
}

// 동사는 항목 끝에서만 찾는다. 정당 이름 안의 글자(예: 미래통'합당')를 동사로 읽지 않기 위해서.
const VERBS: [RegExp, PersonalEventKind][] = [
  [/제명\s*무효\s*가처분\s*인용$/, "reinstate"],
  [/(?:재보궐|보궐)\s*선거\s*당선$|의원직\s*승계$/, "seat-start"],
  [/의원직\s*상실$|의원직\s*사퇴$|(?:^|\s)사퇴$|(?:^|\s)사망$/, "seat-end"],
  [/(?:^|\s)탈당$/, "leave"],
  [/(?:^|\s)(?:제명|출당)$/, "expel"],
  [/(?:^|\s)(?:입당|복당|창당|합류)$/, "join"],
  [/(?:^|\s)합당$/, "merge"],
];

export function parseNoteItem(item: string): PersonalEvent | null {
  const m = item.match(/^(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})\.?\s*(.+)$/);
  if (!m) return null;
  const body = stripLinks(m[4]).replace(/\s+/g, " ").trim();
  for (const [re, kind] of VERBS) {
    const v = body.match(re);
    if (!v) continue;
    const party = body.slice(0, v.index).trim() || undefined;
    return { date: toIsoDate(m[1], m[2], m[3]), kind, party, raw: item };
  }
  return null;
}

/** 문서 위쪽 「정당명 변경사」 표 */
export function parseRenames(wikitext: string): PartyTransition[] {
  const start = wikitext.indexOf("정당명 변경사");
  if (start < 0) return [];
  const end = wikitext.indexOf("{{글 숨김 끝}}", start);
  const block = wikitext.slice(start, end);
  const out: PartyTransition[] = [];
  for (const row of block.split(/\n\|-/)) {
    const d = row.match(/(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일/);
    const parties = [...row.matchAll(PARTY_TEMPLATE)].map((x) => x[1].trim());
    if (d && parties.length >= 2) out.push({ date: toIsoDate(d[1], d[2], d[3]), from: parties[0], to: parties[1] });
  }
  return out;
}

export function parseMemberRows(wikitext: string): WikiMemberRow[] {
  const rows: WikiMemberRow[] = [];
  let top = "";
  let sub = "";
  // 「의석 변동」 이후는 요약 표라 제외
  const body = wikitext.split(/\n==\s*의석 변동\s*==/)[0];

  for (const chunk of body.split(/\n(?=={2,3}[^=])/)) {
    const h2 = chunk.match(/^==\s*([^=]+?)\s*==\s*$/m);
    const h3 = chunk.match(/^===\s*([^=]+?)\s*===\s*$/m);
    if (h2 && chunk.trimStart().startsWith("==") && !chunk.trimStart().startsWith("===")) {
      top = h2[1];
      sub = "";
    }
    if (h3) sub = h3[1];
    const isProportional = top.startsWith("비례대표");
    let lastDistrict: string | null = null;

    for (const rowText of chunk.split(/\n\|-/).slice(1)) {
      const lines = rowText.split("\n").filter((l) => l.startsWith("|") || l.startsWith("!"));
      const header = lines.find((l) => l.startsWith("!") && !/^!\s*(선거구|이름|순번|선수|비고|관할구역|colspan)/.test(l));
      if (header) lastDistrict = stripLinks(header.replace(/^!\s*(rowspan="?\d+"?\s*\|)?/, "")).replace(/''/g, "");

      const cells = lines.filter((l) => l.startsWith("|") && !l.startsWith("|}"));
      const nameCell = cells.find((l) => /\[\[[^\]]+\]\]/.test(l) && !l.includes("정당색과 연결") && !l.includes("글 숨김"));
      const parties = [...rowText.matchAll(PARTY_TEMPLATE)].map((x) => x[1].trim());
      if (!nameCell || parties.length === 0) continue;

      const link = nameCell.match(/\[\[([^\]|]+)/)![1].trim();
      const name = stripLinks(nameCell.replace(/^\|\s*/, "")).replace(/\s*\(.*\)$/, "");

      const noteText = rowText.match(/\{\{글 숨김\|\}\}((?:(?!\{\{글 숨김 끝).)*?\d{4}\.\d{1,2}\.\d{1,2}(?:(?!\{\{글 숨김 끝).)*)\{\{글 숨김 끝\}\}/s)?.[1] ?? "";
      const events: PersonalEvent[] = [];
      const unparsedNotes: string[] = [];
      for (const item of noteText.split(/<br\s*\/?>/).map((s) => s.trim()).filter(Boolean)) {
        const ev = parseNoteItem(item);
        if (ev) events.push(ev);
        else unparsedNotes.push(item);
      }

      rows.push({
        section: isProportional ? sub : `${top} / ${sub}`,
        isProportional,
        district: lastDistrict,
        name,
        link,
        electedParty: parties[0],
        endParty: parties[1] ?? null,
        events,
        unparsedNotes,
      });
    }
  }
  return rows;
}
