import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo/site";
import Link from "next/link";
import { Page, PageHeader } from "@/components/page/Page";
import styles from "@/components/story/Story.module.scss";
import { listBriefings, listBriefingWeeks } from "@/lib/briefing/briefings";
import { weekLabel } from "@/lib/briefing/week";

export const metadata: Metadata = pageMetadata({
  title: "주간 브리핑",
  path: "/briefings",
  description:
    "한 주 동안 국회 본회의에서 처리한 표결을 정리한 글이에요.",
});

export default async function BriefingsPage() {
  const [list, weeks] = await Promise.all([listBriefings(), listBriefingWeeks()]);
  const briefings = new Map(list.map((b) => [b.week, b.meta]));
  // 데이터를 모은 주 목록(최신 주 먼저). 브리핑이 없는 주도 빠짐없이 보여 준다.
  const rows = weeks.length ? weeks : [...briefings.keys()].map((week) => ({ week, rollCalls: -1, plenaryDays: [] as string[] }));
  return (
    <Page>
      <PageHeader
        title="주간 브리핑"
      />
      {rows.length === 0 ? (
        <p>아직 브리핑이 없어요.</p>
      ) : (
        <ul className={styles.list}>
          {rows.map(({ week, rollCalls }) => {
            const meta = briefings.get(week);
            if (meta) {
              return (
                <li key={week}>
                  <Link href={`/briefings/${week}`} className={styles.card}>
                    <h2>{meta.title}</h2>
                    <p>{meta.summary}</p>
                    <div className={styles.byline}>
                      <span>{weekLabel(week)}</span>
                      <span>게시 {meta.date}</span>
                    </div>
                  </Link>
                </li>
              );
            }
            return (
              <li key={week} className={styles.emptyWeek}>
                <span>{weekLabel(week)}</span>
                <span>{rollCalls === 0 ? "본회의 표결 없음" : "준비 중"}</span>
              </li>
            );
          })}
        </ul>
      )}
    </Page>
  );
}
