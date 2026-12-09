import { describe, expect, it } from "vitest";
import { agreement, decodeResult, encodeResult, memberAgreement, memberResults, partyResults, type QuizData } from "./compute";

const item = (parties: QuizData["items"][number]["parties"]) => ({
  rollCall: 1,
  title: "",
  topic: "",
  statement: "",
  pro: "",
  con: "",
  billName: "",
  date: "",
  result: null,
  yea: 0,
  nay: 0,
  abstain: 0,
  absent: 0,
  parties,
});

describe("agreement", () => {
  it("건너뛴 문항과 찬반이 없는 쪽은 비교에서 뺀다", () => {
    expect(
      agreement([
        ["yea", "yea"],
        ["nay", "yea"],
        ["skip", "nay"],
        ["yea", null],
      ]),
    ).toEqual({ same: 1, compared: 2, pct: 50 });
  });
  it("비교할 문항이 없으면 pct는 null", () => {
    expect(agreement([["skip", "yea"]]).pct).toBeNull();
  });
});

describe("memberAgreement", () => {
  it("기권·불참·집단 불참·당시 의원 아님은 빼고 센다", () => {
    const m = { monaCd: "A", name: "가", partyId: 1, district: null, photo: null, choices: "ynaxb-" };
    expect(memberAgreement(["yea", "yea", "yea", "yea", "yea", "yea"], m)).toEqual({ same: 1, compared: 2, pct: 50 });
  });
});

describe("partyResults", () => {
  const data: QuizData = {
    version: 1,
    status: "draft",
    parties: [
      { id: 1, name: "가당", color: "#000", logo: null },
      { id: 2, name: "나당", color: "#fff", logo: null },
    ],
    members: [],
    items: [
      item([
        { partyId: 1, majority: "yea", boycott: false, yea: 1, nay: 0, abstain: 0, absent: 0 },
        { partyId: 2, majority: null, boycott: true, yea: 0, nay: 0, abstain: 0, absent: 9 },
      ]),
      item([
        { partyId: 1, majority: "nay", boycott: false, yea: 0, nay: 1, abstain: 0, absent: 0 },
        { partyId: 2, majority: "yea", boycott: false, yea: 1, nay: 0, abstain: 0, absent: 0 },
      ]),
    ],
  };
  it("집단 불참 문항은 비교에서 빼고 따로 센다", () => {
    const r = partyResults(["yea", "yea"], data);
    const b = r.find((p) => p.id === 2)!;
    expect(b).toMatchObject({ same: 1, compared: 1, pct: 100, boycotts: 1 });
    expect(r.find((p) => p.id === 1)).toMatchObject({ same: 1, compared: 2, pct: 50 });
  });
});

describe("memberResults", () => {
  it("비교 문항이 6개 미만이면 순위에서 뺀다", () => {
    const data = {
      version: 1,
      status: "draft",
      parties: [],
      items: [],
      members: [
        { monaCd: "A", name: "가", partyId: 1, district: null, photo: null, choices: "yyyyyy" },
        { monaCd: "B", name: "나", partyId: 1, district: null, photo: null, choices: "yyyyy-" },
      ],
    } as QuizData;
    expect(memberResults(Array(6).fill("yea"), data).map((m) => m.monaCd)).toEqual(["A"]);
  });
});

describe("결과 링크", () => {
  it("결과만 담고 되돌릴 수 있다", () => {
    const qs = encodeResult(
      [{ id: 3, name: "", color: "", logo: null, same: 3, compared: 4, pct: 75, boycotts: 0 }],
      [{ monaCd: "XYZ1", name: "", partyId: 3, district: null, photo: null, choices: "", same: 6, compared: 8, pct: 75 }],
      1,
    );
    expect(qs).toBe("v=1&p=3.75&m=XYZ1.75");
    expect(decodeResult(new URLSearchParams(qs))).toEqual({
      version: 1,
      parties: [{ id: 3, pct: 75 }],
      members: [{ monaCd: "XYZ1", pct: 75 }],
    });
  });
  it("범위를 벗어난 값은 버린다", () => {
    expect(decodeResult(new URLSearchParams("p=1.150_2.40")).parties).toEqual([{ id: 2, pct: 40 }]);
  });
});
