import type { MDXComponents } from "mdx/types";
import Link from "next/link";
import type { ComponentPropsWithoutRef } from "react";
import { Scroller } from "@/components/scroll/Scroller";
import styles from "@/components/story/Story.module.scss";

/**
 * MDX 기본 요소. App Router에서 @next/mdx를 쓰려면 이 파일이 있어야 한다.
 * 데이터를 읽는 내장 컴포넌트는 기준일에 묶어야 해서 여기 두지 않고, 글 페이지가 storyComponents(asOf)로 넘긴다.
 */
const components: MDXComponents = {
  a: ({ href = "", ...props }: ComponentPropsWithoutRef<"a">) =>
    href.startsWith("/") || href.startsWith("#") ? <Link href={href} {...props} /> : <a href={href} rel="noreferrer" {...props} />,
  table: (props: ComponentPropsWithoutRef<"table">) => (
    <Scroller axis="x" className={styles.mdTable}>
      <table className={styles.table} {...props} />
    </Scroller>
  ),
};

export function useMDXComponents(): MDXComponents {
  return components;
}
