import { z } from "zod";
import { ASOF_RE } from "./data";

const day = z.string().regex(ASOF_RE, "YYYY-MM-DD");

/**
 * 글 메타데이터. MDX 안에 `export const meta = {...}`로 둔다(docs/plan-v2.md 7.1).
 * - asOf: 본문 숫자와 내장 컴포넌트가 따르는 데이터 기준일. 이 날까지의 표결만 센다.
 * - status: draft는 검수 전 초안. 목록과 글 머리에 표시한다.
 * - corrections: 게시 뒤 고친 내용. 글 끝에 날짜와 함께 남긴다.
 */
export const storyMetaSchema = z
  .object({
    title: z.string().min(1),
    summary: z.string().min(1),
    date: day,
    asOf: day,
    authors: z.array(z.string().min(1)).min(1),
    status: z.enum(["draft", "published"]),
    tags: z.array(z.string()).default([]),
    corrections: z.array(z.object({ date: day, text: z.string().min(1) })).default([]),
  })
  .refine((m) => m.asOf <= m.date, { message: "기준일(asOf)은 게시일(date)보다 늦을 수 없습니다", path: ["asOf"] })
  .refine((m) => m.corrections.every((c) => c.date >= m.date), { message: "정정일은 게시일 이후여야 합니다", path: ["corrections"] });

export type StoryMeta = z.infer<typeof storyMetaSchema>;
