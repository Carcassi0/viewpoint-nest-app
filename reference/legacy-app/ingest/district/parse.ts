/**
 * 선거구 구역표 파싱 (순수 함수).
 *
 * 입력 1: 위키백과 「대한민국의 국회의원 선거구 목록」 wikitext의 표
 *   === 서울특별시 ===
 *   | [[중구·성동구 갑]] || 성동구 마장동, 사근동, ...
 * 입력 2: 같은 시점의 전국 행정동 목록 (admdongkor, 통계청 SGIS 경계 기반)
 *   "경기도 수원시장안구 파장동"
 *
 * 구역 문장의 형식
 * - "종로구 전 지역", "중구, 강화군, 옹진군 전 지역"
 * - "수원시 장안구 율천동, 권선구 평동, 서둔동" (앞 단어로 시군구가 바뀌고 다음 항목들에 이어진다)
 * - 옛 판은 시군구 없이 "중곡제1동, ..."만 적기도 한다 → 선거구 이름에서 시군구를 추정
 */

export const SIDO_SHORT: Record<string, string> = {
  서울특별시: "서울",
  부산광역시: "부산",
  대구광역시: "대구",
  인천광역시: "인천",
  광주광역시: "광주",
  대전광역시: "대전",
  울산광역시: "울산",
  세종특별자치시: "세종",
  경기도: "경기",
  강원도: "강원",
  강원특별자치도: "강원",
  충청북도: "충북",
  충청남도: "충남",
  전라북도: "전북",
  전북특별자치도: "전북",
  전라남도: "전남",
  경상북도: "경북",
  경상남도: "경남",
  제주특별자치도: "제주",
  // 2026년 광주광역시·전라남도 통합. 의원 DB 선거구명이 약칭 없이 "전남광주통합특별시 서구갑" 형태라 전체 이름을 그대로 쓴다
  전남광주통합특별시: "전남광주통합특별시",
};

/** 통합된 시도: 통합 이름 → 통합 전 약칭들 */
export const MERGED_SIDO: Record<string, string[]> = {
  전남광주통합특별시: ["광주", "전남"],
};

/** 선거구명 키의 후보: 통합 전 시도 약칭으로 적힌 옛 선거구명("광주 광산구을")도 통합 이름 키로 맞춘다 */
export function memberDistrictKeys(district: string): string[] {
  const n = district.replace(/[\s·.ㆍ]/g, "");
  const keys = [n];
  for (const [merged, olds] of Object.entries(MERGED_SIDO)) {
    for (const old of olds) if (n.startsWith(old) && !n.startsWith(merged)) keys.push(merged + n.slice(old.length));
  }
  return keys;
}

export function sidoShort(name: string): string {
  const s = SIDO_SHORT[name.trim()];
  if (!s) throw new Error(`알 수 없는 시도: ${name}`);
  return s;
}

/** 읍면동·시군구 이름 비교용: 공백·가운뎃점·마침표·쉼표 제거 */
export function normPlace(s: string): string {
  // 행정동 목록은 "두류1,2동"처럼 쉼표를 쓰기도 한다. 숫자 앞 "제"는 samePlace에서 다룬다
  return s.replace(/[\s·.,ㆍ]/g, "");
}

/**
 * 같은 읍면동 이름인지. 법령식 "왕십리제2동"과 "왕십리2동"을 같게 보되, 이름에 원래 있는 "제"(홍제1동)는 지우지 않도록
 * 숫자 앞 "제"를 한쪽에서만 지워 비교한다.
 */
export function samePlace(a: string, b: string): boolean {
  const x = normPlace(a);
  const y = normPlace(b);
  const strip = (s: string) => s.replace(/제(?=\d)/, "");
  return x === y || strip(x) === y || x === strip(y);
}

/** 선거구 이름 비교용 키: "경기" + "동두천시양주시연천군갑" */
export function districtKey(sido: string, name: string): string {
  const n = name.replace(/[\s·.ㆍ]/g, "");
  return n.startsWith("세종특별자치시") ? n : sido + n;
}

export type WikiDistrictRow = { sido: string; name: string; areaText: string };

/** wikitext에서 시도 절(=== 시도 ===)과 표 행을 읽는다 */
export function parseWikiDistricts(wikitext: string): WikiDistrictRow[] {
  const rows: WikiDistrictRow[] = [];
  let sido: string | null = null;
  let open = false; // 직전 줄이 표 행(또는 그 이어지는 줄)이었는지
  for (const raw of wikitext.split("\n")) {
    const line = raw.trim();
    const h = line.match(/^===\s*([^=]+?)\s*===$/);
    if (h || line.startsWith("==")) {
      sido = h ? (SIDO_SHORT[h[1]] ?? null) : null;
      open = false;
      continue;
    }
    if (!sido) continue;
    // 칸 내용이 다음 줄로 이어지는 경우: 행 바로 다음의, 표 문법 기호로 시작하지 않는 줄은 그 행의 구역에 붙인다
    if (open && line && !/^[|!{=]/.test(line)) {
      const prev = rows.at(-1)!;
      prev.areaText = `${prev.areaText.replace(/,\s*$/, "")}, ${stripMarkup(line)}`.replace(/,\s*$/, "");
      continue;
    }
    open = false;
    if (!line.startsWith("|") || line.startsWith("|-") || line.startsWith("|}")) continue;
    const cells = line.replace(/^\|\s*/, "").split("||");
    if (cells.length < 2) continue;
    const name = linkLabel(cells[0]);
    const areaText = stripMarkup(cells.slice(1).join("||"));
    if (name && areaText) {
      rows.push({ sido, name, areaText });
      open = true;
    }
  }
  return rows;
}

function linkLabel(cell: string): string {
  const m = cell.match(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/);
  const label = m ? (m[2] ?? m[1]) : cell;
  // 링크 대상에만 있는 구분자 "(선거구)", "(1988년 선거구)" 등 제거
  return stripMarkup(label).replace(/\s*\([^)]*\)\s*$/, "").trim();
}

function stripMarkup(s: string): string {
  return s
    .replace(/<ref[^>]*\/>/g, "")
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/\{\{[^}]*\}\}/g, "")
    .replace(/\[\[(?:[^\]|]+\|)?([^\]]+)\]\]/g, "$1")
    .replace(/'''?/g, "")
    .trim();
}

/** 구역 한 조각: 시군구 전체(emd=null) 또는 특정 읍면동. partial: "봉담읍 일부"처럼 읍면동이 여러 선거구로 나뉨 */
export type Area = { sigungu: string; emd: string | null; partial?: boolean };

/**
 * 구역 문장을 시군구·읍면동 목록으로 바꾼다.
 * @param sigungus 그 시도의 시군구 이름 목록(행정동 목록 기준, 예: "수원시장안구", "종로구", "세종시")
 * @param districtName 시군구가 생략된 옛 표기를 해석할 때 쓰는 선거구 이름
 */
export function parseAreas(areaText: string, sigungus: string[], districtName: string): { areas: Area[]; errors: string[] } {
  const known = new Map(sigungus.map((s) => [normPlace(s), s]));
  const areas: Area[] = [];
  const errors: string[] = [];
  let current: string | null = inferSigungu(districtName, sigungus);
  let city: string | null = null; // "수원시" 같은 상위 시. 다음 조각의 "권선구"를 "수원시권선구"로 해석
  let pendingWhole: string[] = []; // "중구, 강화군, 옹진군 전 지역"의 앞쪽 시군구들

  const resolve = (word: string): string | null => {
    const w = normPlace(word);
    if (w === "세종특별자치시") return known.get("세종시") ?? null;
    if (known.has(w)) return known.get(w)!;
    if (city && known.has(normPlace(city + w))) return known.get(normPlace(city + w))!;
    return null;
  };
  const isCity = (word: string) => /시$/.test(word) && sigungus.some((s) => normPlace(s).startsWith(normPlace(word)) && normPlace(s) !== normPlace(word));

  for (const piece of areaText.split(/[,，]/).map((p) => p.trim()).filter(Boolean)) {
    let words = piece.split(/\s+/);
    const whole = /전\s*지역$/.test(piece);
    if (whole) words = piece.replace(/\s*전\s*지역$/, "").split(/\s+/).filter(Boolean);

    // 앞 단어에서 시군구를 읽는다: "수원시 장안구 ..." / "장안구 ..." / "종로구 ..."
    let i = 0;
    let set: string | null = null;
    while (i < words.length) {
      const two = i + 1 < words.length && isCity(words[i]) ? resolve(words[i] + words[i + 1]) : null;
      const found = two ?? resolve(words[i]);
      if (found) {
        // 일반구(수원시장안구)면 상위 시를 기억해 다음 조각의 "권선구"를 해석한다
        city = found.match(/^(.+?시)(?=.+구$)/)?.[1] ?? null;
        set = found;
        i += two ? 2 : 1;
        continue;
      }
      // "수원시 전 지역"처럼 상위 시 전체
      if (isCity(words[i]) && i === words.length - 1 && whole) {
        for (const s of sigungus.filter((s) => normPlace(s).startsWith(normPlace(words[i])))) areas.push({ sigungu: s, emd: null });
        set = "__done__";
        i += 1;
        continue;
      }
      // "성남시 서현1동"처럼 일반구를 빼고 상위 시만 적은 경우: 시는 건너뛰고 선거구 이름에서 추정한 시군구를 쓴다
      if (isCity(words[i]) && i < words.length - 1) {
        city = words[i];
        i += 1;
        continue;
      }
      break;
    }
    if (set === "__done__") continue;
    if (set) current = set;
    const rest = words.slice(i).join("");

    if (whole) {
      if (!set || rest) {
        errors.push(`전 지역 해석 실패: "${piece}"`);
        continue;
      }
      for (const s of pendingWhole) areas.push({ sigungu: s, emd: null });
      pendingWhole = [];
      areas.push({ sigungu: set, emd: null });
      continue;
    }
    if (set && !rest) {
      // 시군구 이름만 있는 조각: 뒤에 "전 지역"이 오거나, 그 자체로 시군구 전체
      pendingWhole.push(set);
      continue;
    }
    if (!current) {
      errors.push(`시군구를 알 수 없음: "${piece}"`);
      continue;
    }
    const part = rest.match(/^(.+?)\(?일부\)?$/);
    areas.push(part ? { sigungu: current, emd: part[1], partial: true } : { sigungu: current, emd: rest });
  }
  for (const s of pendingWhole) areas.push({ sigungu: s, emd: null });
  return { areas, errors };
}

/**
 * 선거구 이름에서 시군구 추정
 * "광진구 갑" → 광진구, "성남시 분당구 갑" → 성남시분당구, "세종특별자치시 갑" → 세종시, "수원시 갑" → null(일반구가 여럿)
 */
export function inferSigungu(districtName: string, sigungus: string[]): string | null {
  const words = districtName.split(/[\s·]/).filter(Boolean);
  const find = (name: string) => {
    const n = name === "세종특별자치시" ? "세종시" : normPlace(name);
    const hits = sigungus.filter((s) => normPlace(s) === n);
    return hits.length === 1 ? hits[0] : null;
  };
  return (words.length > 1 ? find(words[0] + words[1]) : null) ?? find(words[0]);
}

/** 행정동 전체 이름 "경기도 수원시장안구 파장동" → 시도 약칭·시군구·읍면동 */
export function splitAdmName(admNm: string): { sido: string; sigungu: string; emd: string } {
  const parts = admNm.trim().split(/\s+/);
  if (parts.length < 3) throw new Error(`행정동 이름 형식 오류: ${admNm}`);
  return { sido: sidoShort(parts[0]), sigungu: parts.slice(1, -1).join(""), emd: parts.at(-1)! };
}
