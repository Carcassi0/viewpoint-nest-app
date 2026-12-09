import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { MemberCard, MemberGrid } from '@/components/member/MemberCard';
import {
    Page,
    PageHeader,
    Section,
    Stat,
    StatGrid,
} from '@/components/page/Page';
import { CommitteeDetailSkeleton } from '@/components/skeleton/PageSkeletons';
import { breadcrumbLd, JsonLd, webPageLd } from '@/components/seo/JsonLd';
import { committeeDescription, committeeLd } from '@/lib/seo/describe';
import { pageMetadata } from '@/lib/seo/site';
import { type CommitteeBill, getCommittee } from '@/lib/committee/queries';
import styles from '../committee.module.scss';

type Params = Promise<{ id: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
    const { id } = await params;
    const d = /^\d+$/.test(id) ? await getCommittee(id) : null;
    if (!d) return { title: '위원회' };
    return pageMetadata({ title: d.name, path: `/committees/${id}`, description: committeeDescription(d) });
}

export default function CommitteePage({ params }: { params: Params }) {
    return (
        <Page>
            <Suspense fallback={<CommitteeDetailSkeleton />}>
                <CommitteeContent params={params} />
            </Suspense>
        </Page>
    );
}

const kstDate = (iso: string) =>
    new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });

async function CommitteeContent({ params }: { params: Params }) {
    const { id } = await params;
    if (!/^\d+$/.test(id)) notFound();
    const d = await getCommittee(id);
    if (!d) notFound();
    const asOf = kstDate(d.fetchedAt);

    return (
        <>
            <JsonLd
                data={[
                    webPageLd({ path: `/committees/${id}`, name: d.name, description: committeeDescription(d), about: committeeLd(d) }),
                    breadcrumbLd([
                        { name: '위원회', path: '/committees' },
                        { name: d.name, path: `/committees/${id}` },
                    ]),
                ]}
            />
            <PageHeader title={d.name} />

            <Section
                title="위원"
                help={`열린국회정보 위원회 위원 명단을 ${asOf}에 받은 기준이에요. 위원장, 간사, 위원 차례로 보여 줘요.`}>
                <MemberGrid>
                    {d.members.map((m, i) => (
                        <MemberCard
                            key={m.monaCd}
                            href={`/members/${m.monaCd}?age=${d.age}`}
                            priority={i < 6}
                            m={{
                                ...m,
                                district:
                                    m.role === '위원'
                                        ? m.district
                                        : [m.role, m.district]
                                              .filter(Boolean)
                                              .join(' · '),
                            }}
                        />
                    ))}
                </MemberGrid>
            </Section>

            <Section title="표결 지도">
                <div className={styles.placeholder}>
                    <p>위원회 위원들의 표결 지도를 준비하고 있어요.</p>
                </div>
            </Section>

            <Section
                title="계류 의안"
                aside={
                    <span className={styles.count}>
                        {d.pendingTotal.toLocaleString('ko-KR')}건
                    </span>
                }
                help="이 위원회에 회부되어 아직 처리되지 않은 의안이에요. 최근에 회부된 의안부터 20건까지 보여 줘요.">
                <BillList bills={d.pending} kind="pending" />
            </Section>

            <Section
                title="최근 처리 의안"
                aside={
                    <span className={styles.count}>
                        {d.processedTotal.toLocaleString('ko-KR')}건
                    </span>
                }
                help="이 위원회 소관으로 처리가 끝난 의안이에요. 최근에 처리된 의안부터 20건까지 보여 줘요.">
                <BillList bills={d.processed} kind="processed" />
            </Section>
        </>
    );
}

function BillList({
    bills,
    kind,
}: {
    bills: CommitteeBill[];
    kind: 'pending' | 'processed';
}) {
    if (!bills.length)
        return (
            <p className={styles.empty}>
                {kind === 'pending'
                    ? '계류 중인 의안이 없어요.'
                    : '처리한 의안이 없어요.'}
            </p>
        );
    return (
        <ul className={styles.bills}>
            {bills.map((b) => (
                <li key={b.billId}>
                    <Link href={`/bills/${b.billId}`}>{b.name}</Link>
                    <span className={styles.meta}>
                        {kind === 'processed' ? (
                            <>
                                {b.result && (
                                    <span className={styles.result}>
                                        {b.result}
                                    </span>
                                )}
                                {b.processedAt && <> · {b.processedAt} 처리</>}
                                {b.predecessor && (
                                    <> · {b.predecessor}에서 처리</>
                                )}
                            </>
                        ) : (
                            <>
                                {b.referredAt
                                    ? `${b.referredAt} 회부`
                                    : b.proposedAt && `${b.proposedAt} 제안`}
                            </>
                        )}
                        {b.proposer && <> · {b.proposer}</>}
                    </span>
                </li>
            ))}
        </ul>
    );
}
