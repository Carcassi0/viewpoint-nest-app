import { describe, expect, it } from "vitest";
import { computeHistory, INDEPENDENT, partyAt } from "./history";

const term20 = { termStart: "2016-05-30", termEnd: "2020-05-30" };
const renames20 = [{ date: "2017-02-13", from: "새누리당", to: "자유한국당" }];

describe("computeHistory", () => {
  it("변동이 없으면 당선 정당 하나의 구간", () => {
    const r = computeHistory({ ...term20, electedParty: "더불어민주당", events: [], renames: [] });
    expect(r.intervals).toEqual([{ party: "더불어민주당", start: "2016-05-30", end: "2020-05-30" }]);
  });

  it("탈당 후 복당 (정세균 20대)", () => {
    const r = computeHistory({
      ...term20,
      electedParty: "더불어민주당",
      events: [
        { date: "2016-06-09", kind: "leave", party: "더불어민주당" },
        { date: "2018-05-29", kind: "join", party: "더불어민주당" },
      ],
      renames: [],
    });
    expect(r.intervals.map((i) => i.party)).toEqual(["더불어민주당", INDEPENDENT, "더불어민주당"]);
    expect(partyAt(r.intervals, "2017-01-01")).toBe(INDEPENDENT);
    expect(r.warnings).toEqual([]);
  });

  it("당명 변경은 소속 의원에게 자동 적용", () => {
    const r = computeHistory({ ...term20, electedParty: "새누리당", events: [], renames: renames20 });
    expect(partyAt(r.intervals, "2017-02-12")).toBe("새누리당");
    expect(partyAt(r.intervals, "2017-02-13")).toBe("자유한국당");
  });

  it("탈당해서 무소속이면 당명 변경 영향 없음", () => {
    const r = computeHistory({
      ...term20,
      electedParty: "새누리당",
      events: [{ date: "2017-01-01", kind: "leave", party: "새누리당" }],
      renames: renames20,
    });
    expect(r.finalParty).toBe(INDEPENDENT);
  });

  it("제명무효 가처분 인용이면 제명 전 정당(이후 합당 반영)으로 복귀 (임재훈 20대)", () => {
    const r = computeHistory({
      ...term20,
      electedParty: "바른미래당",
      events: [
        { date: "2018-10-01", kind: "seat-start" },
        { date: "2020-02-18", kind: "expel", party: "바른미래당" },
        { date: "2020-02-24", kind: "join", party: "미래통합당" },
        { date: "2020-03-16", kind: "reinstate" },
      ],
      renames: [],
      mergers: [{ date: "2020-02-24", from: "바른미래당", to: "민생당" }],
    });
    expect(r.seatStart).toBe("2018-10-01");
    expect(partyAt(r.intervals, "2018-09-30")).toBeNull();
    expect(partyAt(r.intervals, "2020-03-01")).toBe("미래통합당");
    expect(r.finalParty).toBe("민생당");
  });

  it("의원직 상실 이후 이벤트는 무시하고 구간을 닫는다", () => {
    const r = computeHistory({
      ...term20,
      electedParty: "정의당",
      events: [
        { date: "2018-07-23", kind: "seat-end" },
        { date: "2019-01-01", kind: "join", party: "더불어민주당" },
      ],
      renames: [],
    });
    expect(r.intervals).toEqual([{ party: "정의당", start: "2016-05-30", end: "2018-07-23" }]);
  });

  it("같은 날 제명과 입당 (비례대표 위성정당 이동)", () => {
    const r = computeHistory({
      ...term20,
      electedParty: "새누리당",
      events: [
        { date: "2020-02-13", kind: "expel", party: "자유한국당" },
        { date: "2020-02-13", kind: "join", party: "미래한국당" },
        { date: "2020-05-29", kind: "merge", party: "미래통합당" },
      ],
      renames: renames20,
    });
    expect(partyAt(r.intervals, "2020-02-13")).toBe("미래한국당");
    expect(r.finalParty).toBe("미래통합당");
    expect(r.intervals.some((i) => i.party === INDEPENDENT)).toBe(false);
  });
});
