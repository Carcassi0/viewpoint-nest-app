/** 브리핑 목록(content/briefings/index.ts)·메타데이터·본문 숫자를 확인한다. DB 링크 확인은 `npm run briefing -- check`가 한다. */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { checkBriefing } from "./check";
import { briefingMetaSchema } from "./meta";

const dir = path.resolve(import.meta.dirname, "../../../content/briefings");
const files = readdirSync(dir).filter((f) => f.endsWith(".mdx"));
const registry = readFileSync(path.join(dir, "index.ts"), "utf8");

function readMeta(file: string): unknown {
  const src = readFileSync(path.join(dir, file), "utf8");
  const m = src.match(/^export const meta = (\{[\s\S]*?\n\});/m);
  if (!m) throw new Error(`${file}: export const meta가 없어요`);
  return new Function(`return (${m[1]})`)();
}

describe("주간 브리핑", () => {
  it("모든 .mdx 파일이 목록에 있고, 목록의 브리핑은 모두 파일이 있다", () => {
    const listed = [...registry.matchAll(/"([^"]+)": \(\) => import\("\.\/([^"]+)\.mdx"\)/g)];
    expect(listed.every(([, week, file]) => week === file)).toBe(true);
    expect(listed.map(([, week]) => `${week}.mdx`).sort()).toEqual([...files].sort());
  });

  it.each(files)("%s 메타데이터가 규칙에 맞고 주가 파일 이름과 같다", (file) => {
    const r = briefingMetaSchema.safeParse(readMeta(file));
    expect(r.success, r.success ? "" : r.error.message).toBe(true);
    if (r.success) expect(`${r.data.week}.mdx`).toBe(file);
  });

  it.each(files)("%s 본문 숫자가 모두 data.json에 있다", (file) => {
    const mdx = readFileSync(path.join(dir, file), "utf8");
    const data = JSON.parse(readFileSync(path.join(dir, file.replace(/\.mdx$/, ".data.json")), "utf8"));
    expect(checkBriefing(mdx, data).unknown).toEqual([]);
  });

  it("asOf가 그 주 일요일이 아니면 거부한다", () => {
    const base = { title: "t", summary: "s", week: "2026-W47", date: "2026-11-23", authors: ["a"], status: "draft" as const, draftedBy: "x" };
    expect(briefingMetaSchema.safeParse({ ...base, asOf: "2026-11-22" }).success).toBe(true);
    expect(briefingMetaSchema.safeParse({ ...base, asOf: "2026-11-20" }).success).toBe(false);
    expect(briefingMetaSchema.safeParse({ ...base, asOf: "2026-11-22", date: "2026-11-21" }).success).toBe(false);
  });
});
