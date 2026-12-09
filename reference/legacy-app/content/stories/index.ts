/**
 * 기획 글 목록. 새 글은 이 디렉터리에 {slug}.mdx를 만들고 여기에 한 줄 추가한다.
 * 정적 import 목록으로 두어 번들러가 글을 미리 알고, 라우트가 generateStaticParams로 모든 글을 만든다.
 * src/lib/story/stories.test.ts가 파일과 이 목록이 맞는지 확인한다.
 */
export const STORY_LOADERS = {
  "voting-against-party": () => import("./voting-against-party.mdx"),
  "party-boycotts": () => import("./party-boycotts.mdx"),
} as const;
