import { describe, expect, it } from "vitest";
import { hemicycleSeats } from "./seat-layout";

describe("hemicycleSeats", () => {
  it.each([1, 3, 50, 299, 300])("좌석 수 %i개를 정확히 만든다", (n) => {
    expect(hemicycleSeats(n)).toHaveLength(n);
  });

  it("모든 좌석이 반원 위쪽 영역 안에 있다", () => {
    for (const s of hemicycleSeats(300, { width: 400 })) {
      expect(s.y).toBeLessThanOrEqual(200 + 1e-9);
      expect(s.x).toBeGreaterThanOrEqual(0);
      expect(s.x).toBeLessThanOrEqual(400);
    }
  });

  it("왼쪽에서 오른쪽 순서로 정렬된다", () => {
    const seats = hemicycleSeats(300);
    expect(seats[0].x).toBeLessThan(seats[seats.length - 1].x);
  });

  it("0석이면 빈 배열", () => {
    expect(hemicycleSeats(0)).toEqual([]);
  });
});
