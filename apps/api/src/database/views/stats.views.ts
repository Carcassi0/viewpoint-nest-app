import { Index, ViewColumn, ViewEntity } from 'typeorm';

/*
 * 지표용 materialized view. 수집 후 finalize 단계가 REFRESH한다.
 * 정의식은 기존 앱(reference/legacy-app/db/migrations/0002·0007)과 같아야 한다. 숫자 기준이 여기에 있다.
 */

/** 표결 × 정당(표결 당시 정당)별 집계와 정당 다수 의견 */
@ViewEntity({
  name: 'mv_party_roll_call',
  materialized: true,
  expression: `
SELECT
  v.roll_call_id,
  rc.age,
  v.party_id_at_vote AS party_id,
  count(*)::int AS members,
  count(*) FILTER (WHERE v.choice = 'yea')::int AS yea,
  count(*) FILTER (WHERE v.choice = 'nay')::int AS nay,
  count(*) FILTER (WHERE v.choice = 'abstain')::int AS abstain,
  count(*) FILTER (WHERE v.choice = 'absent')::int AS absent,
  CASE
    WHEN count(*) FILTER (WHERE v.choice = 'yea') > count(*) FILTER (WHERE v.choice = 'nay') THEN 'yea'
    WHEN count(*) FILTER (WHERE v.choice = 'nay') > count(*) FILTER (WHERE v.choice = 'yea') THEN 'nay'
  END AS majority
FROM votes v
JOIN roll_calls rc ON rc.id = v.roll_call_id
WHERE v.party_id_at_vote IS NOT NULL
GROUP BY v.roll_call_id, rc.age, v.party_id_at_vote`,
})
@Index('mv_party_roll_call_pk', ['rollCallId', 'partyId'], { unique: true })
@Index('mv_party_roll_call_party', ['partyId', 'age'])
export class PartyRollCallStat {
  @ViewColumn({ name: 'roll_call_id' }) rollCallId: number;
  @ViewColumn() age: number;
  @ViewColumn({ name: 'party_id' }) partyId: number;
  @ViewColumn() members: number;
  @ViewColumn() yea: number;
  @ViewColumn() nay: number;
  @ViewColumn() abstain: number;
  @ViewColumn() absent: number;
  /** 'yea' | 'nay' | null (동수) */
  @ViewColumn() majority: 'yea' | 'nay' | null;
}

/** 표결별 요약: 의원별 표 합계, 정당 대립 여부(찬반 투표자 10명 이상인 정당들 사이에 다수 의견이 갈림) */
@ViewEntity({
  name: 'mv_roll_call_summary',
  materialized: true,
  dependsOn: ['mv_party_roll_call'],
  expression: `
SELECT
  rc.id AS roll_call_id,
  rc.age,
  count(*) FILTER (WHERE v.choice = 'yea')::int AS yea,
  count(*) FILTER (WHERE v.choice = 'nay')::int AS nay,
  count(*) FILTER (WHERE v.choice = 'abstain')::int AS abstain,
  count(*) FILTER (WHERE v.choice = 'absent')::int AS absent,
  COALESCE((
    SELECT count(DISTINCT p.majority) > 1
    FROM mv_party_roll_call p
    WHERE p.roll_call_id = rc.id AND p.majority IS NOT NULL AND (p.yea + p.nay) >= 10
  ), false) AS party_split
FROM roll_calls rc
LEFT JOIN votes v ON v.roll_call_id = rc.id
GROUP BY rc.id, rc.age`,
})
@Index('mv_roll_call_summary_pk', ['rollCallId'], { unique: true })
export class RollCallSummary {
  @ViewColumn({ name: 'roll_call_id' }) rollCallId: number;
  @ViewColumn() age: number;
  @ViewColumn() yea: number;
  @ViewColumn() nay: number;
  @ViewColumn() abstain: number;
  @ViewColumn() absent: number;
  @ViewColumn({ name: 'party_split' }) partySplit: boolean;
}

/**
 * 의원 × 대수 지표
 * participation: (찬성+반대+기권) / 전체 표결
 * deviation: 소속 정당 다수 의견과 다른 찬반. 분모는 본인이 찬·반을 했고 정당 다수 의견이 있는 표결. 무소속 제외.
 */
@ViewEntity({
  name: 'mv_member_stats',
  materialized: true,
  dependsOn: ['mv_party_roll_call'],
  expression: `
SELECT
  v.mona_cd,
  rc.age,
  count(*)::int AS total,
  count(*) FILTER (WHERE v.choice = 'yea')::int AS yea,
  count(*) FILTER (WHERE v.choice = 'nay')::int AS nay,
  count(*) FILTER (WHERE v.choice = 'abstain')::int AS abstain,
  count(*) FILTER (WHERE v.choice = 'absent')::int AS absent,
  count(*) FILTER (
    WHERE v.choice IN ('yea', 'nay') AND p.majority IS NOT NULL AND pt.key <> '무소속'
  )::int AS deviation_base,
  count(*) FILTER (
    WHERE v.choice IN ('yea', 'nay') AND p.majority IS NOT NULL AND pt.key <> '무소속'
      AND v.choice::text <> p.majority
  )::int AS deviations
FROM votes v
JOIN roll_calls rc ON rc.id = v.roll_call_id
LEFT JOIN mv_party_roll_call p ON p.roll_call_id = v.roll_call_id AND p.party_id = v.party_id_at_vote
LEFT JOIN parties pt ON pt.id = v.party_id_at_vote
GROUP BY v.mona_cd, rc.age`,
})
@Index('mv_member_stats_pk', ['monaCd', 'age'], { unique: true })
export class MemberStat {
  @ViewColumn({ name: 'mona_cd' }) monaCd: string;
  @ViewColumn() age: number;
  @ViewColumn() total: number;
  @ViewColumn() yea: number;
  @ViewColumn() nay: number;
  @ViewColumn() abstain: number;
  @ViewColumn() absent: number;
  @ViewColumn({ name: 'deviation_base' }) deviationBase: number;
  @ViewColumn() deviations: number;
}

/**
 * 표결 × 정당 집단 불참 판정. 무소속은 정당이 아니므로 제외한다.
 * is_boycott: 소속 5명 이상, 그중 불참 80% 이상, 그리고 나머지 의원 전체의 불참률 30% 미만.
 * 비율 비교는 부동소수 오차를 피하려고 정수 곱셈으로 한다.
 */
@ViewEntity({
  name: 'mv_party_boycott',
  materialized: true,
  dependsOn: ['mv_party_roll_call', 'mv_roll_call_summary'],
  expression: `
SELECT
  p.roll_call_id,
  p.age,
  p.party_id,
  p.members,
  p.absent,
  (s.yea + s.nay + s.abstain + s.absent - p.members)::int AS others,
  (s.absent - p.absent)::int AS others_absent,
  (
    p.members >= 5
    AND p.absent * 10 >= p.members * 8
    AND (s.absent - p.absent) * 10 < (s.yea + s.nay + s.abstain + s.absent - p.members) * 3
  ) AS is_boycott
FROM mv_party_roll_call p
JOIN mv_roll_call_summary s ON s.roll_call_id = p.roll_call_id
JOIN parties pt ON pt.id = p.party_id
WHERE pt.key <> '무소속'`,
})
@Index('mv_party_boycott_pk', ['rollCallId', 'partyId'], { unique: true })
@Index('mv_party_boycott_flag', ['age', 'partyId'], { where: 'is_boycott' })
export class PartyBoycott {
  @ViewColumn({ name: 'roll_call_id' }) rollCallId: number;
  @ViewColumn() age: number;
  @ViewColumn({ name: 'party_id' }) partyId: number;
  @ViewColumn() members: number;
  @ViewColumn() absent: number;
  @ViewColumn() others: number;
  @ViewColumn({ name: 'others_absent' }) othersAbsent: number;
  @ViewColumn({ name: 'is_boycott' }) isBoycott: boolean;
}

/**
 * 갈린 표결: 아래 사유 중 하나 이상
 *   dissent     반대+기권이 찬성·반대·기권 합의 10% 이상
 *   party_split 정당 간 다수 의견이 갈림
 *   boycott     한 정당 이상이 집단 불참
 */
@ViewEntity({
  name: 'mv_contested_roll_calls',
  materialized: true,
  dependsOn: ['mv_roll_call_summary', 'mv_party_boycott'],
  expression: `
SELECT roll_call_id, age, reasons
FROM (
  SELECT
    s.roll_call_id,
    s.age,
    array_remove(ARRAY[
      CASE WHEN s.yea + s.nay + s.abstain > 0 AND (s.nay + s.abstain) * 10 >= (s.yea + s.nay + s.abstain) THEN 'dissent' END,
      CASE WHEN s.party_split THEN 'party_split' END,
      CASE WHEN EXISTS (
        SELECT 1 FROM mv_party_boycott b WHERE b.roll_call_id = s.roll_call_id AND b.is_boycott
      ) THEN 'boycott' END
    ], NULL) AS reasons
  FROM mv_roll_call_summary s
) x
WHERE cardinality(reasons) > 0`,
})
@Index('mv_contested_roll_calls_pk', ['rollCallId'], { unique: true })
@Index('mv_contested_roll_calls_age', ['age'])
export class ContestedRollCall {
  @ViewColumn({ name: 'roll_call_id' }) rollCallId: number;
  @ViewColumn() age: number;
  @ViewColumn() reasons: ('dissent' | 'party_split' | 'boycott')[];
}

/** REFRESH 순서(의존 관계 순) */
export const MATERIALIZED_VIEWS_IN_ORDER = [
  'mv_party_roll_call',
  'mv_roll_call_summary',
  'mv_member_stats',
  'mv_party_boycott',
  'mv_contested_roll_calls',
] as const;
