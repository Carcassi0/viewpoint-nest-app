import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Page, PageHeader } from "@/components/page/Page";
import styles from "@/components/story/Story.module.scss";
import { storyComponents } from "@/components/story/StoryComponents";
import { isBriefingWeek, listBriefings, loadBriefing } from "@/lib/briefing/briefings";
import { weekLabel } from "@/lib/briefing/week";
import { breadcrumbLd, JsonLd } from "@/components/seo/JsonLd";
import { articleLd } from "@/lib/seo/describe";
import { pageMetadata } from "@/lib/seo/site";

type Params = Promise<{ week: string }>;

export async function generateStaticParams() {
  return (await listBriefings()).map((b) => ({ week: b.week }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { week } = await params;
  const b = isBriefingWeek(week) ? await loadBriefing(week) : null;
  if (!b) return {};
  const { meta } = b;
  return pageMetadata({
    title: meta.title,
    description: meta.summary,
    path: `/briefings/${week}`,
    type: "article",
    publishedTime: meta.date,
    modifiedTime: meta.corrections.at(-1)?.date,
    authors: meta.authors,
  });
}

export default async function BriefingPage({ params }: { params: Params }) {
  const { week } = await params;
  const b = isBriefingWeek(week) ? await loadBriefing(week) : null;
  if (!b) notFound();
  const { meta, Content } = b;

  return (
    <Page>
      <JsonLd
        data={[
          articleLd({
            path: `/briefings/${week}`,
            title: meta.title,
            summary: meta.summary,
            date: meta.date,
            modified: meta.corrections.at(-1)?.date,
            authors: meta.authors,
            type: "NewsArticle",
          }),
          breadcrumbLd([
            { name: "주간 브리핑", path: "/briefings" },
            { name: meta.title, path: `/briefings/${week}` },
          ]),
        ]}
      />
      <div className={styles.head}>
        <PageHeader title={meta.title} description={meta.summary} />
        <div className={styles.byline}>
          <span>{weekLabel(week)}</span>
          <span>글 {meta.authors.join(", ")}</span>
          <span>게시 {meta.date}</span>
        </div>
      </div>

      <article className={styles.prose}>
        <Content components={storyComponents(meta.asOf)} />
      </article>

      <footer className={styles.foot}>
        {meta.corrections.length > 0 && (
          <>
            <h2>정정</h2>
            <ul>
              {meta.corrections.map((c) => (
                <li key={c.date + c.text}>
                  {c.date}: {c.text}
                </li>
              ))}
            </ul>
          </>
        )}
        <p>
          브리핑의 숫자는 그 주 표결 데이터에서 뽑았고, 본문에 나온 숫자는 모두 그 데이터와 맞는지 자동으로 확인했어요. 집단 불참·갈린 표결의 기준은{" "}
          <Link href="/methodology">방법론</Link>에 있어요.
        </p>
      </footer>
    </Page>
  );
}
