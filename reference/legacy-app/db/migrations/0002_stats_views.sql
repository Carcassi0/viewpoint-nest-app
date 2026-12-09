-- 지표용 materialized view. 수집 후 `npm run ingest -- finalize`가 REFRESH한다.
-- 정의는 docs/plan.md 3장 참고.

-- 표결 × 정당(표결 당시 정당)별 집계와 정당 다수 의견
CREATE MATERIALIZED VIEW mv_party_roll_call AS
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
GROUP BY v.roll_call_id, rc.age, v.party_id_at_vote;
--> statement-breakpoint
CREATE UNIQUE INDEX mv_party_roll_call_pk ON mv_party_roll_call (roll_call_id, party_id);
--> statement-breakpoint
CREATE INDEX mv_party_roll_call_party ON mv_party_roll_call (party_id, age);
--> statement-breakpoint

-- 표결별 요약: 의원별 표 합계, 정당 대립 여부
-- party_split: 찬반 투표자 10명 이상인 정당들 사이에 다수 의견이 갈린 표결
CREATE MATERIALIZED VIEW mv_roll_call_summary AS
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
GROUP BY rc.id, rc.age;
--> statement-breakpoint
CREATE UNIQUE INDEX mv_roll_call_summary_pk ON mv_roll_call_summary (roll_call_id);
--> statement-breakpoint

-- 의원 × 대수 지표
-- participation: (찬성+반대+기권) / 전체 표결
-- deviation: 소속 정당 다수 의견과 다른 찬반. 분모는 본인이 찬·반을 했고 정당 다수 의견이 있는 표결. 무소속 제외.
CREATE MATERIALIZED VIEW mv_member_stats AS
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
GROUP BY v.mona_cd, rc.age;
--> statement-breakpoint
CREATE UNIQUE INDEX mv_member_stats_pk ON mv_member_stats (mona_cd, age);
