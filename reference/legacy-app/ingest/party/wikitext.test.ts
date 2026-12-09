import { describe, expect, it } from "vitest";
import { parseNoteItem } from "./wikitext";

describe("parseNoteItem", () => {
  it("정당 이름 안의 '합당'을 동사로 읽지 않는다", () => {
    expect(parseNoteItem("2020.2.17. 미래통합당 합당")).toMatchObject({ date: "2020-02-17", kind: "merge", party: "미래통합당" });
    expect(parseNoteItem("2020.3.27. 미래통합당 입당")).toMatchObject({ kind: "join", party: "미래통합당" });
  });
  it("정당 없는 이벤트", () => {
    expect(parseNoteItem("2018.6.13. 재보궐선거 당선")).toMatchObject({ kind: "seat-start", party: undefined });
    expect(parseNoteItem("2020.3.16. 제명무효 가처분 인용")).toMatchObject({ kind: "reinstate" });
    expect(parseNoteItem("2019.10.10. 의원직 상실")).toMatchObject({ kind: "seat-end" });
  });
  it("링크가 있는 정당 이름", () => {
    expect(parseNoteItem("2016.6.9. [[더불어민주당]] 탈당")).toMatchObject({ kind: "leave", party: "더불어민주당" });
  });
});
