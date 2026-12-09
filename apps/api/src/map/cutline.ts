/**
 * (기존 앱 src/lib/map/cutline.ts에서 그대로 옮김. 웹도 같은 파일을 쓴다.)
 * W-NOMINATE 표결 분할점·분할선 (순수 함수)
 *
 * 표결 모수: 중간점 m, 확산 s. 찬성 효용과 반대 효용이 같아지는 곳이 분할점(1차원)·분할선(2차원)이다.
 * - 1차원: (x − m1)·s1 ≤ 0 쪽이 찬성 예측. 같을 때(분할점이 지도 끝 ±1에 붙고 의원도 끝에 있는 경우)는 찬성으로 본다.
 * - 2차원: 법선 n = (s1, s2·(w2/w1)²)이고 (p − m)·n ≤ 0 쪽이 찬성 예측. w는 모형의 차원 가중치.
 *   패키지의 plot.cutlines는 제곱 없이 w2/w1을 써서 분류와 어긋나므로 따르지 않는다(docs/plan-v2.md 4.4).
 * wnominate 패키지의 correctYea/wrongYea 집계와 맞춰 확인했다(cutline.test.ts).
 */

export type Cut = { m1: number; s1: number };
export type Cut2 = Cut & { m2: number; s2: number; /** (w2/w1)² */ wr: number };

export function predictsYea(c: Cut, x: number): boolean {
  return (x - c.m1) * c.s1 <= 0;
}

export function predictsYea2(c: Cut2, x: number, y: number): boolean {
  return (x - c.m1) * c.s1 + (y - c.m2) * c.s2 * c.wr <= 0;
}

/** 분할점이 지도 끝에 붙어 모든 의원을 한쪽으로 예측하는지 */
export function cutAtEdge(c: Cut): boolean {
  return Math.abs(c.m1) >= 0.99;
}

/** 화면용: 분할점 좌표와 왼쪽이 찬성 예측인지 */
export function cutView(c: Cut): { x: number; yeaLeft: boolean } | null {
  if (cutAtEdge(c) || c.s1 === 0) return null;
  return { x: c.m1, yeaLeft: c.s1 > 0 };
}

/** 2차원 분할선의 단위 법선과 원점에서의 거리. 법선 쪽(+)이 반대 예측 */
function normal2(c: Cut2): { nx: number; ny: number; d: number } | null {
  const ax = c.s1;
  const ay = c.s2 * c.wr;
  const len = Math.hypot(ax, ay);
  if (len === 0) return null;
  const nx = ax / len;
  const ny = ay / len;
  return { nx, ny, d: c.m1 * nx + c.m2 * ny };
}

/** 2차원 분할선이 단위원 밖이라 모든 의원을 한쪽으로 예측하는지 */
export function cutAtEdge2(c: Cut2): boolean {
  const n = normal2(c);
  return !n || Math.abs(n.d) >= 0.99;
}

/** 2차원 분할선이 가로(1차원)보다 세로(2차원) 방향으로 의원을 가르는지 */
export function splitsDim2(c: Cut2): boolean {
  return Math.abs(c.s2 * c.wr) > Math.abs(c.s1);
}

/**
 * 화면용: 단위원 안에 그을 분할선의 두 끝점과 찬성 예측 쪽 방향(단위 벡터).
 * 지도 끝에 붙은 분할선은 null.
 */
export function cutView2(
  c: Cut2,
): { a: [number, number]; b: [number, number]; yea: [number, number] } | null {
  const n = normal2(c);
  if (!n || Math.abs(n.d) >= 0.99) return null;
  const h = Math.sqrt(1 - n.d * n.d);
  const fx = n.d * n.nx;
  const fy = n.d * n.ny;
  // 선 방향은 법선을 90° 돌린 것
  const dx = -n.ny;
  const dy = n.nx;
  return {
    a: [fx - h * dx, fy - h * dy],
    b: [fx + h * dx, fy + h * dy],
    yea: [-n.nx, -n.ny],
  };
}
