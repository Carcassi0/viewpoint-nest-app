import { cacheLife } from "next/cache";
import { METRIC_TERMS } from "@/lib/metric-terms";
import { listBriefings } from "@/lib/briefing/briefings";
import { AGES, getOverview } from "@/lib/queries";
import { absoluteUrl, SITE_DESCRIPTION, SITE_NAME } from "@/lib/seo/site";
import { listStories } from "@/lib/story/stories";

/**
 * AI 검색·답변 서비스가 사이트를 빨리 이해하도록 돕는 안내 파일 (llms.txt 형식, https://llmstxt.org).
 * 화면 문구와 같은 라이팅 원칙(해요체, 사실만)을 따른다.
 */
export async function GET() {
  return new Response(await buildLlmsTxt(), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

async function buildLlmsTxt(): Promise<string> {
  "use cache";
  cacheLife("hours");
  const [overviews, stories, briefings] = await Promise.all([
    Promise.all(AGES.map(async (age) => ({ age, ...(await getOverview(age)) }))),
    listStories(),
    listBriefings(),
  ]);
  const n = (v: number) => v.toLocaleString("ko-KR");
  const link = (title: string, path: string, note?: string) => `- [${title}](${absoluteUrl(path)})${note ? `: ${note}` : ""}`;

  return [
    `# ${SITE_NAME}`,
    "",
    `> ${SITE_DESCRIPTION} 국회 열린국회정보의 본회의 기명 표결 기록을 의원 한 사람 한 사람의 찬성·반대·기권·불참으로 모아 보여 주는 서비스예요.`,
    "",
    "ViewPoint는 기록에 있는 사실만 보여 줘요. 표결의 이유나 의도는 단정하지 않고, 모든 정당을 같은 기준으로 계산해요. 표결 당시 정당은 위키백과의 당적 변동 기록으로 다시 정리했어요.",
    "",
    "## 숫자로 보는 기록",
    "",
    ...overviews.map(
      (o) =>
        `- ${o.age}대 국회: 본회의 기명 표결 ${n(o.rollCalls)}건, 의원 ${n(o.members)}명(중도 사퇴·승계 포함), 정당 간 대립 표결 ${n(o.splits)}건` +
        (o.lastDate ? ` (${o.lastDate} 표결까지)` : ""),
    ),
    "",
    "## 지표 정의",
    "",
    "- 정당 간 대립 표결: 찬반 투표자가 10명 이상인 정당끼리 다수 의견이 갈린 표결이에요.",
    ...METRIC_TERMS.map(([term, def]) => `- ${term}: ${def}`),
    `- 표결 지도: 비슷하게 투표한 의원일수록 가까이 놓은 그림이에요. 계산 방법은 방법론 페이지에 있어요.`,
    "",
    "## 주요 페이지",
    "",
    link("표결", "/votes", "본회의 표결 목록. 표결마다 의원별·정당별 찬성·반대·기권·불참을 볼 수 있어요"),
    link("의원", "/members", "20~22대 국회의원 목록과 의원별 표결 참여율·정당 이탈률"),
    link("정당", "/parties", "정당별 결집도와 정당 간 일치율"),
    link("위원회", "/committees", "22대 상임위원회 구성과 위원회 안건"),
    link("표결 지도", "/map", "표결 기록으로 그린 의원 위치 지도"),
    link("우리 지역", "/district", "사는 지역으로 지역구 국회의원 찾기"),
    link("방법론", "/methodology", "모든 지표의 정의와 계산 기준, 데이터의 한계"),
    link("자료 출처", "/credits", "데이터와 이미지의 출처·라이선스"),
    "",
    "## 기획",
    "",
    ...stories.filter((s) => s.meta.status === "published").map((s) => link(s.meta.title, `/stories/${s.slug}`, s.meta.summary)),
    "",
    "## 주간 브리핑",
    "",
    ...briefings.filter((b) => b.meta.status === "published").map((b) => link(b.meta.title, `/briefings/${b.week}`, b.meta.summary)),
    "",
    "## Optional",
    "",
    "- 개별 표결 주소: /votes/{표결 번호}, 의안 주소: /bills/{의안 ID}, 의원 주소: /members/{국회의원 코드}, 정당 주소: /parties/{정당 번호}",
    link("전체 페이지 목록 (sitemap)", "/sitemap.xml"),
    "- 원자료: 국회 열린국회정보 https://open.assembly.go.kr (출처표시)",
    "- 인용할 때는 페이지 주소와 기준일(표결 날짜, 글의 기준일)을 함께 적어 주세요.",
    "",
  ].join("\n");
}
