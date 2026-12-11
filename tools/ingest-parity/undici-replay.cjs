// 기존 ingest(사본)가 require('undici')로 받는 fetch·Agent를 녹화 재생으로 바꿔 끼운다(register.cjs가 require.cache에 넣음).
// - 열린국회정보 API 주소: ASSEMBLY_API_FIXTURES 폴더의 녹화 응답. 없으면 실패(재생 범위 밖 요청을 놓치지 않게).
// - 그 밖의 주소(의원 사진 원본): 8×8 JPEG. 기존 앱은 받아서 WebP로 줄여 둘 뿐이라 내용은 비교하지 않는다.
const { readFileSync } = require('node:fs');
const { fixturePath } = require('./fixture-path.cjs');

const BASE = 'https://open.assembly.go.kr/portal/openapi/';
const DIR = process.env.ASSEMBLY_API_FIXTURES;
if (!DIR) throw new Error('ASSEMBLY_API_FIXTURES(재생할 녹화 폴더)가 필요해요');
const JPEG = Buffer.from(
  '/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAAIAAgDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAT/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AKwAf//Z',
  'base64',
);

class Agent {
  constructor() {}
}

async function fetch(input) {
  const url = new URL(String(input));
  if (!url.href.startsWith(BASE)) {
    return new Response(JPEG, { status: 200, headers: { 'content-type': 'image/jpeg' } });
  }
  const service = url.pathname.slice(new URL(BASE).pathname.length);
  const params = Object.fromEntries([...url.searchParams].filter(([k]) => k !== 'KEY'));
  const file = fixturePath(DIR, service, params);
  let body;
  try {
    body = JSON.parse(readFileSync(file, 'utf8')).body;
  } catch {
    throw new Error(`녹화된 응답이 없어요: ${service} ${JSON.stringify(params)}`);
  }
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

module.exports = { Agent, fetch };
