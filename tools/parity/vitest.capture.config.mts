/**
 * 기존 앱 조회 함수 캡처용 vitest 설정. 기존 사본(reference/legacy-app)의 vitest로 돌린다:
 *   npm run parity:capture   (저장소 루트)
 * 기존 사본 폴더에는 파일을 더하지 않는다. 별칭과 가짜 모듈은 여기서만 붙인다.
 * vitest/config를 import하지 않는다(이 폴더에는 node_modules가 없다).
 */
import path from 'node:path';

const here = import.meta.dirname;
const legacy = path.resolve(here, '../../reference/legacy-app');

export default {
  root: here,
  resolve: {
    alias: [
      { find: /^server-only$/, replacement: path.join(here, 'stubs/server-only.ts') },
      { find: /^next\/cache$/, replacement: path.join(here, 'stubs/next-cache.ts') },
      { find: /^@content\//, replacement: `${legacy}/content/` },
      { find: /^@\//, replacement: `${legacy}/src/` },
    ],
  },
  test: {
    include: ['*.test.ts'],
    globals: true,
    testTimeout: 120_000,
    env: {
      // 항상 기준 DB. 기존 앱의 DB(5433)에는 붙지 않는다.
      DATABASE_URL: process.env.REF_DATABASE_URL ?? 'postgres://viewpoint:viewpoint@localhost:5434/viewpoint_ref',
    },
  },
};
