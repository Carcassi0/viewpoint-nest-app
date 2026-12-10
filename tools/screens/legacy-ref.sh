#!/usr/bin/env bash
# 화면 비교용 기존 앱(legacy-ref, 3200)을 띄운다.
# reference/legacy-app은 수정 금지라 그대로 실행하지 않는다(next가 next-env.d.ts·.next를 쓴다).
# 사본(.legacy-ref/, gitignore)을 만들어 기준 DB(viewpoint_ref, REF_DATABASE_URL)에 붙여 빌드·실행한다.
#   bash tools/screens/legacy-ref.sh          # 빌드 후 실행
#   SKIP_BUILD=1 bash tools/screens/legacy-ref.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SRC="$ROOT/reference/legacy-app"
DEST="$ROOT/.legacy-ref"
PORT="${LEGACY_REF_PORT:-3200}"

REF_DATABASE_URL="$(grep -E '^REF_DATABASE_URL=' "$ROOT/.env" | cut -d= -f2-)"
case "$REF_DATABASE_URL" in
  *:5434/viewpoint_ref*) ;;
  *) echo "REF_DATABASE_URL이 새 compose의 viewpoint_ref(5434)가 아니에요. 기존 DB(5433)에는 붙지 않아요." >&2; exit 1 ;;
esac
[ -d "$SRC/node_modules" ] || { echo "먼저 npm run legacy:install" >&2; exit 1; }

mkdir -p "$DEST"
rsync -a --delete --exclude node_modules --exclude .next --exclude '.env*' --exclude next-env.d.ts "$SRC/" "$DEST/"
# node_modules는 APFS 복제(cp -c)로 공간을 거의 쓰지 않는다. 다른 파일 시스템이면 일반 복사
[ -d "$DEST/node_modules" ] || cp -cR "$SRC/node_modules" "$DEST/node_modules" 2>/dev/null || cp -R "$SRC/node_modules" "$DEST/node_modules"

cd "$DEST"
export DATABASE_URL="$REF_DATABASE_URL" NEXT_TELEMETRY_DISABLED=1
[ -n "${SKIP_BUILD:-}" ] || node_modules/.bin/next build
exec node_modules/.bin/next start -p "$PORT"
