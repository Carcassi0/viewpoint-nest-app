/**
 * 의원 한 명의 임기 중 소속 정당 구간을 계산한다.
 *
 * 입력은 당선 정당, 개인 당적 변동 이벤트, 정당 단위 변화(당명 변경·합당)이다.
 * 날짜는 모두 'YYYY-MM-DD' 문자열이고, 구간은 [start, end) (end 미포함)이다.
 */

export const INDEPENDENT = "무소속";

export type PersonalEventKind =
  | "leave" // 탈당
  | "expel" // 제명·출당
  | "join" // 입당·복당·창당
  | "merge" // 합당 (개인 비고에 적힌 합당)
  | "reinstate" // 제명무효 가처분 인용 등: 제명 직전 정당으로 복귀
  | "seat-start" // 재보궐 당선·의원직 승계
  | "seat-end"; // 의원직 상실·사퇴·사망

export type PersonalEvent = {
  date: string;
  kind: PersonalEventKind;
  party?: string;
  raw?: string;
};

/** 정당 단위 변화: 당명 변경 또는 합당. 그 날짜에 from 소속이면 to로 바뀐다. */
export type PartyTransition = { date: string; from: string; to: string };

export type Interval = { party: string; start: string; end: string | null };

export type HistoryInput = {
  termStart: string;
  termEnd: string | null; // 임기 만료일 다음 날(미포함). 진행 중이면 null
  electedParty: string;
  events: PersonalEvent[];
  /** 당명 변경. 개인 비고에 적히지 않으므로 모든 소속 의원에게 적용한다. */
  renames: PartyTransition[];
  /** 합당 계보. 가처분 인용으로 옛 정당에 복귀할 때 그 정당의 이후 변화를 따라가는 데만 쓴다. */
  mergers?: PartyTransition[];
};

export type HistoryResult = {
  intervals: Interval[];
  seatStart: string;
  seatEnd: string | null;
  finalParty: string;
  warnings: string[];
};

type Step =
  | { date: string; order: 0; ev: PersonalEvent }
  | { date: string; order: 1; rename: PartyTransition };

/** party가 since 이후 at까지 겪은 당명 변경·합당을 따라가 최종 정당을 돌려준다. */
export function forwardParty(party: string, since: string, at: string, transitions: PartyTransition[]): string {
  let current = party;
  const sorted = [...transitions].sort((a, b) => a.date.localeCompare(b.date));
  for (const t of sorted) {
    if (t.date > since && t.date <= at && t.from === current) current = t.to;
  }
  return current;
}

export function computeHistory(input: HistoryInput): HistoryResult {
  const warnings: string[] = [];
  const seatStartEv = input.events.find((e) => e.kind === "seat-start");
  const seatEndEv = input.events.find((e) => e.kind === "seat-end");
  const seatStart = seatStartEv?.date ?? input.termStart;
  const seatEnd = seatEndEv?.date ?? input.termEnd;

  const steps: Step[] = [
    ...input.events.map((ev) => ({ date: ev.date, order: 0 as const, ev })),
    ...input.renames.map((rename) => ({ date: rename.date, order: 1 as const, rename })),
  ];
  // 같은 날에는 개인 이벤트를 먼저, 당명 변경을 나중에 적용한다. 개인 이벤트끼리는 원래 순서를 지킨다.
  steps.sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);

  const intervals: Interval[] = [];
  let current = input.electedParty;
  let currentStart = seatStart;
  let expelled: { party: string; date: string } | null = null;

  const switchTo = (party: string, date: string) => {
    if (party === current) return;
    if (date > currentStart) intervals.push({ party: current, start: currentStart, end: date });
    current = party;
    currentStart = date < seatStart ? seatStart : date;
  };

  for (const step of steps) {
    if (step.date < seatStart && step.order === 1) {
      // 임기 시작 전 당명 변경도 당선 정당 이름에는 반영한다(예: 보궐 당선 전 변경).
      if (step.rename.from === current) current = step.rename.to;
      continue;
    }
    if (seatEnd && step.date >= seatEnd) break;

    if (step.order === 1) {
      if (step.rename.from === current) switchTo(step.rename.to, step.date);
      continue;
    }

    const ev = step.ev;
    switch (ev.kind) {
      case "leave":
        if (ev.party && ev.party !== current) warnings.push(`${ev.date} ${ev.party} 탈당인데 당시 정당은 ${current}`);
        switchTo(INDEPENDENT, ev.date);
        break;
      case "expel":
        if (ev.party && ev.party !== current) warnings.push(`${ev.date} ${ev.party} 제명인데 당시 정당은 ${current}`);
        expelled = { party: current, date: ev.date };
        switchTo(INDEPENDENT, ev.date);
        break;
      case "join":
      case "merge":
        if (!ev.party) {
          warnings.push(`${ev.date} 정당 없는 ${ev.kind}`);
          break;
        }
        switchTo(ev.party, ev.date);
        break;
      case "reinstate":
        if (!expelled) {
          warnings.push(`${ev.date} 복귀할 제명 기록 없음`);
          break;
        }
        switchTo(
          forwardParty(expelled.party, expelled.date, ev.date, [...input.renames, ...(input.mergers ?? [])]),
          ev.date,
        );
        expelled = null;
        break;
      case "seat-start":
      case "seat-end":
        break;
    }
  }

  intervals.push({ party: current, start: currentStart, end: seatEnd });
  return { intervals, seatStart, seatEnd, finalParty: current, warnings };
}

/** 특정 날짜의 소속 정당. 구간 밖이면 null */
export function partyAt(intervals: Interval[], date: string): string | null {
  for (const it of intervals) {
    if (date >= it.start && (it.end === null || date < it.end)) return it.party;
  }
  return null;
}
