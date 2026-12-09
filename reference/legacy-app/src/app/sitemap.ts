import type { MetadataRoute } from "next";
import { listBriefings } from "@/lib/briefing/briefings";
import { absoluteUrl } from "@/lib/seo/site";
import { getSitemapIds } from "@/lib/seo/queries";
import { listStories } from "@/lib/story/stories";

/** 메뉴 페이지와 상세 페이지 전체. 2만 개 안팎이라 한 파일(최대 5만 개)에 담는다 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [ids, stories, briefings] = await Promise.all([getSitemapIds(), listStories(), listBriefings()]);
  const latest = ids.rollCalls.reduce<string | undefined>((m, r) => (r.date && (!m || r.date > m) ? r.date : m), undefined);

  const menu: MetadataRoute.Sitemap = [
    { url: absoluteUrl("/"), lastModified: latest, changeFrequency: "daily", priority: 1 },
    ...["/votes", "/members", "/parties", "/committees", "/map", "/district"].map((p) => ({
      url: absoluteUrl(p),
      lastModified: latest,
      changeFrequency: "daily" as const,
      priority: 0.9,
    })),
    { url: absoluteUrl("/stories"), changeFrequency: "weekly", priority: 0.8 },
    { url: absoluteUrl("/briefings"), changeFrequency: "weekly", priority: 0.8 },
    { url: absoluteUrl("/quiz"), changeFrequency: "monthly", priority: 0.6 },
    { url: absoluteUrl("/methodology"), changeFrequency: "monthly", priority: 0.7 },
    { url: absoluteUrl("/credits"), changeFrequency: "yearly", priority: 0.3 },
    { url: absoluteUrl("/support"), changeFrequency: "yearly", priority: 0.2 },
  ];

  const writing: MetadataRoute.Sitemap = [
    ...stories
      .filter((s) => s.meta.status === "published")
      .map((s) => ({
        url: absoluteUrl(`/stories/${s.slug}`),
        lastModified: s.meta.corrections.at(-1)?.date ?? s.meta.date,
        changeFrequency: "monthly" as const,
        priority: 0.8,
      })),
    ...briefings
      .filter((b) => b.meta.status === "published")
      .map((b) => ({
        url: absoluteUrl(`/briefings/${b.week}`),
        lastModified: b.meta.corrections.at(-1)?.date ?? b.meta.date,
        changeFrequency: "monthly" as const,
        priority: 0.7,
      })),
  ];

  const detail: MetadataRoute.Sitemap = [
    ...ids.parties.map((p) => ({ url: absoluteUrl(`/parties/${p.id}`), changeFrequency: "daily" as const, priority: 0.7 })),
    ...ids.committees.map((c) => ({ url: absoluteUrl(`/committees/${c.id}`), changeFrequency: "daily" as const, priority: 0.6 })),
    ...ids.members.map((m) => ({ url: absoluteUrl(`/members/${m.monaCd}`), changeFrequency: "weekly" as const, priority: 0.7 })),
    ...ids.rollCalls.map((r) => ({
      url: absoluteUrl(`/votes/${r.id}`),
      lastModified: r.date ?? undefined,
      changeFrequency: "monthly" as const,
      priority: 0.5,
    })),
    ...ids.bills.map((b) => ({
      url: absoluteUrl(`/bills/${b.billId}`),
      lastModified: b.date ?? undefined,
      changeFrequency: "monthly" as const,
      priority: 0.4,
    })),
  ];

  return [...menu, ...writing, ...detail];
}
