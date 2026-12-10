/**
 * 분할점 순수 함수. 패키지 분류 집계와의 DB 대조는 API로 옮겼다(apps/api/test/cutline.e2e-spec.ts).
 */
import { describe, expect, it } from "vitest";
import { cutAtEdge, cutAtEdge2, cutView, cutView2, predictsYea, predictsYea2, splitsDim2 } from "./cutline";

describe("cutline 순수 함수", () => {
  it("확산이 양수면 분할점 왼쪽이 찬성 예측", () => {
    const c = { m1: 0.1, s1: 0.5 };
    expect(predictsYea(c, 0)).toBe(true);
    expect(predictsYea(c, 0.2)).toBe(false);
    expect(cutView(c)).toEqual({ x: 0.1, yeaLeft: true });
  });
  it("확산이 음수면 오른쪽이 찬성 예측", () => {
    const c = { m1: -0.3, s1: -0.2 };
    expect(predictsYea(c, 0)).toBe(true);
    expect(cutView(c)).toEqual({ x: -0.3, yeaLeft: false });
  });
  it("분할점이 지도 끝이면 끝의 의원도 찬성으로 예측하고 화면에 긋지 않는다", () => {
    const c = { m1: 1, s1: 0.3 };
    expect(predictsYea(c, 1)).toBe(true);
    expect(cutAtEdge(c)).toBe(true);
    expect(cutView(c)).toBeNull();
  });
  it("2차원: 법선 쪽이 반대 예측이고, 세로 가중치를 제곱해 반영한다", () => {
    // 가로로 가르는 분할선(x = 0.2), 왼쪽이 찬성
    const c = { m1: 0.2, s1: 0.5, m2: 0, s2: 0, wr: 1 };
    expect(predictsYea2(c, 0, 0.5)).toBe(true);
    expect(predictsYea2(c, 0.4, -0.5)).toBe(false);
    expect(splitsDim2(c)).toBe(false);
    // 세로로 가르는 분할선(y = −0.1), 위쪽이 찬성
    const v = { m1: 0, s1: 0.1, m2: -0.1, s2: -0.8, wr: 0.9 };
    expect(predictsYea2(v, 0, 0.3)).toBe(true);
    expect(splitsDim2(v)).toBe(true);
  });
  it("2차원 분할선은 단위원 안에서 끝점을 갖고, 원 밖이면 긋지 않는다", () => {
    const c = { m1: 0.2, s1: 0.5, m2: 0, s2: 0, wr: 1 };
    const view = cutView2(c)!;
    for (const [x, y] of [view.a, view.b]) expect(Math.hypot(x, y)).toBeCloseTo(1, 6);
    expect(view.a[0]).toBeCloseTo(0.2, 6);
    expect(view.yea).toEqual([-1, -0]);
    expect(cutAtEdge2({ m1: 1, s1: 0.3, m2: 0, s2: 0, wr: 1 })).toBe(true);
    expect(cutView2({ m1: 1, s1: 0.3, m2: 0, s2: 0, wr: 1 })).toBeNull();
  });
});

