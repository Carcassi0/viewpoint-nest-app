import "server-only";
import { evaluate } from "@mdx-js/mdx";
import type { MDXContent } from "mdx/types";
import * as runtime from "react/jsx-runtime";
import remarkGfm from "remark-gfm";
import { api, apiCache, apiDetail, ROUTES } from "@/lib/api";
import { useMDXComponents } from "@/mdx-components";
import { briefingMetaSchema, type BriefingMeta } from "./meta";
import { WEEK_RE } from "./week";

/**
 * 주간 브리핑. 글은 DB(briefings 테이블)에 있고 API가 공개된 것만 준다.
 * 본문은 MDX 문자열이라 여기서 컴파일해 기존 MDX 컴포넌트(storyComponents)로 그린다.
 */
export type BriefingWeek = string;

type Doc = { week: string; meta: BriefingMeta; body: string };

export function isBriefingWeek(s: string): s is BriefingWeek {
  return WEEK_RE.test(s);
}

function parseMeta(week: string, meta: unknown): BriefingMeta {
  const parsed = briefingMetaSchema.safeParse(meta);
  if (!parsed.success) throw new Error(`브리핑 ${week}의 meta가 잘못되었어요: ${parsed.error.message}`);
  if (parsed.data.week !== week) throw new Error(`브리핑 ${week}의 week가 달라요`);
  return parsed.data;
}

async function fetchBriefing(week: string): Promise<Doc | null> {
  "use cache";
  apiCache("hours");
  return apiDetail<Doc>(ROUTES.getBriefing(week));
}

/** 본문에는 글과 내장 컴포넌트 태그만 둔다. import·export(임의 코드)는 받지 않는다 */
function rejectEsm() {
  return (tree: { children: { type: string }[] }) => {
    if (tree.children.some((n) => n.type === "mdxjsEsm")) throw new Error("브리핑 본문에 import·export를 쓸 수 없어요");
  };
}

/** 공개된 브리핑 한 편. 없거나 공개 전이면 null */
export async function loadBriefing(week: BriefingWeek): Promise<{ meta: BriefingMeta; Content: MDXContent } | null> {
  const doc = await fetchBriefing(week);
  if (!doc) return null;
  const meta = parseMeta(week, doc.meta);
  const { default: Content } = await evaluate(doc.body, {
    ...runtime,
    remarkPlugins: [remarkGfm, rejectEsm],
    useMDXComponents,
  });
  return { meta, Content };
}

/** 공개된 브리핑 목록, 최신 주가 먼저 */
export async function listBriefings(): Promise<{ week: BriefingWeek; meta: BriefingMeta }[]> {
  "use cache";
  apiCache("hours");
  const rows = await api<{ week: string; meta: unknown }[]>(ROUTES.getBriefings());
  return rows.map((r) => ({ week: r.week, meta: parseMeta(r.week, r.meta) }));
}

/** 데이터를 모은 주(브리핑이 없는 주 포함)와 표결 수, 최신 주가 먼저 */
export async function listBriefingWeeks(): Promise<{ week: string; rollCalls: number; plenaryDays: string[] }[]> {
  "use cache";
  apiCache("hours");
  return api(ROUTES.getBriefingWeeks());
}
