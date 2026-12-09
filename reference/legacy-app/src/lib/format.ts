import type { Choice } from "./queries";

export const CHOICE_LABEL: Record<Choice, string> = {
  yea: "찬성",
  nay: "반대",
  abstain: "기권",
  absent: "불참",
};

export function pct(v: number | null | undefined, digits = 1): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "–";
  return `${(v * 100).toFixed(digits)}%`;
}

export function num(v: number | null | undefined): string {
  return v === null || v === undefined ? "–" : v.toLocaleString("ko-KR");
}

export function parsePage(v: string | string[] | undefined): number {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isInteger(n) && n > 0 ? n : 1;
}

export function one(v: string | string[] | undefined): string | undefined {
  const s = Array.isArray(v) ? v[0] : v;
  return s && s.trim() ? s.trim() : undefined;
}
