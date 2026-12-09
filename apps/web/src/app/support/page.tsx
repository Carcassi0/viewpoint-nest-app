import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo/site';
import Link from 'next/link';
import { Page, PageHeader } from '@/components/page/Page';
import { CopyAccount } from '@/components/support/CopyAccount';
import { SUPPORT_ACCOUNT } from '@/lib/support';
import styles from '@/components/support/Support.module.scss';
import { JsonLd } from '@/components/seo/JsonLd';

export const metadata: Metadata = pageMetadata({
    title: '후원',
    path: '/support',
    description:
        'ViewPoint는 국회 본회의 표결과 의안 기록을 모아 누구나 쉽게 볼 수 있게 정리해요. 후원은 이 기록을 계속 모으고 다듬는 데 써요.',
});

const USES = [
    {
        title: '기록 수집',
        body: '열린국회정보에서 표결, 의안, 위원회 기록을 날마다 받아 정리해요.',
    },
    {
        title: '서버 운영',
        body: '누구나 언제든 볼 수 있도록 사이트와 데이터베이스를 운영해요.',
    },
    {
        title: '분석과 새 기능',
        body: '표결 지도 같은 분석을 계산하고, 기록을 더 쉽게 보는 화면을 만들어요.',
    },
];

const FAQ = [
    {
        q: '계좌이체 말고 다른 방법도 있나요?',
        a: '지금은 계좌이체로만 받고 있어요.',
    },
    {
        q: '매달 후원할 수도 있나요?',
        a: '쓰시는 은행 앱에서 이 계좌로 자동이체를 등록하면 돼요.',
    },
];

export default function SupportPage() {
    return (
        <Page>
            <JsonLd
                data={{
                    '@type': 'FAQPage',
                    mainEntity: FAQ.map((f) => ({
                        '@type': 'Question',
                        name: f.q,
                        acceptedAnswer: { '@type': 'Answer', text: f.a },
                    })),
                }}
            />
            <PageHeader title="후원" />
            <div className={styles.layout}>
                <div className={styles.story}>
                    <section className={styles.block}>
                        <h2>후원금은 이렇게 써요</h2>
                        <ol className={styles.uses}>
                            {USES.map((u, i) => (
                                <li key={u.title}>
                                    <span className={styles.num} aria-hidden>
                                        {i + 1}
                                    </span>
                                    <div>
                                        <strong>{u.title}</strong>
                                        <p>{u.body}</p>
                                    </div>
                                </li>
                            ))}
                        </ol>
                    </section>

                    <section className={styles.block}>
                        <h2>후원과 상관없이 지키는 원칙</h2>
                        <ul className={styles.principles}>
                            <li>
                                모든 정당을 같은 형식, 같은 기준으로 보여 줘요.
                            </li>
                            <li>
                                기록에 있는 사실만 보여 주고, 왜 그렇게
                                투표했는지는 단정하지 않아요.
                            </li>
                            <li>
                                지표를 어떻게 계산했는지 모두 공개해요.{' '}
                                <Link href="/methodology">계산 방법 보기</Link>
                            </li>
                        </ul>
                    </section>
                </div>

                <aside
                    className={styles.card}
                    aria-labelledby="support-account">
                    <h2 id="support-account">계좌이체로 후원하기</h2>
                    <dl className={styles.account}>
                        <div>
                            <dt>은행</dt>
                            <dd>{SUPPORT_ACCOUNT.bank}</dd>
                        </div>
                        <div>
                            <dt>계좌번호</dt>
                            <dd className={styles.accountNumber}>
                                {SUPPORT_ACCOUNT.number}
                            </dd>
                        </div>
                    </dl>
                    <CopyAccount
                        bank={SUPPORT_ACCOUNT.bank}
                        number={SUPPORT_ACCOUNT.number}
                        holder={SUPPORT_ACCOUNT.holder}
                    />
                    <p className={styles.cardNote}>
                        금액은 정해져 있지 않아요. 원하는 만큼 보내 주세요.
                    </p>
                </aside>
            </div>

            <section className={`${styles.block} ${styles.faq}`}>
                <h2>자주 묻는 질문</h2>
                {FAQ.map((f) => (
                    <details key={f.q}>
                        <summary>{f.q}</summary>
                        <p>{f.a}</p>
                    </details>
                ))}
            </section>
        </Page>
    );
}
