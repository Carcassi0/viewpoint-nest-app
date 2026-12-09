import { describe, expect, it } from "vitest";
import { districtKey, inferSigungu, normPlace, parseAreas, parseWikiDistricts, samePlace, splitAdmName } from "./parse";

const SEOUL = ["종로구", "중구", "성동구", "광진구"];
const GYEONGGI = ["수원시장안구", "수원시권선구", "수원시팔달구", "수원시영통구", "동두천시", "양주시", "연천군"];
const INCHEON = ["중구", "동구", "미추홀구", "강화군", "옹진군"];

describe("parseWikiDistricts", () => {
  it("시도 절과 링크 이름을 읽는다", () => {
    const rows = parseWikiDistricts(`=== 서울특별시 ===
{| class="wikitable"
|-
! 선거구명 !! 선거구역
|-
| [[종로구 (1988년 선거구)|종로구]] || 종로구 전 지역
|-
| [[중구·성동구 갑]] || 성동구 마장동, 사근동<ref>주석</ref>
|}
=== 강원특별자치도 ===
| [[춘천시·철원군·화천군·양구군 갑]] || 춘천시 신북읍`);
    expect(rows).toEqual([
      { sido: "서울", name: "종로구", areaText: "종로구 전 지역" },
      { sido: "서울", name: "중구·성동구 갑", areaText: "성동구 마장동, 사근동" },
      { sido: "강원", name: "춘천시·철원군·화천군·양구군 갑", areaText: "춘천시 신북읍" },
    ]);
  });

  it("여러 줄에 걸친 칸을 이어 붙인다", () => {
    const rows = parseWikiDistricts(`=== 전북특별자치도===
| [[군산시·김제시·부안군 갑]] || 군산시 옥구읍, 옥산면,
옥서면, 해신동,
구암동
|-
| [[군산시·김제시·부안군 을]] || 군산시 회현면
|}`);
    expect(rows.map((r) => r.areaText)).toEqual(["군산시 옥구읍, 옥산면, 옥서면, 해신동, 구암동", "군산시 회현면"]);
  });
});

describe("parseAreas", () => {
  it("시군구 전체", () => {
    expect(parseAreas("종로구 전 지역", SEOUL, "종로구").areas).toEqual([{ sigungu: "종로구", emd: null }]);
  });

  it("여러 시군구 전체", () => {
    expect(parseAreas("중구, 강화군, 옹진군 전 지역", INCHEON, "중구·강화군·옹진군").areas).toEqual([
      { sigungu: "중구", emd: null },
      { sigungu: "강화군", emd: null },
      { sigungu: "옹진군", emd: null },
    ]);
  });

  it("시군구 전체와 일부가 섞임", () => {
    expect(parseAreas("중구 전 지역, 성동구 금호1가동, 옥수동", SEOUL, "중구·성동구 을").areas).toEqual([
      { sigungu: "중구", emd: null },
      { sigungu: "성동구", emd: "금호1가동" },
      { sigungu: "성동구", emd: "옥수동" },
    ]);
  });

  it("일반구: 상위 시를 이어서 해석", () => {
    expect(parseAreas("수원시 장안구 율천동, 권선구 평동, 서둔동", GYEONGGI, "수원시 을").areas).toEqual([
      { sigungu: "수원시장안구", emd: "율천동" },
      { sigungu: "수원시권선구", emd: "평동" },
      { sigungu: "수원시권선구", emd: "서둔동" },
    ]);
    expect(parseAreas("수원시 팔달구 전 지역, 권선구 세류1동", GYEONGGI, "수원시 병").areas).toEqual([
      { sigungu: "수원시팔달구", emd: null },
      { sigungu: "수원시권선구", emd: "세류1동" },
    ]);
  });

  it("옛 표기: 시군구 없이 동만 → 선거구 이름에서 추정", () => {
    const r = parseAreas("중곡제1동, 능동", SEOUL, "광진구 갑");
    expect(r.errors).toEqual([]);
    expect(r.areas).toEqual([
      { sigungu: "광진구", emd: "중곡제1동" },
      { sigungu: "광진구", emd: "능동" },
    ]);
  });

  it("시군구를 알 수 없으면 오류로 남긴다", () => {
    expect(parseAreas("파장동", GYEONGGI, "수원시 갑").errors).toHaveLength(1);
  });

  it("일반구를 빼고 시만 적은 경우 → 선거구 이름의 일반구", () => {
    const r = parseAreas("성남시 서현1동, 이매1동", ["성남시분당구", "성남시수정구"], "성남시 분당구 갑");
    expect(r.errors).toEqual([]);
    expect(r.areas).toEqual([
      { sigungu: "성남시분당구", emd: "서현1동" },
      { sigungu: "성남시분당구", emd: "이매1동" },
    ]);
  });

  it("읍면동 일부", () => {
    expect(parseAreas("봉담읍 일부, 우정읍", ["화성시"], "화성시 갑").areas).toEqual([
      { sigungu: "화성시", emd: "봉담읍", partial: true },
      { sigungu: "화성시", emd: "우정읍" },
    ]);
  });

  it("세종: 시군구 생략", () => {
    expect(parseAreas("부강면", ["세종시"], "세종특별자치시 갑").areas).toEqual([{ sigungu: "세종시", emd: "부강면" }]);
  });

  it("세종특별자치시 표기", () => {
    expect(parseAreas("세종특별자치시 부강면, 금남면", ["세종시"], "세종특별자치시 갑").areas).toEqual([
      { sigungu: "세종시", emd: "부강면" },
      { sigungu: "세종시", emd: "금남면" },
    ]);
  });
});

describe("이름 정규화", () => {
  it("samePlace: 법령식 \"제N동\"", () => {
    expect(samePlace("왕십리제2동", "왕십리2동")).toBe(true);
    expect(samePlace("홍제제1동", "홍제1동")).toBe(true);
    expect(samePlace("제기동", "기동")).toBe(false);
  });
  it("normPlace", () => {
    expect(normPlace("금호2·3가동")).toBe("금호23가동");
    expect(normPlace("두류1,2동")).toBe(normPlace("두류1·2동"));
    expect(normPlace("왕십리·도선동")).toBe(normPlace("왕십리도선동"));
  });
  it("districtKey: 위키 이름과 의원 DB 선거구명을 같은 키로", () => {
    expect(districtKey("경기", "동두천시·양주시·연천군 갑")).toBe("경기동두천시양주시연천군갑");
    expect(districtKey("세종", "세종특별자치시 갑")).toBe("세종특별자치시갑");
  });
  it("inferSigungu", () => {
    expect(inferSigungu("광진구 갑", SEOUL)).toBe("광진구");
    expect(inferSigungu("수원시 갑", GYEONGGI)).toBeNull();
  });
  it("splitAdmName", () => {
    expect(splitAdmName("경기도 수원시장안구 파장동")).toEqual({ sido: "경기", sigungu: "수원시장안구", emd: "파장동" });
    expect(splitAdmName("강원특별자치도 춘천시 신북읍")).toEqual({ sido: "강원", sigungu: "춘천시", emd: "신북읍" });
  });
});
