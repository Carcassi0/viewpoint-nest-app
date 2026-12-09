import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactElement, ReactNode } from "react";
import styles from "@/components/story/Story.module.scss";
import { storyComponents } from "@/components/story/StoryComponents";
import landing from "@/components/story/landing/Landing.module.scss";
import { StorySections } from "@/components/story/landing/sections";
import { LandingRoot, StorySection } from "@/components/story/landing/StorySection";
import { isStorySlug, listStories, loadStory } from "@/lib/story/stories";
import { breadcrumbLd, JsonLd } from "@/components/seo/JsonLd";
import { articleLd } from "@/lib/seo/describe";
import { pageMetadata } from "@/lib/seo/site";

type Params = Promise<{ slug: string }>;

export async function generateStaticParams() {
  return (await listStories()).map((s) => ({ slug: s.slug }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  if (!isStorySlug(slug)) return {};
  const { meta } = await loadStory(slug);
  return pageMetadata({
    title: meta.title,
    description: meta.summary,
    path: `/stories/${slug}`,
    type: "article",
    publishedTime: meta.date,
    modifiedTime: meta.corrections.at(-1)?.date,
    authors: meta.authors,
    noindex: meta.status === "draft",
  });
}

export default async function StoryPage({ params }: { params: Params }) {
  const { slug } = await params;
  if (!isStorySlug(slug)) notFound();
  const { meta, Content } = await loadStory(slug);

  // MDX 본문을 함수로 불러 맨 위 요소 목록을 받는다 (wrapper로는 본문이 한 덩어리로 와서 h2로 나눌 수 없다)
  const tree = Content({ components: storyComponents(meta.asOf) }) as ReactElement<{ children?: ReactNode }>;
  const body = tree.props.children;

  const end = (
    <StorySection id="end" kind="end">
      <div className={styles.foot}>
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
          숫자를 어떻게 계산했는지는 <Link href="/methodology">방법론</Link>에 있어요. 글의 숫자는 기준일에 멈춰 있어서, 의원·정당 페이지의
          최신 숫자와 다를 수 있어요.
        </p>
        <p>
          <Link href="/stories">다른 기획 보기</Link>
        </p>
      </div>
    </StorySection>
  );

  return (
    <LandingRoot>
      <JsonLd
        data={[
          articleLd({
            path: `/stories/${slug}`,
            title: meta.title,
            summary: meta.summary,
            date: meta.date,
            modified: meta.corrections.at(-1)?.date,
            authors: meta.authors,
          }),
          breadcrumbLd([
            { name: "기획", path: "/stories" },
            { name: meta.title, path: `/stories/${slug}` },
          ]),
        ]}
      />
      <StorySection id="top" kind="hero">
        <div className={landing.hero}>
          <h1>{meta.title}</h1>
          <p className={landing.summary}>{meta.summary}</p>
          {meta.tags.length > 0 && (
            <ul className={landing.tags}>
              {meta.tags.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          )}
          <div className={landing.byline}>
            <span>글 {meta.authors.join(", ")}</span>
            <span>게시 {meta.date}</span>
            <span>데이터 기준일 {meta.asOf}</span>
          </div>
          {meta.status === "draft" && (
            <p className={styles.draft} role="note">
              검수 전 초안이에요. 사람이 숫자와 문장을 확인하기 전이라 바뀔 수 있어요.
            </p>
          )}
          <span className={landing.cue} aria-hidden>
            아래로
          </span>
        </div>
      </StorySection>

      <article className={`${styles.prose} ${landing.prose}`}>
        <StorySections tail={end}>{body}</StorySections>
      </article>
    </LandingRoot>
  );
}
