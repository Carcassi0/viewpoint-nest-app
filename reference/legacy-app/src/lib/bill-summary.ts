/**
 * '제안이유 및 주요내용' 원문(BPMBILLSUMMARY.SUMMARY)을 화면용 구조로 나눈다.
 * 원문은 제목 줄(제안이유, 주요내용, 참고사항 …)과 들여쓴 본문 줄로 되어 있고,
 * 본문은 보통 한 줄이 한 문단이다. 항목 기호(가. 1) ① - 등)로 시작하는 줄은 목록 항목으로 표시한다.
 */
export type SummaryParagraph = { text: string; item: boolean };
export type SummarySection = { title: string | null; paragraphs: SummaryParagraph[] };

// 제목 본체. 앞의 '대안의'와 번호(1. / 가.)는 headingOf에서 떼고 본다.
const HEADING = /^(제안\s*이유(\s*(및|와)\s*주요\s*(내용|골자))?|주요\s*(내용|골자)|제안\s*경위|참고\s*사항|부대\s*의견|소수\s*의견)$/;
const ITEM = /^([가-하]\.|\(?[0-9]{1,2}[.)]|\([가-하]\)|[①-⑳]|[-·ㆍ•○◦□▪]\s)/;

function headingOf(line: string): string | null {
  let t = line
    .trim()
    .replace(/^[■□◆◇●○▶▷\-\s]+/, "")
    .replace(/^[[【〔(]\s*/, "")
    .replace(/\s*[\]】〕)]$/, "")
    .replace(/[:：]$/, "")
    .trim();
  t = t.replace(/^([0-9]{1,2}|[가-하])\.\s*/, ""); // '2. 제안이유', '가. 주요내용'
  const alt = /^대안의\s*/.test(t);
  t = t.replace(/^대안의\s*/, "");
  if (!HEADING.test(t)) return null;
  const norm = t
    .replace(/\s+/g, "")
    .replace("제안이유및주요", "제안이유 및 주요")
    .replace("제안이유와주요", "제안이유 및 주요")
    .replace("참고사항", "참고사항")
    .replace("부대의견", "부대의견")
    .replace("소수의견", "소수의견")
    .replace("제안경위", "제안경위");
  return alt ? `대안의 ${norm}` : norm;
}

export function parseBillSummary(raw: string | null | undefined): SummarySection[] {
  if (!raw) return [];
  const sections: SummarySection[] = [];
  let current: SummarySection = { title: null, paragraphs: [] };
  const push = () => {
    if (current.title || current.paragraphs.length) sections.push(current);
  };
  // 원문 변환 과정에서 '&'가 '▒'(U+2592)로 깨져 있다. 21·22대 48곳이 모두 R&D, M&A, C&C, 'Capture & Storage' 같은 '&'였다.
  const text = raw.replace(/\r\n?/g, "\n").replace(/▒/g, "&");
  for (const line of text.split("\n")) {
    const t = line.trim();
    if (!t) continue;
    const h = headingOf(t);
    if (h) {
      push();
      current = { title: h, paragraphs: [] };
      continue;
    }
    current.paragraphs.push({ text: t, item: ITEM.test(t) });
  }
  push();
  // 제목만 있고 본문이 없는 절(예: '제안이유 및 주요내용' 바로 뒤에 '제안이유'가 오는 경우)은 버린다
  return sections.filter((s) => s.paragraphs.length);
}

export function summaryLength(sections: SummarySection[]): number {
  return sections.reduce((a, s) => a + s.paragraphs.reduce((b, p) => b + p.text.length, 0), 0);
}
