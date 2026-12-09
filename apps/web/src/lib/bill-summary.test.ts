import { describe, expect, it } from "vitest";
import { parseBillSummary } from "./bill-summary";

describe("parseBillSummary", () => {
  it("제안이유·주요내용 절과 목록 항목을 나눈다", () => {
    const raw = "제안이유\n  첫 문단임.\n  둘째 문단임.\n\n주요내용\n가. 하나(안 제1조).\n나. 둘(안 제2조).";
    expect(parseBillSummary(raw)).toEqual([
      { title: "제안이유", paragraphs: [{ text: "첫 문단임.", item: false }, { text: "둘째 문단임.", item: false }] },
      {
        title: "주요내용",
        paragraphs: [
          { text: "가. 하나(안 제1조).", item: true },
          { text: "나. 둘(안 제2조).", item: true },
        ],
      },
    ]);
  });

  it("■ 기호가 붙은 제목과 빈 제목 절을 처리한다", () => {
    const raw = "■ 제안이유 및 주요내용\n\n  제안이유\n  내용임.\n\n참고사항\n  부수 법률안임.";
    const s = parseBillSummary(raw);
    expect(s.map((x) => x.title)).toEqual(["제안이유", "참고사항"]);
  });

  it("대안의 번호 붙은 제목을 인식한다", () => {
    const raw = "1. 대안의 제안경위\n  경위임.\n2. 대안의 제안이유\n  이유임.\n3. 대안의 주요내용\n가. 하나.\n부대의견\n  의견임.";
    expect(parseBillSummary(raw).map((x) => x.title)).toEqual(["대안의 제안경위", "대안의 제안이유", "대안의 주요내용", "부대의견"]);
  });

  it("제목 없는 원문은 제목 없는 한 절로 둔다", () => {
    expect(parseBillSummary("그냥 설명임.")).toEqual([{ title: null, paragraphs: [{ text: "그냥 설명임.", item: false }] }]);
  });

  it("깨진 ▒를 &로 되돌린다", () => {
    expect(parseBillSummary("R▒D 및 M▒A, Capture ▒ Storage")[0].paragraphs[0].text).toBe("R&D 및 M&A, Capture & Storage");
  });

  it("빈 값은 빈 배열", () => {
    expect(parseBillSummary(null)).toEqual([]);
    expect(parseBillSummary("  \n ")).toEqual([]);
  });
});
