import "server-only";
import type { MDXContent } from "mdx/types";
import { BRIEFING_LOADERS } from "@content/briefings";
import { briefingMetaSchema, type BriefingMeta } from "./meta";

export type BriefingWeek = keyof typeof BRIEFING_LOADERS;

export function isBriefingWeek(s: string): s is BriefingWeek {
  return Object.hasOwn(BRIEFING_LOADERS, s);
}

export async function loadBriefing(week: BriefingWeek): Promise<{ meta: BriefingMeta; Content: MDXContent }> {
  const mod = (await BRIEFING_LOADERS[week]()) as { default: MDXContent; meta?: unknown };
  const parsed = briefingMetaSchema.safeParse(mod.meta);
  if (!parsed.success) throw new Error(`content/briefings/${week}.mdx의 meta가 잘못되었어요: ${parsed.error.message}`);
  if (parsed.data.week !== week) throw new Error(`content/briefings/${week}.mdx의 week가 파일 이름과 달라요`);
  return { meta: parsed.data, Content: mod.default };
}

/** 최신 주가 먼저 */
export async function listBriefings(): Promise<{ week: BriefingWeek; meta: BriefingMeta }[]> {
  const weeks = (Object.keys(BRIEFING_LOADERS) as BriefingWeek[]).sort().reverse();
  return Promise.all(weeks.map(async (week) => ({ week, meta: (await loadBriefing(week)).meta })));
}
