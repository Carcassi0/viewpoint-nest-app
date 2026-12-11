// node --require로 먼저 실행된다: 기존 ingest가 쓰는 undici 모듈 자리에 재생용 가짜를 넣는다.
// 기존 앱 코드는 고치지 않는다(사본 폴더에서 실행).
const shim = require('./undici-replay.cjs');

const resolved = require.resolve('undici', { paths: [process.cwd()] });
const mod = new (require('node:module'))(resolved);
mod.filename = resolved;
mod.loaded = true;
mod.exports = shim;
require.cache[resolved] = mod;
