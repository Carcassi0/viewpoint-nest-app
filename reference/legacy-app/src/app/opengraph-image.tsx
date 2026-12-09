import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { SITE_TITLE, SITE_URL } from "@/lib/seo/site";

/**
 * 링크를 공유할 때 보이는 대표 이미지. 빌드할 때 한 번 만든다.
 *
 * 이미지 렌더러(satori)는 Wanted Sans 원본의 GSUB 표를 읽지 못해서, 이 이미지에 쓰는 글자만 남기고
 * GSUB·GPOS를 뺀 글꼴(_og/, SIL OFL 1.1)을 쓴다. 이미지 문구를 바꾸면 같은 글자로 다시 만든다:
 *   pyftsubset node_modules/wanted-sans/fonts/ttf/WantedSans-Bold.ttf --text="<한글 문구>" \
 *     --unicodes="U+0020-007E,U+00B7,U+2014" --layout-features='' --drop-tables+=GSUB,GPOS,GDEF \
 *     --output-file=src/app/_og/WantedSans-Bold-og.ttf   (Medium도 같게)
 */
export const alt = SITE_TITLE;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  // 동기로 읽어야 빌드 때 정적 파일로 만들어진다(비동기 파일 읽기는 요청 시점 렌더링으로 넘어간다)
  const root = process.cwd();
  const bold = readFileSync(join(root, "src/app/_og/WantedSans-Bold-og.ttf"));
  const medium = readFileSync(join(root, "src/app/_og/WantedSans-Medium-og.ttf"));
  const logo = readFileSync(join(root, "public/logo.png"));
  const logoSrc = `data:image/png;base64,${logo.toString("base64")}`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "88px 96px",
          background: "#ffffff",
          color: "#111111",
          fontFamily: "Wanted Sans",
        }}>
        <img src={logoSrc} width={424} height={81} alt="" />
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ fontSize: 84, fontWeight: 700, letterSpacing: -2 }}>국회 표결 기록</div>
          <div style={{ fontSize: 38, fontWeight: 500, color: "#555555" }}>
            20대부터 22대까지 본회의 표결을 의원·법안·정당별로
          </div>
        </div>
        <div style={{ display: "flex", fontSize: 28, fontWeight: 500, color: "#888888" }}>{new URL(SITE_URL).host}</div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Wanted Sans", data: bold, weight: 700, style: "normal" },
        { name: "Wanted Sans", data: medium, weight: 500, style: "normal" },
      ],
    },
  );
}
