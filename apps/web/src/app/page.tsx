import Link from 'next/link';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { InfoTip } from '@/components/help/InfoTip';
import { MapStrip } from '@/components/home/MapStrip';
import { Stat, StatGrid } from '@/components/page/Page';
import { PartyMark } from '@/components/party/PartyMark';
import { ResultTag, VoteTally } from '@/components/vote/VoteParts';
import { listBriefings } from '@/lib/briefing/briefings';
import { weekLabel } from '@/lib/briefing/week';
import { SIDO_LABEL } from '@/lib/district';
import {
    DEFAULT_AGE,
    getOverview,
    getParties,
    getRollCalls,
    getVoteMap,
} from '@/lib/queries';
import { listStories } from '@/lib/story/stories';
import styles from './home.module.scss';
import { HomeOverviewSkeleton } from '@/components/skeleton/PageSkeletons';
import type { Metadata } from 'next';
import {
    datasetLd,
    JsonLd,
    organizationLd,
    websiteLd,
} from '@/components/seo/JsonLd';
import { OG_IMAGE, SITE_DESCRIPTION, SITE_NAME, SITE_TITLE } from '@/lib/seo/site';

export const metadata: Metadata = {
    title: { absolute: SITE_TITLE },
    alternates: { canonical: '/' },
    openGraph: {
        type: 'website',
        url: '/',
        siteName: SITE_NAME,
        locale: 'ko_KR',
        title: SITE_TITLE,
        description: SITE_DESCRIPTION,
        images: [OG_IMAGE],
    },
};

/**
 * 홈. 서비스의 입구를 이렇게 배치한다.
 * 1) 우리 지역 의원 찾기(가장 개인적인 입구) 2) 새 글: 최신 주간 브리핑 + 기획
 * 3) 지금 대수 한눈에 4) 표결 지도 미리보기 + 정당 5) 최근 정당 간 대립 표결
 */
export default async function Home() {
    const [briefings, stories] = await Promise.all([
        listBriefings(),
        listStories(),
    ]);
    const briefing = briefings.find((b) => b.meta.status === 'published');
    const published = stories
        .filter((s) => s.meta.status === 'published')
        .slice(0, 3);

    return (
        <div className={styles.page}>
            <JsonLd data={[websiteLd, organizationLd, datasetLd]} />
            <h1 className="sr-only">{SITE_TITLE}</h1>
            <Link href="/quiz" className={styles.quiz}>
                <span className={styles.quizCards} aria-hidden>
                    <i />
                    <i />
                    <i />
                </span>
                <span className={styles.quizText}>
                    <strong>성향 테스트</strong>
                    <span>
                        국회에서 의견이 갈린 법안 12개에 찬반을 고르고, 실제
                        표결과 나의 선택을 비교해보세요.
                    </span>
                </span>
                <span className={styles.quizGo}>시작하기 →</span>
            </Link>

            {(briefing || published.length > 0) && (
                <section className={styles.block}>
                    <div className={styles.blockHead}>
                        <h2>새 글</h2>
                        <span className={styles.more}>
                            <Link href="/briefings">브리핑 전체</Link>
                            <Link href="/stories">기획 전체</Link>
                        </span>
                    </div>
                    <div className={styles.reads}>
                        {briefing && (
                            <Link
                                href={`/briefings/${briefing.week}`}
                                className={`${styles.read} ${styles.readMain}`}>
                                <h3>{briefing.meta.title}</h3>
                                <p>{briefing.meta.summary}</p>
                                <span className={styles.readMeta}>
                                    주간 브리핑 · {weekLabel(briefing.week)}
                                </span>
                            </Link>
                        )}
                        {published.map(({ slug, meta }) => (
                            <Link
                                key={slug}
                                href={`/stories/${slug}`}
                                className={styles.read}>
                                <h3>{meta.title}</h3>
                                <p>{meta.summary}</p>
                                <span className={styles.readMeta}>
                                    기획 · {meta.date}
                                </span>
                            </Link>
                        ))}
                    </div>
                </section>
            )}

            <Suspense fallback={<HomeOverviewSkeleton />}>
                <Overview />
            </Suspense>
        </div>
    );
}

async function Overview() {
    // 빌드 때 DB 없이도 셸을 만들 수 있게 요청 시점에 읽는다(결과는 queries.ts에서 캐시).
    await connection();
    const age = DEFAULT_AGE;
    const [o, splits, map, parties] = await Promise.all([
        getOverview(age),
        getRollCalls({ age, split: true, page: 1 }),
        getVoteMap(age),
        getParties(age),
    ]);
    return (
        <>
            {/* <section className={styles.block}>
                <h2>{age}대 국회 한눈에</h2>
                <StatGrid>
                    <Stat
                        label="본회의 기명 표결"
                        value={`${o.rollCalls.toLocaleString('ko-KR')}건`}
                        hint={o.lastDate ? `최근 ${o.lastDate}` : undefined}
                    />
                    <Stat
                        label="의원"
                        value={`${o.members}명`}
                        help="중도 사퇴·승계한 의원도 포함해요."
                    />
                    <Stat
                        label="정당 간 대립 표결"
                        value={`${o.splits.toLocaleString('ko-KR')}건`}
                        help="찬반 투표자가 10명 이상인 정당끼리 다수 의견이 갈린 표결이에요."
                    />
                    <Stat
                        label="의원별 기록"
                        value={`${o.withVotes.toLocaleString('ko-KR')}건`}
                        help="의원별 표결 기록이 있는 표결이에요."
                    />
                </StatGrid>
            </section> */}

            <div className={styles.split}>
                {map && (
                    <section className={styles.block}>
                        <div className={styles.blockHead}>
                            <h2>
                                표결 지도
                                <InfoTip title="표결 지도">
                                    본회의에서 비슷하게 투표한 의원일수록 가까이
                                    있어요. 가로 위치만 뜻이 있고, 세로는 점이
                                    겹치지 않게 쌓은 거예요. 점 색과 로고는
                                    {age}대 임기 중 마지막 소속 정당이고, 로고는
                                    그 정당 의원들의 가운데 위치에 달았어요.
                                </InfoTip>
                            </h2>
                            <Link href={`/map?age=${age}`}>지도 크게 보기</Link>
                        </div>
                        <Link
                            href={`/map?age=${age}`}
                            className={styles.mapCard}
                            aria-label={`${age}대 표결 지도 보기`}>
                            <MapStrip points={map.points} />
                        </Link>
                    </section>
                )}

                <section className={styles.block}>
                    <div className={styles.blockHead}>
                        <h2>
                            정당
                            <InfoTip title="결집도">
                                정당 안에서 표가 한쪽으로 얼마나 모였는지예요.
                                1에 가까울수록 소속 의원이 늘 같은 쪽을 골랐다는
                                뜻이에요.
                            </InfoTip>
                        </h2>
                        <Link href={`/parties?age=${age}`}>전체 보기</Link>
                    </div>
                    <ul className={styles.parties}>
                        {parties.slice(0, 6).map((p) => (
                            <li key={p.id}>
                                <Link href={`/parties/${p.id}?age=${age}`}>
                                    <PartyMark
                                        name={p.name}
                                        logo={p.logo}
                                        color={p.color}
                                        size="sm"
                                    />
                                    <span className={styles.num}>
                                        {p.members}명
                                    </span>
                                    <span className={styles.num}>
                                        결집도{' '}
                                        {p.cohesion == null
                                            ? '–'
                                            : p.cohesion.toFixed(2)}
                                    </span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                </section>
            </div>

            <section className={styles.block}>
                <div className={styles.blockHead}>
                    <h2>최근 정당 간 대립 표결</h2>
                    <Link href={`/votes?split=1`}>전체 보기</Link>
                </div>
                <ul className={styles.list}>
                    {splits.rows.slice(0, 6).map((r) => (
                        <li key={r.id}>
                            <Link href={`/votes/${r.id}`}>
                                <span className={styles.date}>{r.date}</span>
                                <span className={styles.name}>
                                    {r.billName}
                                </span>
                                <ResultTag result={r.result} />
                                <span className={styles.bar}>
                                    <VoteTally
                                        yea={r.yea}
                                        nay={r.nay}
                                        abstain={r.abstain}
                                        absent={r.absent}
                                        compact
                                    />
                                </span>
                            </Link>
                        </li>
                    ))}
                </ul>
            </section>
        </>
    );
}
