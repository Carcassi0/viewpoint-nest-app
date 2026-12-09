import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BillSummary } from "@/components/bill/BillSummary";
import { BillTimeline } from "@/components/bill/BillTimeline";
import { Page, PageHeader, Section } from "@/components/page/Page";
import { BillDetailSkeleton } from "@/components/skeleton/PageSkeletons";
import { ResultTag, VoteTally } from "@/components/vote/VoteParts";
import { getBill } from "@/lib/bill/queries";
import styles from "./bill.module.scss";
import { breadcrumbLd, JsonLd, webPageLd } from "@/components/seo/JsonLd";
import { billDescription, billLd } from "@/lib/seo/describe";
import { absoluteUrl, pageMetadata } from "@/lib/seo/site";

type Params = Promise<{ billId: string }>;

const validId = (id: string) => /^[A-Za-z0-9_]{6,64}$/.test(id);

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { billId } = await params;
  const d = validId(billId) ? await getBill(billId) : null;
  if (!d) return { title: "의안" };
  return pageMetadata({ title: d.billName, path: `/bills/${billId}`, description: billDescription(d) });
}

export default function BillPage({ params }: { params: Params }) {
  return (
    <Page>
      <Suspense fallback={<BillDetailSkeleton />}>
        <BillContent params={params} />
      </Suspense>
    </Page>
  );
}

async function BillContent({ params }: { params: Params }) {
  const { billId } = await params;
  if (!validId(billId)) notFound();
  const d = await getBill(billId);
  if (!d) notFound();
  const status = d.pending ? "계류 중" : (d.finalResult ?? d.result);

  return (
    <>
      <JsonLd
        data={[
          webPageLd({ path: `/bills/${billId}`, name: d.billName, description: billDescription(d), about: { "@id": absoluteUrl(`/bills/${billId}`) + "#legislation" } }),
          billLd(d),
          breadcrumbLd([
            ...(d.committeeId && d.committee ? [{ name: d.committee, path: `/committees/${d.committeeId}` }] : [{ name: "표결", path: "/votes" }]),
            { name: d.billName, path: `/bills/${billId}` },
          ]),
        ]}
      />
      <PageHeader
        title={d.billName}
        description={
          <>
            <span className={styles.facts}>
              <ResultTag result={status} />
              <span>{d.age}대</span>
              {d.proposedAt && <span>{d.proposedAt} 제안</span>}
              {d.committeeId ? <Link href={`/committees/${d.committeeId}`}>{d.committee}</Link> : d.committee && <span>{d.committee}</span>}
            </span>
            {d.proposer && <>{d.proposer} 제안. </>}
            {d.detailUrl && (
              <a href={d.detailUrl} target="_blank" rel="noreferrer" className={styles.ext}>
                의안정보시스템에서 보기 ↗
              </a>
            )}
          </>
        }
      />

      {d.summary ? (
        <Section title="제안 이유와 주요 내용">
          <BillSummary summary={d.summary} />
        </Section>
      ) : (
        !d.hasDetails && <p className={styles.note}>제안 이유와 자세한 처리 경과를 아직 받지 않았어요.</p>
      )}

      <Section title="처리 경과">
        <BillTimeline d={d} />
        {/* 위원회·본회의 결과에 없는 최종 결과(철회 등)는 따로 적는다 */}
        {!d.pending && d.finalResult && d.finalResult !== d.committeeResult && d.finalResult !== (d.plenaryResult ?? d.result) && (
          <p className={styles.final}>
            최종 처리 · {d.finalResult}
            {d.processedAt && <> · {d.processedAt}</>}
          </p>
        )}
      </Section>

      {d.rollCalls.length > 0 && (
        <Section title="본회의 표결">
          <ul className={styles.rollCalls}>
            {d.rollCalls.map((rc) => (
              <li key={rc.id}>
                <span className={styles.rcHead}>
                  <ResultTag result={rc.result} />
                  {rc.date && <span className="tabular-nums">{rc.date}</span>}
                </span>
                <VoteTally yea={rc.yea} nay={rc.nay} abstain={rc.abstain} absent={rc.absent} />
                <Link href={`/votes/${rc.id}`} className={styles.more}>
                  의원별 표결 보기
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}
