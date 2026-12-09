/**
 * 조회 비교 케이스. 기존 앱의 조회 함수 이름과 인자만 담는다(순수 데이터).
 * - 2단계: capture.test.ts가 기존 함수로 실행해 snapshots/<id>.json을 만든다.
 * - 3단계: 같은 목록으로 Nest API를 불러 스냅샷과 비교한다.
 *
 * unordered: 기존 쿼리에 ORDER BY가 없어 순서가 정해지지 않은 배열의 경로.
 *   비교 전에 normalize()가 이 배열들을 정렬한다. 경로의 `*`는 배열의 모든 원소.
 * dateDependent: 결과가 current_date에 따라 달라질 수 있음(당적 종료일 처리). 캡처일과 비교일이 다르면 차이가 날 수 있다.
 *
 * ID는 기준 DB(viewpoint_ref, 기존 앱 덤프 2026-12-06)에서 골랐다.
 */
export type ParityCase = {
  id: string;
  fn: string;
  args: unknown[];
  unordered?: string[];
  dateDependent?: boolean;
  note?: string;
};

const MISSING_ROLL_CALL = 999_999;
const MISSING_MEMBER = 'NOPE0000';
const SENSITIVITY = [0.7, 0.8, 0.9];
const DISTRICT_EXAMPLES = [
  '서울 종로구',
  '서울 동작구을',
  '서울 용산구',
  '서울 마포구을',
  '서울 도봉구갑',
  '인천 계양구을',
  '경기 성남시분당구갑',
  '경기 화성시을',
  '경기 하남시갑',
  '부산 북구갑',
  '대구 수성구갑',
  '전남광주통합특별시 해남군완도군진도군',
];
const D1 = { dims: 1, boycottNay: false };
const D2 = { dims: 2, boycottNay: false };
const D1_NAY = { dims: 1, boycottNay: true };
const D2_NAY = { dims: 2, boycottNay: true };

export const CASES: ParityCase[] = [
  // ---------- 표결 ----------
  { id: 'rollCalls.22.p1', fn: 'getRollCalls', args: [{ age: 22, page: 1 }] },
  { id: 'rollCalls.22.p3', fn: 'getRollCalls', args: [{ age: 22, page: 3 }] },
  { id: 'rollCalls.21.p1', fn: 'getRollCalls', args: [{ age: 21, page: 1 }] },
  { id: 'rollCalls.20.p100', fn: 'getRollCalls', args: [{ age: 20, page: 100 }] },
  { id: 'rollCalls.20.beyond', fn: 'getRollCalls', args: [{ age: 20, page: 200 }], note: '마지막 페이지(117) 이후: 빈 목록' },
  { id: 'rollCalls.22.q', fn: 'getRollCalls', args: [{ age: 22, q: '특별법', page: 1 }] },
  { id: 'rollCalls.22.passed', fn: 'getRollCalls', args: [{ age: 22, result: '가결', page: 2 }] },
  { id: 'rollCalls.22.rejected', fn: 'getRollCalls', args: [{ age: 22, result: '부결', page: 1 }] },
  { id: 'rollCalls.22.kind', fn: 'getRollCalls', args: [{ age: 22, kind: '법률안', page: 1 }] },
  { id: 'rollCalls.22.split', fn: 'getRollCalls', args: [{ age: 22, split: true, page: 1 }], note: '홈 화면' },
  { id: 'rollCalls.22.boycott', fn: 'getRollCalls', args: [{ age: 22, boycott: true, page: 1 }] },
  { id: 'rollCalls.21.combo', fn: 'getRollCalls', args: [{ age: 21, q: '법', result: '가결', kind: '법률안', split: true, page: 1 }] },
  { id: 'billKinds.22', fn: 'getBillKinds', args: [22] },
  { id: 'billKinds.20', fn: 'getBillKinds', args: [20] },
  { id: 'rollCall.latest', fn: 'getRollCall', args: [8681] },
  { id: 'rollCall.boycott', fn: 'getRollCall', args: [7457], note: '국민의힘 집단 불참' },
  { id: 'rollCall.contested20', fn: 'getRollCall', args: [2784] },
  { id: 'rollCall.story', fn: 'getRollCall', args: [7779] },
  { id: 'rollCall.missing', fn: 'getRollCall', args: [MISSING_ROLL_CALL] },

  // ---------- 의원 ----------
  { id: 'members.22.p1', fn: 'getMembers', args: [{ age: 22, page: 1 }] },
  { id: 'members.22.p2.participation', fn: 'getMembers', args: [{ age: 22, sort: 'participation', page: 2 }] },
  { id: 'members.22.deviation', fn: 'getMembers', args: [{ age: 22, sort: 'deviation', page: 1 }] },
  { id: 'members.22.party', fn: 'getMembers', args: [{ age: 22, party: 25, page: 1 }] },
  { id: 'members.21.q.district', fn: 'getMembers', args: [{ age: 21, q: '서울', page: 1 }] },
  { id: 'members.20.q.name', fn: 'getMembers', args: [{ age: 20, q: '김', page: 2 }] },
  { id: 'partyOptions.22', fn: 'getPartyOptions', args: [22] },
  { id: 'partyOptions.20', fn: 'getPartyOptions', args: [20] },
  { id: 'member.story', fn: 'getMember', args: ['JQA21112'], dateDependent: true },
  { id: 'member.switcher', fn: 'getMember', args: ['2KM3589W'], dateDependent: true, note: '22대 당적 3번' },
  { id: 'member.threeTerms', fn: 'getMember', args: ['BT62420K'], dateDependent: true },
  { id: 'member.only20', fn: 'getMember', args: ['6N28669V'], dateDependent: true },
  { id: 'member.missing', fn: 'getMember', args: [MISSING_MEMBER] },
  { id: 'memberVotes.all', fn: 'getMemberVotes', args: ['JQA21112', 22, { onlyDeviations: false, page: 1 }] },
  { id: 'memberVotes.all.p5', fn: 'getMemberVotes', args: ['2KM3589W', 22, { onlyDeviations: false, page: 5 }] },
  { id: 'memberVotes.deviations', fn: 'getMemberVotes', args: ['JQA21112', 22, { onlyDeviations: true, page: 1 }] },
  { id: 'memberVotes.20', fn: 'getMemberVotes', args: ['BT62420K', 20, { onlyDeviations: true, page: 1 }] },

  // ---------- 정당 ----------
  { id: 'parties.22', fn: 'getParties', args: [22] },
  { id: 'parties.21', fn: 'getParties', args: [21] },
  { id: 'parties.20', fn: 'getParties', args: [20] },
  { id: 'party.ppp.22', fn: 'getParty', args: [9, 22], dateDependent: true },
  { id: 'party.dem.21', fn: 'getParty', args: [25, 21], dateDependent: true },
  { id: 'party.saenuri.20', fn: 'getParty', args: [2, 20], dateDependent: true, note: '해산된 정당' },
  { id: 'party.age0', fn: 'getParty', args: [25, 0], note: '메타데이터용 호출(age 0)' },
  { id: 'party.missing', fn: 'getParty', args: [9999, 22] },
  { id: 'overview.22', fn: 'getOverview', args: [22] },
  { id: 'overview.20', fn: 'getOverview', args: [20] },

  // ---------- 방법론 ----------
  { id: 'methodology.stats', fn: 'getMethodologyStats', args: [SENSITIVITY] },
  { id: 'methodology.mapFits', fn: 'getMapFits', args: [] },

  // ---------- 지역구 찾기 ----------
  { id: 'placeOptions.none', fn: 'getPlaceOptions', args: [], unordered: ['sidos'], note: '시도 목록에 ORDER BY 없음' },
  { id: 'placeOptions.sido', fn: 'getPlaceOptions', args: ['강원'], unordered: ['sidos'] },
  { id: 'placeOptions.sigungu', fn: 'getPlaceOptions', args: ['강원', '원주시'], unordered: ['sidos'] },
  { id: 'placeDistricts.single', fn: 'getPlaceDistricts', args: ['강원', '강릉시'] },
  { id: 'placeDistricts.needsDong', fn: 'getPlaceDistricts', args: ['강원', '원주시'] },
  { id: 'placeDistricts.dong', fn: 'getPlaceDistricts', args: ['강원', '원주시', '32020110'] },
  { id: 'placeDistricts.missing', fn: 'getPlaceDistricts', args: ['없는도', '없는시'] },
  { id: 'districtExamples', fn: 'getDistrictExamples', args: [DISTRICT_EXAMPLES] },
  { id: 'searchPlaces.sigungu', fn: 'searchPlaces', args: ['강릉'] },
  { id: 'searchPlaces.dong', fn: 'searchPlaces', args: ['문막'] },
  { id: 'searchPlaces.member', fn: 'searchPlaces', args: ['김'] },
  { id: 'searchPlaces.spaces', fn: 'searchPlaces', args: ['서울 종로'] },
  { id: 'searchPlaces.blank', fn: 'searchPlaces', args: ['   '] },

  // ---------- 표결 지도 ----------
  { id: 'voteMap.22.d1', fn: 'getVoteMap', args: [22, D1] },
  { id: 'voteMap.22.d2', fn: 'getVoteMap', args: [22, D2] },
  { id: 'voteMap.21.d1nay', fn: 'getVoteMap', args: [21, D1_NAY] },
  { id: 'voteMap.20.d2nay', fn: 'getVoteMap', args: [20, D2_NAY] },
  { id: 'voteMap.missing', fn: 'getVoteMap', args: [19, D1] },
  { id: 'cutline.22.d1', fn: 'getCutline', args: [6770, 22, D1] },
  { id: 'cutline.21.d2', fn: 'getCutline', args: [3512, 21, D2] },
  { id: 'cutline.missing', fn: 'getCutline', args: [MISSING_ROLL_CALL, 22, D1] },
  { id: 'dividing.22.d1', fn: 'getDividingVotes', args: [22, D1] },
  { id: 'dividing.22.d2', fn: 'getDividingVotes', args: [22, D2] },
  { id: 'dividing.20.d1nay.limit3', fn: 'getDividingVotes', args: [20, D1_NAY, 3] },

  // ---------- 의안·위원회 ----------
  { id: 'bill.withRollCall', fn: 'getBill', args: ['PRC_Z2Z6D0E4X0F8L1F3V5Y2B3P6B4H0W9'] },
  { id: 'bill.pending', fn: 'getBill', args: ['PRC_A2E87AA0A0E84412838C5DA9996190'] },
  { id: 'bill.processed', fn: 'getBill', args: ['PRC_521485BC464842FFAAFDA9D06D6C62'] },
  { id: 'bill.missing', fn: 'getBill', args: ['PRC_NOPE'] },
  { id: 'committees', fn: 'getCommittees', args: [] },
  { id: 'committee.operations', fn: 'getCommittee', args: ['9700005'] },
  { id: 'committee.renamed', fn: 'getCommittee', args: ['9700590'], note: '기획재정위원회에서 이름이 바뀜' },
  { id: 'committee.missing', fn: 'getCommittee', args: ['0000000'] },

  // ---------- 기획 글·브리핑 (content/*.mdx가 실제로 쓰는 인자) ----------
  { id: 'story.boycottOverview', fn: 'storyBoycottOverview', args: ['2026-11-20'] },
  { id: 'story.boycottByYear', fn: 'storyBoycottByYear', args: ['2026-11-20'] },
  { id: 'story.boycottDays.20', fn: 'storyBoycottDays', args: [20, '2026-11-20', 5] },
  { id: 'story.boycottDays.22', fn: 'storyBoycottDays', args: [22, '2026-11-20', 5] },
  { id: 'story.boycottByParty.22', fn: 'storyBoycottByParty', args: [22, '2026-11-20'] },
  { id: 'story.boycottByParty.21', fn: 'storyBoycottByParty', args: [21, '2026-11-20'] },
  { id: 'story.boycottByParty.20', fn: 'storyBoycottByParty', args: [20, '2026-11-20'] },
  { id: 'story.rollCall.hemicycle', fn: 'storyRollCall', args: [7457, '2026-11-20'] },
  { id: 'story.deviationOverview', fn: 'storyDeviationOverview', args: ['2026-11-20'] },
  { id: 'story.mostDeviated', fn: 'storyMostDeviatedVotes', args: [22, '2026-11-20', 5] },
  { id: 'story.rollCall.7779', fn: 'storyRollCall', args: [7779, '2026-11-20'] },
  { id: 'story.rollCall.8311', fn: 'storyRollCall', args: [8311, '2026-11-20'] },
  { id: 'story.deviationByParty', fn: 'storyDeviationByParty', args: [22, '2026-11-20', 10000] },
  { id: 'story.deviationLeaders.9', fn: 'storyDeviationLeaders', args: [22, '2026-11-20', 500, 5, 9] },
  { id: 'story.deviationLeaders.25', fn: 'storyDeviationLeaders', args: [22, '2026-11-20', 500, 5, 25] },
  { id: 'story.member', fn: 'storyMember', args: ['JQA21112', 22, '2026-11-20'] },
  { id: 'briefing.W38.rollCall', fn: 'storyRollCall', args: [6882, '2026-09-20'] },
  { id: 'briefing.W38.contested', fn: 'storyRollCallRange', args: ['2026-09-14', '2026-09-20', '2026-09-20', true] },
  { id: 'briefing.W38.all', fn: 'storyRollCallRange', args: ['2026-09-14', '2026-09-20', '2026-09-20', false] },
  { id: 'briefing.W40.all', fn: 'storyRollCallRange', args: ['2026-09-28', '2026-10-04', '2026-10-04', false] },
  { id: 'briefing.W45.rollCall', fn: 'storyRollCall', args: [6770, '2026-11-08'] },
  { id: 'briefing.W47.all', fn: 'storyRollCallRange', args: ['2026-11-16', '2026-11-22', '2026-11-22', false] },
  { id: 'story.rollCall.afterAsOf', fn: 'storyRollCall', args: [6764, '2026-09-20'], note: '기준일 뒤 표결: status "after"' },
  { id: 'story.rollCall.missing', fn: 'storyRollCall', args: [999_999, '2026-11-20'], note: 'status "missing"' },
  { id: 'story.badAsOf', fn: 'storyBoycottOverview', args: ['2026/11/20'], note: '기준일 형식 오류: 예외' },

  // ---------- 성향 테스트·검색 노출 ----------
  {
    id: 'quiz',
    fn: 'getQuizData',
    args: [],
    dateDependent: true,
    unordered: ['items.*.parties', 'parties'],
    note: '정당별 집계(pvs)와 정당 목록을 ORDER BY 없이 읽는다(정당 목록은 의원 수로만 정렬, 동수는 순서 미정)',
  },
  { id: 'sitemapIds', fn: 'getSitemapIds', args: [] },
];
