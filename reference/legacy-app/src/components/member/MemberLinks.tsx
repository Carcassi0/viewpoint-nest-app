import { IconGlobeLine, IconPencilLine } from "@karrotmarket/react-monochrome-icon";
import type { ReactNode } from "react";
import type { LinkKind, MemberLink } from "@/lib/member/links";
import styles from "./MemberLinks.module.scss";

const LABEL: Record<LinkKind, string> = {
  blog: "블로그",
  x: "X",
  facebook: "페이스북",
  instagram: "인스타그램",
  youtube: "유튜브",
  homepage: "홈페이지",
};

// SEED 아이콘에 외부 서비스 로고가 없어 단색 로고를 직접 그린다
const brand = (d: string) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d={d} />
  </svg>
);

const NAVER = brand("M16.273 12.845 7.376 0H0v24h7.726V11.156L16.624 24H24V0h-7.727z");

const ICON: Record<LinkKind, ReactNode> = {
  blog: <IconPencilLine aria-hidden />,
  x: brand(
    "M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z",
  ),
  facebook: brand(
    "M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z",
  ),
  instagram: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
      <rect x="1.6" y="1.6" width="20.8" height="20.8" rx="6" />
      <circle cx="12" cy="12" r="4.8" />
      <circle cx="18" cy="6" r="1.4" fill="currentColor" stroke="none" />
    </svg>
  ),
  youtube: brand(
    "M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z",
  ),
  homepage: <IconGlobeLine aria-hidden />,
};

/** 의원의 외부 소통 경로 아이콘 줄. 새 탭에서 연다. */
export function MemberLinks({ name, links }: { name: string; links: MemberLink[] }) {
  if (!links.length) return null;
  return (
    <ul className={styles.links}>
      {links.map((l) => {
        const naver = l.kind === "blog" && l.url.includes("blog.naver.com");
        const label = naver ? "네이버 블로그" : LABEL[l.kind];
        return (
          <li key={l.kind}>
            <a href={l.url} target="_blank" rel="noopener noreferrer" title={label} aria-label={`${name} 의원 ${label} (새 탭)`} data-small={naver || undefined}>
              {naver ? NAVER : ICON[l.kind]}
            </a>
          </li>
        );
      })}
    </ul>
  );
}
