import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { MDXContent } from "mdx/types";
import { STORY_LOADERS } from "@content/stories";
import { storyMetaSchema, type StoryMeta } from "./meta";

export type StorySlug = keyof typeof STORY_LOADERS;
export type StoryEntry = { slug: StorySlug; meta: StoryMeta };

export function isStorySlug(s: string): s is StorySlug {
  return Object.hasOwn(STORY_LOADERS, s);
}

export async function loadStory(slug: StorySlug): Promise<{ meta: StoryMeta; Content: MDXContent }> {
  const mod = (await STORY_LOADERS[slug]()) as { default: MDXContent; meta?: unknown };
  const parsed = storyMetaSchema.safeParse(mod.meta);
  if (!parsed.success) throw new Error(`content/stories/${slug}.mdx의 meta가 잘못되었습니다: ${parsed.error.message}`);
  return { meta: parsed.data, Content: mod.default };
}

/** 게시일 최신순 */
export async function listStories(): Promise<StoryEntry[]> {
  const slugs = Object.keys(STORY_LOADERS) as StorySlug[];
  const entries = await Promise.all(slugs.map(async (slug) => ({ slug, meta: (await loadStory(slug)).meta })));
  return entries.sort((a, b) => b.meta.date.localeCompare(a.meta.date) || a.slug.localeCompare(b.slug));
}

/**
 * 글의 장 제목(## 제목) 목록. 목록 페이지에서 글의 차례를 미리 보여 줄 때 쓴다.
 * 글 화면의 장 나누기(src/components/story/landing/sections.tsx)와 같은 기준(h2)이다.
 */
export async function storyChapters(slug: StorySlug): Promise<string[]> {
  "use cache";
  const src = await readFile(join(process.cwd(), "content/stories", `${slug}.mdx`), "utf8");
  return [...src.matchAll(/^## (.+)$/gm)].map((m) => m[1].trim());
}
