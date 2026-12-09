/** 지역구 찾기 표시용 (기존 앱 src/lib/district.ts, DB 없음) */

/** 시도 약칭 → 표시 이름. 순서는 행정표준코드 순 */
export const SIDO_LABEL: [string, string][] = [
  ['서울', '서울특별시'],
  ['부산', '부산광역시'],
  ['대구', '대구광역시'],
  ['인천', '인천광역시'],
  ['전남광주통합특별시', '전남광주통합특별시'],
  ['광주', '광주광역시'],
  ['대전', '대전광역시'],
  ['울산', '울산광역시'],
  ['세종', '세종특별자치시'],
  ['경기', '경기도'],
  ['강원', '강원특별자치도'],
  ['충북', '충청북도'],
  ['충남', '충청남도'],
  ['전북', '전북특별자치도'],
  ['전남', '전라남도'],
  ['경북', '경상북도'],
  ['경남', '경상남도'],
  ['제주', '제주특별자치도'],
];

export function sidoLabel(sido: string): string {
  return SIDO_LABEL.find(([k]) => k === sido)?.[1] ?? sido;
}

export function sidoOrder(sido: string): number {
  const i = SIDO_LABEL.findIndex(([k]) => k === sido);
  return i < 0 ? 99 : i;
}

/** 행정동 목록은 일반구를 붙여 쓴다: "수원시장안구" → "수원시 장안구" */
export function sigunguLabel(sigungu: string): string {
  return sigungu.replace(/^(.+?시)(.+구)$/, '$1 $2');
}
