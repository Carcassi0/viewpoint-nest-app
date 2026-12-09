import { Children, isValidElement, type ReactElement, type ReactNode } from "react";
import { StoryNav, StorySection } from "./StorySection";

type Group = { title: ReactNode | null; label: string; nodes: ReactNode[] };

function textOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement(node)) return textOf((node.props as { children?: ReactNode }).children);
  return "";
}

/**
 * 글 본문(MDX 맨 위 요소 목록)을 h2마다 끊어 장(StorySection)으로 나눈다. 첫 h2 앞의 글은 도입 장이 된다.
 * 글쓴이는 MDX에 ## 제목만 쓰면 되고, 장 나누기는 여기서 한다.
 */
export function StorySections({ children, tail }: { children?: ReactNode; tail?: ReactNode }) {
  const groups: Group[] = [];
  let cur: Group = { title: null, label: "들어가며", nodes: [] };
  for (const node of Children.toArray(children)) {
    if (typeof node === "string" && !node.trim()) continue;
    if (isValidElement(node) && node.type === "h2") {
      if (cur.nodes.length || cur.title) groups.push(cur);
      const title = (node as ReactElement<{ children?: ReactNode }>).props.children;
      cur = { title, label: textOf(title), nodes: [] };
    } else cur.nodes.push(node);
  }
  if (cur.nodes.length || cur.title) groups.push(cur);

  let n = 0;
  const items = groups.map((g, i) => ({ ...g, id: `part-${i}`, number: g.title ? ++n : undefined }));
  return (
    <>
      {items.map((g) => (
        <StorySection key={g.id} id={g.id} number={g.number} title={g.title ?? undefined} kind={g.title ? "chapter" : "intro"}>
          {g.nodes}
        </StorySection>
      ))}
      {tail}
      <StoryNav items={[{ id: "top", label: "처음" }, ...items.map((g) => ({ id: g.id, label: g.label }))]} />
    </>
  );
}
