import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/seo/site";

/**
 * 검색엔진과 AI 검색·답변 서비스 모두에 열어 둔다(GEO). 이름을 따로 적은 봇은 `*` 규칙을 읽지 않으므로
 * 같은 규칙 묶음에 함께 넣는다.
 */
const AI_AND_SEARCH_BOTS = [
  // 검색엔진
  "Googlebot",
  "Bingbot",
  "Yeti", // 네이버
  "Daumoa", // 다음
  "DuckDuckBot",
  "Applebot",
  // AI 검색·답변
  "OAI-SearchBot",
  "ChatGPT-User",
  "GPTBot",
  "Claude-SearchBot",
  "Claude-User",
  "ClaudeBot",
  "PerplexityBot",
  "Perplexity-User",
  "Google-Extended",
  "Applebot-Extended",
  "CCBot",
  "*",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: AI_AND_SEARCH_BOTS,
        allow: "/",
        // 검색어 자동완성 API만 막는다. 디자인 점검·공유받은 결과 페이지는 noindex 메타로 빼므로
        // 그 메타를 읽을 수 있게 크롤링은 열어 둔다
        disallow: ["/api/"],
      },
    ],
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
