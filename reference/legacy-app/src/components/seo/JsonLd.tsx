import { absoluteUrl, SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/seo/site";

type Thing = Record<string, unknown>;

/**
 * 구조화 데이터(schema.org JSON-LD). 검색엔진과 AI 검색이 페이지가 무엇을 다루는지 읽는다.
 * `<`를 <로 바꿔 글 안의 태그가 스크립트를 닫지 못하게 한다 (Next.js JSON-LD 안내).
 */
export function JsonLd({ data }: { data: Thing | Thing[] }) {
  const body = Array.isArray(data) ? { "@context": "https://schema.org", "@graph": data } : { "@context": "https://schema.org", ...data };
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(body).replace(/</g, "\\u003c") }}
    />
  );
}

export const ORG_ID = `${SITE_URL}/#organization`;
export const WEBSITE_ID = `${SITE_URL}/#website`;
export const DATASET_ID = `${SITE_URL}/#dataset`;

export const organizationLd: Thing = {
  "@type": "Organization",
  "@id": ORG_ID,
  name: SITE_NAME,
  url: SITE_URL,
  logo: absoluteUrl("/logo.png"),
};

export const websiteLd: Thing = {
  "@type": "WebSite",
  "@id": WEBSITE_ID,
  name: SITE_NAME,
  alternateName: "뷰포인트",
  url: SITE_URL,
  description: SITE_DESCRIPTION,
  inLanguage: "ko-KR",
  publisher: { "@id": ORG_ID },
  potentialAction: {
    "@type": "SearchAction",
    target: { "@type": "EntryPoint", urlTemplate: `${SITE_URL}/members?q={search_term_string}` },
    "query-input": "required name=search_term_string",
  },
};

/** 서비스가 다루는 데이터 묶음. 홈과 방법론에서 쓴다 */
export const datasetLd: Thing = {
  "@type": "Dataset",
  "@id": DATASET_ID,
  name: "국회 본회의 표결 기록 (20~22대)",
  description:
    "20대부터 22대까지 국회 본회의 기명 표결을 의원별로 모은 기록이에요. 표결 당시 정당, 표결 참여율, 정당 이탈률, 정당 결집도, 정당 간 일치율, 표결 지도를 함께 계산해요.",
  url: SITE_URL,
  inLanguage: "ko-KR",
  keywords: ["국회", "본회의", "표결", "국회의원", "정당", "법안", "22대 국회"],
  creator: { "@id": ORG_ID },
  isBasedOn: { "@type": "WebSite", name: "열린국회정보", url: "https://open.assembly.go.kr" },
  isAccessibleForFree: true,
  temporalCoverage: "2016-05-30/..",
  spatialCoverage: { "@type": "Country", name: "대한민국" },
  measurementTechnique: absoluteUrl("/methodology"),
};

/** 상세 페이지의 이동 경로. 마지막 항목은 지금 페이지다 */
export function breadcrumbLd(items: { name: string; path: string }[]): Thing {
  return {
    "@type": "BreadcrumbList",
    itemListElement: [{ name: "홈", path: "/" }, ...items].map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.name,
      item: absoluteUrl(it.path),
    })),
  };
}

/** 페이지 자체. about에는 페이지가 다루는 대상(의원·정당·법안)을 둔다 */
export function webPageLd(p: { path: string; name: string; description?: string; about?: Thing; type?: string }): Thing {
  return {
    "@type": p.type ?? "WebPage",
    "@id": absoluteUrl(p.path),
    url: absoluteUrl(p.path),
    name: p.name,
    description: p.description,
    inLanguage: "ko-KR",
    isPartOf: { "@id": WEBSITE_ID },
    ...(p.about ? { about: p.about } : {}),
  };
}
