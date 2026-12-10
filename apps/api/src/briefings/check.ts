/**
 * 브리핑 숫자 검증 (docs/plan-v2.md 8.1 4단계).
 * 본문 문장에 나온 모든 숫자가 data.json 안에 있어야 한다. 초안이 직접 계산하거나 지어낸 숫자를 잡는다.
 * 내장 컴포넌트가 그리는 숫자는 DB에서 바로 읽으므로 검사하지 않는다(태그는 지우고 본다).
 * 링크한 표결·의원 목록도 돌려준다. 그것이 DB에 있는지는 호출하는 쪽(브리핑 공개 검토, 7단계)이 확인한다.
 */

export type CheckResult = {
  /** data.json에 없는 숫자와 그 앞뒤 문맥 */
  unknown: { value: string; context: string }[];
  voteIds: number[];
  monaCds: string[];
};

const NUM_RE = /\d[\d,]*(?:\.\d+)?/g;

/** data.json의 모든 숫자. 문자열 안의 숫자(날짜, 안건명의 연도 등)도 포함한다. */
export function collectNumbers(
  data: unknown,
  out = new Set<string>(),
): Set<string> {
  if (typeof data === 'number') out.add(normalize(String(data)));
  else if (typeof data === 'string')
    for (const m of data.match(NUM_RE) ?? []) out.add(normalize(m));
  else if (Array.isArray(data)) for (const v of data) collectNumbers(v, out);
  else if (data && typeof data === 'object')
    for (const v of Object.values(data)) collectNumbers(v, out);
  return out;
}

/** 쉼표를 빼고, 앞의 0과 소수점 뒤 0을 정리한다: "1,918" → "1918", "09" → "9", "12.50" → "12.5" */
export function normalize(s: string): string {
  const n = Number(s.replace(/,/g, ''));
  return Number.isFinite(n) ? String(n) : s;
}

/** 문장만 남긴다: meta, import/export, 코드, JSX 태그(속성 포함), 링크 주소를 지운다. */
export function prose(mdx: string): string {
  return mdx
    .replace(/^export const meta = \{[\s\S]*?\n\};?/m, '')
    .replace(/^(import|export) .*$/gm, '')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`[^`]*`/g, '')
    .replace(/<\/?[A-Za-z][^>]*?\/?>/g, ' ')
    .replace(/\]\([^)]*\)/g, ']');
}

export function checkBriefing(mdx: string, data: unknown): CheckResult {
  const allowed = collectNumbers(data);
  const text = prose(mdx);
  const unknown: CheckResult['unknown'] = [];
  for (const m of text.matchAll(NUM_RE)) {
    const raw = m[0].replace(/,$/, '');
    if (allowed.has(normalize(raw))) continue;
    const at = m.index ?? 0;
    unknown.push({
      value: raw,
      context: text
        .slice(Math.max(0, at - 20), at + raw.length + 20)
        .replace(/\s+/g, ' ')
        .trim(),
    });
  }
  const voteIds = new Set<number>();
  const monaCds = new Set<string>();
  for (const m of mdx.matchAll(/\/votes\/(\d+)/g)) voteIds.add(Number(m[1]));
  for (const m of mdx.matchAll(/rollCall=\{(\d+)\}/g))
    voteIds.add(Number(m[1]));
  for (const m of mdx.matchAll(/\/members\/([A-Z0-9]{8})/g)) monaCds.add(m[1]);
  for (const m of mdx.matchAll(/mona="([A-Z0-9]{8})"/g)) monaCds.add(m[1]);
  return { unknown, voteIds: [...voteIds], monaCds: [...monaCds] };
}
