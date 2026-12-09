import type { Metadata } from 'next';
import { pageMetadata } from "@/lib/seo/site";
import Link from 'next/link';
import { Suspense } from 'react';
import { DataTable } from '@/components/data-table/DataTable';
import { Page, PageHeader } from '@/components/page/Page';
import { PartyMark } from '@/components/party/PartyMark';
import { ListSkeleton } from '@/components/skeleton/PageSkeletons';
import { type CommitteeSummary, getCommittees } from '@/lib/committee/queries';
import styles from './committee.module.scss';

export const metadata: Metadata = pageMetadata({
  title: "위원회",
  path: "/committees",
  description:
    "22대 국회 상임위원회의 위원 구성과 위원회에 올라온 안건을 볼 수 있어요.",
});

export default function CommitteesPage() {
    return (
        <Page>
            <PageHeader title="상임위원회" />
            <Suspense fallback={<ListSkeleton filters={0} rows={17} />}>
                <CommitteesContent />
            </Suspense>
        </Page>
    );
}

async function CommitteesContent() {
    const rows = await getCommittees();
    return (
        <DataTable<CommitteeSummary>
            rows={rows}
            rowKey={(r) => r.id}
            empty="위원회 정보를 아직 받지 않았어요."
            columns={[
                {
                    key: 'name',
                    header: '위원회',
                    primary: true,
                    cell: (r) => (
                        <Link
                            href={`/committees/${r.id}`}
                            className={styles.name}>
                            {r.name}
                        </Link>
                    ),
                },
                {
                    key: 'chair',
                    header: '위원장',
                    cell: (r) =>
                        r.chair ? (
                            <span className={styles.chair}>
                                <PartyMark
                                    name={r.chair.partyName}
                                    logo={r.chair.partyLogo}
                                    color={r.chair.color}
                                    size="xs"
                                />
                                <Link href={`/members/${r.chair.monaCd}`}>
                                    {r.chair.name}
                                </Link>
                            </span>
                        ) : (
                            '–'
                        ),
                },
                {
                    key: 'members',
                    header: '위원',
                    align: 'end',
                    cell: (r) => (
                        <span className="tabular-nums">
                            {r.members}명
                            {r.seatsLimit != null &&
                                r.seatsLimit !== r.members && (
                                    <span className={styles.sub}>
                                        {' '}
                                        / 정수 {r.seatsLimit}명
                                    </span>
                                )}
                        </span>
                    ),
                },
                {
                    key: 'pending',
                    header: '계류 의안',
                    align: 'end',
                    cell: (r) => `${r.pending.toLocaleString('ko-KR')}건`,
                },
                {
                    key: 'processed',
                    header: '처리 의안',
                    align: 'end',
                    cell: (r) => `${r.processed.toLocaleString('ko-KR')}건`,
                },
            ]}
        />
    );
}
