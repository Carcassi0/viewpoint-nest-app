import { PartyMark } from "@/components/party/PartyMark";
import { partyMedians } from "@/lib/map/view";
import type { MapPoint } from "@/lib/queries";
import styles from "./MapStrip.module.scss";

const W = 640;
const CELL = 8;
const R = 3.1;
const MAX_ROWS = 12;
const LABEL_W = 92;

/**
 * 홈용 표결 지도 미리보기. 의원 점을 가로 위치대로 쌓고, 큰 정당의 중앙값 위에 로고를 단다.
 * 가로 위치만 뜻이 있고 세로는 겹치지 않게 쌓은 것이다 (/map과 같은 규칙).
 */
export function MapStrip({ points }: { points: MapPoint[] }) {
  if (!points.length) return null;
  const xs = points.map((p) => p.x);
  const min = Math.min(...xs);
  const max = Math.max(...xs);
  const cols = Math.floor(W / CELL);
  const sx = (x: number) => CELL / 2 + ((x - min) / (max - min || 1)) * (W - CELL);
  const colOf = (x: number) => Math.min(cols - 1, Math.round((sx(x) - CELL / 2) / CELL));

  // 가까운 칸부터 채우고, 한 칸이 MAX_ROWS만큼 차면 옆 칸으로 넘긴다 (/map의 쌓기와 같은 방식)
  const filled = new Array<number>(cols).fill(0);
  const sorted = [...points].sort((a, b) => a.x - b.x);
  const dots = sorted.map((p) => {
    const c0 = colOf(p.x);
    let c = c0;
    for (let d = 0; d < cols; d++) {
      const right = c0 + d;
      const left = c0 - d;
      if (right < cols && filled[right] < MAX_ROWS) {
        c = right;
        break;
      }
      if (left >= 0 && filled[left] < MAX_ROWS) {
        c = left;
        break;
      }
    }
    return { p, cx: CELL / 2 + c * CELL, k: filled[c]++ };
  });
  const H = Math.max(...filled) * CELL + 4;

  // 의원 3명 이상인 정당 중 큰 순서로 4곳. 로고가 겹치면 한 줄 위로 올린다.
  const medians = partyMedians(points, 3).slice(0, 4);
  const rows: number[][] = [];
  const labels = medians
    .map((m) => ({ m, x: sx(m.x) }))
    .sort((a, b) => a.x - b.x)
    .map((l) => {
      let row = 0;
      while ((rows[row] ?? []).some((x) => Math.abs(x - l.x) < LABEL_W)) row++;
      (rows[row] ??= []).push(l.x);
      return { ...l, row };
    });
  const labelRows = Math.max(1, rows.length);
  const top = labelRows * 26 + 6;

  return (
    <div className={styles.wrap}>
      <div className={styles.labels} style={{ height: top }}>
        {labels.map(({ m, x, row }) => (
          <span key={m.label} className={styles.label} style={{ left: `clamp(${LABEL_W / 2}px, ${(x / W) * 100}%, calc(100% - ${LABEL_W / 2}px))`, bottom: row * 26 + 6 }}>
            <PartyMark name={m.party!.name} logo={m.party!.logo} color={m.party!.color} size="xs" />
          </span>
        ))}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className={styles.svg} role="img" aria-label={`표결 지도 미리보기: 의원 ${points.length}명`}>
        {labels.map(({ m, x }) => (
          <line key={m.label} x1={x} x2={x} y1={0} y2={H - 2} stroke={m.color} strokeWidth={1.5} opacity={0.6} />
        ))}
        {dots.map(({ p, cx, k }) => (
          <circle key={p.monaCd} cx={cx} cy={H - CELL / 2 - 2 - k * CELL} r={R} fill={p.color} />
        ))}
      </svg>
    </div>
  );
}
