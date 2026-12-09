/**
 * 반원 의석 배치 좌표 계산 (순수 함수).
 * 안쪽 줄부터 바깥 줄로, 각 줄의 호 길이에 비례해 좌석을 나눈 뒤
 * 전체 좌석을 각도(왼쪽→오른쪽) 순으로 정렬해 돌려준다. 정당별로 이어 칠하면 부채꼴 덩어리가 된다.
 */
export type Seat = { x: number; y: number; r: number };

export function hemicycleSeats(total: number, opts: { rows?: number; width?: number } = {}): Seat[] {
  if (total <= 0) return [];
  const width = opts.width ?? 400;
  const outer = width / 2;
  const rows = opts.rows ?? Math.max(3, Math.min(12, Math.round(Math.sqrt(total / 2.2))));
  const inner = outer * 0.38;
  const step = (outer - inner) / rows;
  const radii = Array.from({ length: rows }, (_, i) => inner + step * (i + 0.5));
  const arcSum = radii.reduce((a, r) => a + r, 0);

  // 줄별 좌석 수: 반지름 비례, 합계가 total이 되도록 큰 나머지 순으로 보정
  const raw = radii.map((r) => (total * r) / arcSum);
  const counts = raw.map(Math.floor);
  let left = total - counts.reduce((a, b) => a + b, 0);
  raw
    .map((v, i) => [v - Math.floor(v), i] as const)
    .sort((a, b) => b[0] - a[0])
    .forEach(([, i]) => {
      if (left > 0) {
        counts[i]++;
        left--;
      }
    });

  const seatR = Math.min(step * 0.42, (Math.PI * radii[rows - 1]) / Math.max(1, counts[rows - 1]) * 0.42);
  const seats: (Seat & { angle: number })[] = [];
  radii.forEach((r, i) => {
    const n = counts[i];
    for (let k = 0; k < n; k++) {
      const angle = n === 1 ? Math.PI / 2 : Math.PI - (Math.PI * k) / (n - 1);
      seats.push({ x: outer + r * Math.cos(angle), y: outer - r * Math.sin(angle), r: seatR, angle });
    }
  });
  // 왼쪽(각도 큰 쪽)부터, 같은 각도면 안쪽부터
  seats.sort((a, b) => b.angle - a.angle || Math.hypot(a.x - outer, a.y - outer) - Math.hypot(b.x - outer, b.y - outer));
  return seats.map(({ x, y, r }) => ({ x, y, r }));
}
