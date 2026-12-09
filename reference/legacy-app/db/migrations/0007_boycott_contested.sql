-- 정당 집단 불참(퇴장)과 "갈린 표결". 수집 후 `npm run ingest -- finalize`가 REFRESH한다.
-- 정의는 docs/plan-v2.md 2.1·2.2. 임계값을 바꾸면 src/lib/methodology.ts의 BOYCOTT 상수도 같이 바꾼다.

-- 표결 × 정당(표결 당시 정당) 집단 불참 판정. 무소속은 정당이 아니므로 제외한다.
-- is_boycott: 소속 5명 이상, 그중 불참 80% 이상, 그리고 나머지 의원 전체의 불참률 30% 미만
--   (마지막 조건은 출석이 전반적으로 낮은 날을 퇴장으로 오판하지 않기 위한 것)
-- 비율 비교는 부동소수 오차를 피하려고 정수 곱셈으로 한다.
CREATE MATERIALIZED VIEW mv_party_boycott AS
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
WHERE pt.key <> '무소속';
--> statement-breakpoint
CREATE UNIQUE INDEX mv_party_boycott_pk ON mv_party_boycott (roll_call_id, party_id);
--> statement-breakpoint
CREATE INDEX mv_party_boycott_flag ON mv_party_boycott (age, party_id) WHERE is_boycott;
--> statement-breakpoint

-- 갈린 표결: 아래 사유 중 하나 이상
--   dissent     반대+기권이 찬성·반대·기권 합의 10% 이상
--   party_split 정당 간 다수 의견이 갈림 (mv_roll_call_summary.party_split: 찬반 투표자 10명 이상인 정당끼리)
--   boycott     한 정당 이상이 집단 불참
CREATE MATERIALIZED VIEW mv_contested_roll_calls AS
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
WHERE cardinality(reasons) > 0;
--> statement-breakpoint
CREATE UNIQUE INDEX mv_contested_roll_calls_pk ON mv_contested_roll_calls (roll_call_id);
--> statement-breakpoint
CREATE INDEX mv_contested_roll_calls_age ON mv_contested_roll_calls (age);
