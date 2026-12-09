/**
 * 성향 테스트 계산 (docs/plan-v2.md 6.2). 브라우저에서만 돈다. 응답은 어디에도 보내지 않는다.
 *
 * - 의원 일치도 = 같은 쪽 ÷ (사용자와 의원 모두 찬반을 밝힌 문항 수). 기권·불참·집단 불참·당시 의원 아님은 빼고,
 *   비교 문항이 MIN_COMPARED개 미만이면 순위에서 뺀다.
 * - 정당 일치도는 표결 당시 정당의 다수 의견 기준. 집단 불참한 정당은 그 문항을 비교에서 빼고 따로 센다.
 */
export const MIN_COMPARED = 6;

export type Answer = "yea" | "nay" | "skip";
/** 의원 선택 한 글자: y 찬성, n 반대, a 기권, x 불참, b 정당 집단 불참, - 당시 의원 아님 */
export type MemberChoice = "y" | "n" | "a" | "x" | "b" | "-";

export type QuizParty = { id: number; name: string; color: string; logo: string | null };
export type PartyVote = {
  partyId: number;
  majority: "yea" | "nay" | null;
  boycott: boolean;
  yea: number;
  nay: number;
  abstain: number;
  absent: number;
};

export type QuizItem = {
  rollCall: number;
  title: string;
  topic: string;
  statement: string;
  pro: string;
  con: string;
  billName: string;
  date: string;
  result: string | null;
  yea: number;
  nay: number;
  abstain: number;
  absent: number;
  parties: PartyVote[];
};

export type QuizMember = {
  monaCd: string;
  name: string;
  partyId: number | null;
  district: string | null;
  photo: string | null;
  /** 문항 순서대로 한 글자씩 */
  choices: string;
};

export type QuizData = { version: number; status: "draft" | "published"; items: QuizItem[]; parties: QuizParty[]; members: QuizMember[] };

export type Agreement = { same: number; compared: number; pct: number | null };

export function agreement(pairs: [Answer, "yea" | "nay" | null][]): Agreement {
  let same = 0;
  let compared = 0;
  for (const [a, b] of pairs) {
    if (a === "skip" || b === null) continue;
    compared++;
    if (a === b) same++;
  }
  return { same, compared, pct: compared ? Math.round((same / compared) * 100) : null };
}

const CHOICE: Record<string, "yea" | "nay" | null> = { y: "yea", n: "nay" };

export function memberAgreement(answers: Answer[], m: QuizMember): Agreement {
  return agreement(answers.map((a, i) => [a, CHOICE[m.choices[i]] ?? null]));
}

export type PartyResult = QuizParty & Agreement & { boycotts: number };

export function partyResults(answers: Answer[], data: QuizData): PartyResult[] {
  return data.parties
    .map((p) => {
      let boycotts = 0;
      const pairs = answers.map((a, i): [Answer, "yea" | "nay" | null] => {
        const v = data.items[i].parties.find((x) => x.partyId === p.id);
        if (v?.boycott) boycotts++;
        return [a, v && !v.boycott ? v.majority : null];
      });
      return { ...p, ...agreement(pairs), boycotts };
    })
    .filter((p) => p.compared > 0)
    .sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1) || b.compared - a.compared);
}

export type MemberResult = QuizMember & Agreement;

export function memberResults(answers: Answer[], data: QuizData): MemberResult[] {
  return data.members
    .map((m) => ({ ...m, ...memberAgreement(answers, m) }))
    .filter((m) => m.compared >= MIN_COMPARED)
    .sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0) || b.compared - a.compared || a.name.localeCompare(b.name, "ko"));
}

/** 결과 링크: 결과(정당·의원 일치도)만 담고 개별 응답은 담지 않는다. p=정당ID.퍼센트_…, m=의원코드.퍼센트_… */
export function encodeResult(parties: PartyResult[], members: MemberResult[], version: number): string {
  const p = parties
    .filter((x) => x.pct !== null)
    .map((x) => `${x.id}.${x.pct}`)
    .join("_");
  const m = members
    .slice(0, 5)
    .map((x) => `${x.monaCd}.${x.pct}`)
    .join("_");
  return `v=${version}&p=${p}&m=${m}`;
}

export function decodeResult(params: URLSearchParams): {
  version: number;
  parties: { id: number; pct: number }[];
  members: { monaCd: string; pct: number }[];
} {
  const pairs = (s: string | null) =>
    (s ?? "")
      .split("_")
      .filter(Boolean)
      .map((x) => {
        const i = x.lastIndexOf(".");
        return [x.slice(0, i), Number(x.slice(i + 1))] as const;
      })
      .filter(([k, v]) => k && Number.isFinite(v) && v >= 0 && v <= 100);
  return {
    version: Number(params.get("v") ?? 1),
    parties: pairs(params.get("p"))
      .map(([id, pct]) => ({ id: Number(id), pct }))
      .filter((x) => Number.isInteger(x.id)),
    members: pairs(params.get("m")).map(([monaCd, pct]) => ({ monaCd, pct })),
  };
}
