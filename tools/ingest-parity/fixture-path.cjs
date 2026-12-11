// 녹화 파일 경로 규칙. apps/api/src/ingest/assembly-api.ts의 fixturePath와 같아야 한다(assembly-api.spec.ts가 확인).
// <서비스>/<인자(인증키 제외, 키 정렬) JSON의 sha256 앞 24자>.json
const { createHash } = require('node:crypto');
const { join } = require('node:path');

function fixturePath(dir, service, params) {
  const sorted = Object.fromEntries(
    Object.entries(params).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );
  const hash = createHash('sha256').update(JSON.stringify(sorted)).digest('hex').slice(0, 24);
  return join(dir, service, `${hash}.json`);
}

module.exports = { fixturePath };
