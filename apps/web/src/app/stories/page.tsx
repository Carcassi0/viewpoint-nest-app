import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo/site";
import Link from "next/link";
import styles from "@/components/story/StoryList.module.scss";
import { listStories, storyChapters } from "@/lib/story/stories";

export const metadata: Metadata = pageMetadata({
  title: "기획",
  path: "/stories",
  description:
    "국회 본회의 표결 기록을 한 주제로 깊게 살펴본 글이에요.",
});

/** 기획 목록. 가장 최근 글을 크게, 나머지는 카드로. 글마다 장 차례를 미리 보여 준다 */
export default async function StoriesPage() {
  const stories = await listStories();
  const withChapters = await Promise.all(stories.map(async (s) => ({ ...s, chapters: await storyChapters(s.slug) })));
  const [lead, ...rest] = withChapters;

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>기획</h1>
      {!lead ? (
        <p className={styles.empty}>아직 글이 없어요.</p>
      ) : (
        <>
          <Link href={`/stories/${lead.slug}`} className={styles.lead}>
            <div className={styles.leadText}>
              <h2>
                {lead.meta.title} {lead.meta.status === "draft" && <span className={styles.badge}>검수 전</span>}
              </h2>
              <p className={styles.summary}>{lead.meta.summary}</p>
              <Meta date={lead.meta.date} asOf={lead.meta.asOf} tags={lead.meta.tags} />
            </div>
            {lead.chapters.length > 0 && (
              <ol className={styles.chapters} aria-label="차례">
                {lead.chapters.map((c, i) => (
                  <li key={c}>
                    <span className={styles.num}>{String(i + 1).padStart(2, "0")}</span>
                    {c}
                  </li>
                ))}
              </ol>
            )}
          </Link>

          {rest.length > 0 && (
            <ul className={styles.grid}>
              {rest.map(({ slug, meta, chapters }) => (
                <li key={slug}>
                  <Link href={`/stories/${slug}`} className={styles.card}>
                    <h2>
                      {meta.title} {meta.status === "draft" && <span className={styles.badge}>검수 전</span>}
                    </h2>
                    <p className={styles.summary}>{meta.summary}</p>
                    {chapters.length > 0 && <p className={styles.chapterLine}>{chapters.join(" · ")}</p>}
                    <Meta date={meta.date} asOf={meta.asOf} tags={meta.tags} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

function Meta({ date, asOf, tags }: { date: string; asOf: string; tags: string[] }) {
  return (
    <div className={styles.meta}>
      {tags.length > 0 && (
        <ul className={styles.tags}>
          {tags.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      )}
      <span>게시 {date}</span>
      <span>데이터 기준일 {asOf}</span>
    </div>
  );
}
