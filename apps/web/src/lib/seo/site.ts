import type { Metadata } from "next";

/**
 * 검색엔진·AI 검색이 보는 대표 주소. sslip.io 같은 다른 주소로 들어와도 canonical·sitemap은 이 주소를 쓴다.
 * 빌드할 때 NEXT_PUBLIC_SITE_URL로 바꿀 수 있다.
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.viewpoint.ai.kr").replace(/\/+$/, "");
export const SITE_NAME = "ViewPoint";
export const SITE_TITLE = "ViewPoint — 국회 표결 기록";
export const SITE_DESCRIPTION = "20대부터 22대까지 국회 본회의 표결을 의원·법안·정당별로 볼 수 있어요.";
/** opengraph-image.tsx가 만드는 대표 이미지 */
export const OG_IMAGE = { url: "/opengraph-image", width: 1200, height: 630, alt: SITE_TITLE };

export function absoluteUrl(path = "/"): string {
  return new URL(path, SITE_URL + "/").toString();
}

/** 메타 설명은 검색 결과에 160자 안팎만 보인다. 문장 중간에서 자르면 끝에 …을 붙인다 */
export function clip(text: string, max = 150): string {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length <= max ? t : t.slice(0, max - 1).trimEnd() + "…";
}

type PageMetaInput = {
  title: string;
  description: string;
  /** canonical 경로. 검색 조건(?age=, ?page=)은 붙이지 않는다 */
  path: string;
  type?: "website" | "article" | "profile";
  /** article일 때 게시·수정일 (YYYY-MM-DD) */
  publishedTime?: string;
  modifiedTime?: string;
  authors?: string[];
  noindex?: boolean;
};

/**
 * 페이지 메타데이터. 레이아웃의 openGraph는 페이지가 openGraph를 쓰면 통째로 바뀌므로
 * 제목·설명·주소·이미지를 페이지마다 같이 채운다.
 */
export function pageMetadata(p: PageMetaInput): Metadata {
  const openGraph: Metadata["openGraph"] =
    p.type === "article"
      ? {
          type: "article",
          publishedTime: p.publishedTime,
          modifiedTime: p.modifiedTime,
          authors: p.authors,
        }
      : p.type === "profile"
        ? { type: "profile" }
        : { type: "website" };
  return {
    title: p.title,
    description: p.description,
    alternates: { canonical: p.path },
    openGraph: {
      ...openGraph,
      title: p.title,
      description: p.description,
      url: p.path,
      siteName: SITE_NAME,
      locale: "ko_KR",
      images: [OG_IMAGE],
    },
    twitter: { card: "summary_large_image", title: p.title, description: p.description },
    ...(p.noindex ? { robots: { index: false, follow: true } } : {}),
  };
}
