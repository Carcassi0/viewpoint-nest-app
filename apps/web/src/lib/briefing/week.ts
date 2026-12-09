/**
 * ISO 주(월요일 시작) 계산. 브리핑 파일 이름과 주소에 `2026-W47` 형식을 쓴다.
 * 날짜는 모두 'YYYY-MM-DD' 문자열(한국 날짜)로 다룬다.
 */
export const WEEK_RE = /^(\d{4})-W(\d{2})$/;

function toDate(s: string) {
  return new Date(`${s}T00:00:00Z`);
}

function fmt(d: Date) {
  return d.toISOString().slice(0, 10);
}

export function addDays(day: string, n: number) {
  const d = toDate(day);
  d.setUTCDate(d.getUTCDate() + n);
  return fmt(d);
}

/** 날짜가 속한 ISO 주 */
export function weekOf(day: string): string {
  const d = toDate(day);
  const dow = d.getUTCDay() || 7; // 월=1 … 일=7
  d.setUTCDate(d.getUTCDate() + 4 - dow); // 그 주 목요일
  const year = d.getUTCFullYear();
  const jan1 = Date.UTC(year, 0, 1);
  const week = Math.floor((d.getTime() - jan1) / 86400000 / 7) + 1;
  return `${year}-W${String(week).padStart(2, "0")}`;
}

/** ISO 주의 월요일과 일요일 */
export function weekRange(week: string): { from: string; to: string } {
  const m = WEEK_RE.exec(week);
  if (!m) throw new Error(`주 형식이 잘못되었어요: ${week} (예: 2026-W47)`);
  const [year, n] = [Number(m[1]), Number(m[2])];
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const dow = jan4.getUTCDay() || 7;
  const monday = new Date(jan4);
  monday.setUTCDate(jan4.getUTCDate() - (dow - 1) + (n - 1) * 7);
  const from = fmt(monday);
  if (weekOf(from) !== week) throw new Error(`없는 주예요: ${week}`);
  return { from, to: addDays(from, 6) };
}

/** from 주부터 to 주까지(둘 다 포함), 최신 주가 먼저 */
export function weeksBetween(fromWeek: string, toWeek: string): string[] {
  const out: string[] = [];
  let day = weekRange(toWeek).from;
  const stop = weekRange(fromWeek).from;
  while (day >= stop) {
    out.push(weekOf(day));
    day = addDays(day, -7);
  }
  return out;
}

/** "2026년 11월 16일~22일" 같은 사람이 읽는 범위 */
export function weekLabel(week: string): string {
  const { from, to } = weekRange(week);
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  if (fy !== ty) return `${fy}년 ${fm}월 ${fd}일~${ty}년 ${tm}월 ${td}일`;
  if (fm !== tm) return `${fy}년 ${fm}월 ${fd}일~${tm}월 ${td}일`;
  return `${fy}년 ${fm}월 ${fd}일~${td}일`;
}
