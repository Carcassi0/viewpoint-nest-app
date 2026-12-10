import createMDX from "@next/mdx";
import type { NextConfig } from "next";

const API_URL = (process.env.API_URL ?? "http://localhost:4000").replace(/\/$/, "");

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // 의원 사진은 API가 국회 이미지 서버에서 받아 줄여 준다(GET /members/:monaCd/photo, 캐시·ETag 포함).
  // DB의 members.photo 값(/member-photos/{monaCd}.webp)은 그대로 두고 같은 주소를 API로 넘긴다.
  async rewrites() {
    return [{ source: "/member-photos/:monaCd.webp", destination: `${API_URL}/members/:monaCd/photo` }];
  },
};

// 글(content/stories/*.mdx)은 페이지가 아니라 import로 읽는다. 그래서 pageExtensions는 그대로 둔다.
// Turbopack에서는 플러그인을 이름(문자열)으로 넘겨야 한다.
const withMDX = createMDX({
  options: {
    remarkPlugins: ["remark-gfm"],
  },
});

export default withMDX(nextConfig);
