import { z } from "zod";
import { WEEK_RE, weekRange } from "./week";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");

/**
 * 주간 브리핑 메타데이터. 기획 글과 같은 방식으로 MDX 안에 `export const meta = {...}`로 둔다.
 * asOf는 그 주 일요일이다. 내장 컴포넌트는 그날까지의 표결만 읽는다.
 */
export const briefingMetaSchema = z
  .object({
    title: z.string().min(1),
    summary: z.string().min(1),
    week: z.string().regex(WEEK_RE, "YYYY-Www"),
    date: day,
    asOf: day,
    authors: z.array(z.string().min(1)).min(1),
    status: z.enum(["draft", "published"]),
    /** 초안을 만든 방법. 예: "claude-opus-5-5 / prompt_v1", "직접 작성". 내부 기록용이라 화면에는 보여 주지 않는다. */
    draftedBy: z.string().min(1),
    corrections: z.array(z.object({ date: day, text: z.string().min(1) })).default([]),
  })
  .refine((m) => m.asOf === weekRange(m.week).to, { message: "asOf는 그 주 일요일이어야 해요", path: ["asOf"] })
  .refine((m) => m.asOf <= m.date, { message: "게시일은 그 주가 끝난 뒤여야 해요", path: ["date"] });

export type BriefingMeta = z.infer<typeof briefingMetaSchema>;
