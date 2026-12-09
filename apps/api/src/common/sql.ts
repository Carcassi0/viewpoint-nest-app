/**
 * 여러 조회에서 같이 쓰는 SQL 조각과 QueryBuilder 도우미.
 * 식 안의 `별칭.속성` 이름은 TypeORM이 컬럼 이름으로 바꾼다(예: rc.votedAt → "rc"."voted_at").
 * 주의: 바로 뒤에 `::`가 오면 바꾸지 않는다. 형 변환은 `(rc.procDate)::timestamptz`처럼 괄호로 감싼다.
 */
import type { SelectQueryBuilder } from 'typeorm';
import { PartyMembership } from '../database/entities/index.js';

/** 표결 날짜: 투표 시각의 한국 날짜, 없으면 처리일. 별칭 rc(RollCall)가 있어야 한다. */
export function rcDate(rc = 'rc'): string {
  return `coalesce((${rc}.votedAt at time zone 'Asia/Seoul')::date, ${rc}.procDate)`;
}

/** 표결 날짜를 'YYYY-MM-DD' 문자열로 */
export function rcDay(rc = 'rc'): string {
  return `to_char(${rcDate(rc)}, 'YYYY-MM-DD')`;
}

/** 목록 정렬용 표결 시각 */
export function rcTime(rc = 'rc'): string {
  return `coalesce(${rc}.votedAt, (${rc}.procDate)::timestamptz)`;
}

/** 날짜 컬럼을 'YYYY-MM-DD' 문자열로 */
export function day(expr: string): string {
  return `to_char(${expr}, 'YYYY-MM-DD')`;
}

/** 정당 색이 없을 때(무소속·정당 미상) 쓰는 색 */
export const NO_PARTY_COLOR = '#9AA0A6';

export const PAGE_SIZE = 30;

/**
 * 정당 다수와 다르게 투표했는지(mv_member_stats와 같은 정의).
 * v: Vote, p: PartyRollCallStat, pt: Party 별칭이 있어야 한다.
 */
export const DEVIATED = `(v.choice in ('yea','nay') and p.majority is not null and pt.key <> '무소속' and v.choice::text <> p.majority)`;

/**
 * 의원의 그 대수 마지막 소속 정당을 `alias.party_id`로 붙인다.
 * 기존 앱의 `left join lateral (... order by start_date desc limit 1)`과 같은 결과를
 * DISTINCT ON 서브쿼리 조인으로 낸다(같은 의원·대수에 시작일이 같은 구간은 없다).
 *
 * @param monaCd 바깥 쿼리의 의원 코드 식 (예: 'mt.monaCd')
 * @param age 바깥 쿼리의 대수 식 또는 파라미터 (예: 'mt.age', ':age')
 */
export function leftJoinLastParty<T extends object>(
  qb: SelectQueryBuilder<T>,
  alias: string,
  monaCd: string,
  age: string,
): SelectQueryBuilder<T> {
  return qb.leftJoin(
    (sq) =>
      sq
        .from(PartyMembership, 'pm')
        .select('pm.monaCd', 'mona_cd')
        .addSelect('pm.age', 'age')
        .addSelect('pm.partyId', 'party_id')
        .distinctOn(['pm.monaCd', 'pm.age'])
        .orderBy('pm.monaCd')
        .addOrderBy('pm.age')
        .addOrderBy('pm.startDate', 'DESC'),
    alias,
    `${alias}.mona_cd = ${monaCd} AND ${alias}.age = ${age}`,
  );
}

/** postgres 결과 행을 평범한 객체로 (응답 직렬화 전 정리용) */
export function plain<T extends object>(rows: readonly T[]): T[] {
  return rows.map((r) => ({ ...r }));
}
