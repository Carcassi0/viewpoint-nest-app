/**
 * 주간 브리핑 목록. `npm run briefing -- draft --week 2026-W47`가 {week}.mdx를 만들면 여기에 한 줄 추가한다.
 * src/lib/briefing/briefings.test.ts가 파일과 이 목록이 맞는지 확인한다.
 */
export const BRIEFING_LOADERS = {
  "2026-W38": () => import("./2026-W38.mdx"),
  "2026-W40": () => import("./2026-W40.mdx"),
  "2026-W45": () => import("./2026-W45.mdx"),
  "2026-W47": () => import("./2026-W47.mdx"),
} as const;
