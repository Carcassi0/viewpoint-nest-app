/** 표결 지도 화면 조립용 순수 함수 (서버 컴포넌트에서 쓴다) */
import type { VoteMapLegendItem, VoteMapMarker } from "@/components/charts/VoteMap";

type Pt = { partyId: number | null; partyName: string; color: string; logo: string | null; x: number; y?: number | null };

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** 정당별 좌표 중앙값 (무소속 제외, 의원 minMembers명 이상). 2차원이면 세로도 따로 중앙값을 잰다 */
export function partyMedians(points: Pt[], minMembers = 3): VoteMapMarker[] {
  // 이름이 같은 다른 정당(국민의당 2016·2020 등)이 섞이지 않도록 정당 ID로 묶는다
  const groups = new Map<number, Pt[]>();
  for (const p of points) {
    if (p.partyName === "무소속" || p.partyId === null) continue;
    groups.set(p.partyId, [...(groups.get(p.partyId) ?? []), p]);
  }
  return [...groups.values()]
    .filter((ps) => ps.length >= minMembers)
    .sort((a, b) => b.length - a.length)
    .map((ps) => ({
      label: ps[0].partyName,
      color: ps[0].color,
      x: median(ps.map((p) => p.x)),
      ...(ps.every((p) => p.y != null) ? { y: median(ps.map((p) => p.y!)) } : {}),
      party: { name: ps[0].partyName, color: ps[0].color, logo: ps[0].logo },
    }));
}

/** 범례용 정당 목록 (의원 수 순) */
export function partyLegend(points: Pt[]): VoteMapLegendItem[] {
  const counts = new Map<string, { p: Pt; n: number }>();
  for (const p of points) {
    const key = `${p.partyId ?? p.partyName}`;
    counts.set(key, { p: counts.get(key)?.p ?? p, n: (counts.get(key)?.n ?? 0) + 1 });
  }
  return [...counts.values()]
    .sort((a, b) => b.n - a.n)
    .map(({ p, n }) => ({
      label: `${p.partyName} ${n}`,
      fill: p.color,
      party: { name: p.partyName, color: p.color, logo: p.logo },
      note: String(n),
    }));
}

export const MUTED_FILL = "var(--seed-color-palette-gray-500)";

/** 전체 표결 지도 링크. 지금 고른 지도 설정을 이어 간다 */
export function mapHref(age: number, o: { dims: 1 | 2; boycottNay: boolean }): string {
  return `/map?age=${age}${o.dims === 2 ? "&dim=2" : ""}${o.boycottNay ? "&boycott=nay" : ""}`;
}
