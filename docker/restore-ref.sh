#!/usr/bin/env bash
# 기존 앱 덤프를 새 compose의 viewpoint_ref로 복원한다.
# 기존 폴더의 덤프 파일은 읽기만 하고(docker/.dump로 복사), 기존 DB(5433)에는 접속하지 않는다.
set -euo pipefail
cd "$(dirname "$0")"
SRC="${1:-$HOME/viewpoint-app/deploy/.out/viewpoint.dump}"
mkdir -p .dump
cp "$SRC" .dump/viewpoint.dump
docker cp .dump/viewpoint.dump viewpoint-nest-db:/tmp/viewpoint.dump
docker exec viewpoint-nest-db dropdb -U viewpoint --if-exists viewpoint_ref
docker exec viewpoint-nest-db createdb -U viewpoint viewpoint_ref
docker exec viewpoint-nest-db pg_restore -U viewpoint -d viewpoint_ref --no-owner --no-acl /tmp/viewpoint.dump
docker exec viewpoint-nest-db rm /tmp/viewpoint.dump
echo "viewpoint_ref 복원 완료"
