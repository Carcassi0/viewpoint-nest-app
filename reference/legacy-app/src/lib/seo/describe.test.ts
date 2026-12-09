import { describe, expect, it } from "vitest";
import { ieyo, krDate } from "./describe";
import { absoluteUrl, clip } from "./site";

describe("ieyo", () => {
  it("받침이 있으면 이에요", () => {
    expect(ieyo("가결")).toBe("가결이에요");
    expect(ieyo("「주택법 일부개정법률안」")).toBe("「주택법 일부개정법률안」이에요");
  });
  it("받침이 없으면 예요", () => {
    expect(ieyo("대안반영폐기")).toBe("대안반영폐기예요");
    expect(ieyo("「납북피해자 송환 촉구 결의」")).toBe("「납북피해자 송환 촉구 결의」예요");
  });
  it("괄호로 끝나면 괄호 안 마지막 글자를 본다", () => {
    expect(ieyo("「국회법 일부개정법률안(대안)」")).toBe("「국회법 일부개정법률안(대안)」이에요");
  });
});

describe("krDate", () => {
  it("문장용 날짜로 바꾼다", () => {
    expect(krDate("2026-03-05")).toBe("2026년 3월 5일");
  });
});

describe("clip", () => {
  it("짧은 글은 그대로, 긴 글은 …으로 끝낸다", () => {
    expect(clip("짧은 글")).toBe("짧은 글");
    const long = clip("가".repeat(200), 150);
    expect(long).toHaveLength(150);
    expect(long.endsWith("…")).toBe(true);
  });
});

describe("absoluteUrl", () => {
  it("대표 주소에 경로를 붙인다", () => {
    expect(absoluteUrl("/votes/1")).toMatch(/^https:\/\/[^/]+\/votes\/1$/);
  });
});
