import createMDX from "@next/mdx";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // public 파일은 기본이 max-age=0이라 매번 서버에 다시 묻는다. 의원 사진은 표결 명단에서 수백 장을 미리 받으므로
  // 하루 동안은 묻지 않고 쓰고, 그 뒤 일주일은 쓰면서 뒤에서 새로 받는다(사진이 바뀌어도 하루 안에 반영)
  async headers() {
    return [
      {
        source: "/member-photos/:file*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      },
    ];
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
