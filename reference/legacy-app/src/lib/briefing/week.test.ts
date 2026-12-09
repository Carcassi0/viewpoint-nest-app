import { describe, expect, it } from "vitest";
import { weekLabel, weekOf, weekRange, weeksBetween } from "./week";

describe("ISO 주", () => {
  it("날짜 → 주", () => {
    expect(weekOf("2026-11-20")).toBe("2026-W47");
    expect(weekOf("2026-11-16")).toBe("2026-W47"); // 월요일
    expect(weekOf("2026-11-22")).toBe("2026-W47"); // 일요일
    expect(weekOf("2026-11-23")).toBe("2026-W48");
    expect(weekOf("2021-01-03")).toBe("2020-W53"); // 연도 경계
    expect(weekOf("2024-12-30")).toBe("2025-W01");
  });
  it("주 → 월~일", () => {
    expect(weekRange("2026-W47")).toEqual({ from: "2026-11-16", to: "2026-11-22" });
    expect(weekRange("2020-W53")).toEqual({ from: "2020-12-28", to: "2021-01-03" });
    expect(() => weekRange("2026-47")).toThrow();
    expect(() => weekRange("2025-W53")).toThrow(); // 2025년은 52주 (2026년은 목요일 시작이라 53주)
  });
  it("주 목록과 표시", () => {
    expect(weeksBetween("2026-W45", "2026-W47")).toEqual(["2026-W47", "2026-W46", "2026-W45"]);
    expect(weekLabel("2026-W47")).toBe("2026년 11월 16일~22일");
    expect(weekLabel("2026-W44")).toBe("2026년 10월 26일~11월 1일");
  });
});
