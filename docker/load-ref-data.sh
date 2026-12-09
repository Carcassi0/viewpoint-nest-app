#!/usr/bin/env bash
# 기존 앱 덤프의 "데이터만" TypeORM 마이그레이션으로 만든 DB(viewpoint)에 넣고,
# 기준 DB(viewpoint_ref)와 테이블별 행 수·내용 해시를 비교한다.
#  - 새 스키마가 기존 데이터를 그대로 받는지 확인 (1단계 검증)
#  - 수집 파이프라인이 생기기 전까지 로컬 개발 데이터 채우기
# 먼저 restore-ref.sh(덤프 사본 docker/.dump/viewpoint.dump)와 apps/api의 migration:run이 끝나 있어야 한다.
set -euo pipefail
cd "$(dirname "$0")"
C=viewpoint-nest-db
DB=${1:-viewpoint}
psql() { docker exec -i "$C" psql -U viewpoint -v ON_ERROR_STOP=1 -qAt "$@"; }

[ -f .dump/viewpoint.dump ] || { echo "docker/.dump/viewpoint.dump가 없어요. 먼저 npm run db:restore-ref"; exit 1; }
docker cp .dump/viewpoint.dump "$C":/tmp/viewpoint.dump

# 기존 앱에 있는 테이블만 비운다 (briefings처럼 이 저장소에서 새로 만든 테이블과 시드는 그대로 둔다)
REF_TABLES=$(psql -d viewpoint_ref -c "select string_agg(quote_literal(tablename), ',') from pg_tables where schemaname='public' and tablename <> '__drizzle_migrations'")
TABLES=$(psql -d "$DB" -c "select string_agg(quote_ident(tablename), ', ') from pg_tables where schemaname='public' and tablename in ($REF_TABLES)")
echo "== 기존 데이터 비우기 ($DB)"
psql -d "$DB" -c "TRUNCATE $TABLES RESTART IDENTITY CASCADE"

echo "== 데이터 복원 (drizzle 기록 테이블과 materialized view 데이터 제외)"
docker exec "$C" sh -c "pg_restore -l /tmp/viewpoint.dump | grep -v -e __drizzle_migrations -e 'MATERIALIZED VIEW DATA' > /tmp/viewpoint.list"
docker exec "$C" pg_restore -U viewpoint -d "$DB" --data-only --disable-triggers -L /tmp/viewpoint.list /tmp/viewpoint.dump
docker exec "$C" rm /tmp/viewpoint.dump /tmp/viewpoint.list

echo "== materialized view 다시 계산 (의존 순서)"
for mv in mv_party_roll_call mv_roll_call_summary mv_member_stats mv_party_boycott mv_contested_roll_calls; do
  psql -d "$DB" -c "REFRESH MATERIALIZED VIEW $mv"
done

echo "== 기준 DB와 비교 (행 수 · 정렬된 행의 md5)"
RELS=$(psql -d viewpoint_ref -c "select relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','m') and relname <> '__drizzle_migrations' order by 1")
fail=0
for t in $RELS; do
  q="select count(*) || ' ' || coalesce(md5(string_agg(r::text, '|' order by r::text)), '-') from $t r"
  a=$(psql -d viewpoint_ref -c "$q"); b=$(psql -d "$DB" -c "$q")
  if [ "$a" = "$b" ]; then printf "  ok    %-26s %s\n" "$t" "${a%% *}"; else printf "  DIFF  %-26s ref=%s  new=%s\n" "$t" "$a" "$b"; fail=1; fi
done
[ $fail = 0 ] && echo "모든 테이블·뷰 일치" || { echo "차이 있음"; exit 1; }
