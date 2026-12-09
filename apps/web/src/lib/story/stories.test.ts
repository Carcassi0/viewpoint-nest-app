/** 글 목록(content/stories/index.ts)과 파일이 맞는지, 메타데이터가 규칙을 지키는지 확인한다. */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { storyMetaSchema } from "./meta";

const dir = path.resolve(import.meta.dirname, "../../../content/stories");
const files = readdirSync(dir).filter((f) => f.endsWith(".mdx"));
const registry = readFileSync(path.join(dir, "index.ts"), "utf8");

/** MDX를 컴파일하지 않고 `export const meta = {...};`만 떼어 평가한다. meta 안에는 식 없이 값만 둔다. */
function readMeta(file: string): unknown {
  const src = readFileSync(path.join(dir, file), "utf8");
  const m = src.match(/^export const meta = (\{[\s\S]*?\n\});/m);
  if (!m) throw new Error(`${file}: export const meta가 없습니다`);
  return new Function(`return (${m[1]})`)();
}

describe("기획 글 목록", () => {
  it("모든 .mdx 파일이 목록에 있고, 목록의 글은 모두 파일이 있다", () => {
    const listed = [...registry.matchAll(/"([^"]+)": \(\) => import\("\.\/([^"]+)\.mdx"\)/g)];
    expect(listed.every(([, slug, file]) => slug === file)).toBe(true);
    expect(listed.map(([, slug]) => `${slug}.mdx`).sort()).toEqual([...files].sort());
  });

  it.each(files)("%s 메타데이터가 규칙에 맞다", (file) => {
    const r = storyMetaSchema.safeParse(readMeta(file));
    expect(r.success, r.success ? "" : r.error.message).toBe(true);
  });

  it("기준일이 게시일보다 늦으면 거부한다", () => {
    const base = { title: "t", summary: "s", authors: ["a"], status: "draft" as const };
    expect(storyMetaSchema.safeParse({ ...base, date: "2026-01-01", asOf: "2026-01-02" }).success).toBe(false);
    expect(storyMetaSchema.safeParse({ ...base, date: "2026-01-02", asOf: "2026-01-02" }).success).toBe(true);
  });
});
