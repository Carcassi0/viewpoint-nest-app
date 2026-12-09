import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo/site";
import Link from "next/link";
import { Suspense } from "react";
import { VoteMap } from "@/components/charts/VoteMap";
import { FilterBar, SelectFilter } from "@/components/filters/Filters";
import { Page, PageHeader, Section } from "@/components/page/Page";
import { ResultTag } from "@/components/vote/VoteParts";
import { one } from "@/lib/format";
import { partyLegend, partyMedians } from "@/lib/map/view";
import { AGES, DEFAULT_AGE, getDividingVotes, getVoteMap, parseMapOptions, type DividingVote } from "@/lib/queries";
import styles from "./map.module.scss";
import { InfoTip } from "@/components/help/InfoTip";
import { MapSkeleton } from "@/components/skeleton/PageSkeletons";

export const metadata: Metadata = pageMetadata({
  title: "표결 지도",
  path: "/map",
  description:
    "본회의 표결 기록으로 그린 국회의원 지도예요. 비슷하게 투표한 의원일수록 가까이 있어요.",
});

type SP = Promise<Record<string, string | string[] | undefined>>;

export default function MapPage({ searchParams }: { searchParams: SP }) {
  return (
    <Page>
      <PageHeader title="표결 지도" />
      <Suspense fallback={<MapSkeleton />}>
        <MapContent searchParams={searchParams} />
      </Suspense>
    </Page>
  );
}

async function MapContent({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const age = (AGES as readonly number[]).includes(Number(one(sp.age))) ? Number(one(sp.age)) : DEFAULT_AGE;
  const options = parseMapOptions(sp);
  const d2 = options.dims === 2;
  const [map, dividing] = await Promise.all([getVoteMap(age, options), getDividingVotes(age, options)]);

  return (
    <>
      <FilterBar>
        <SelectFilter
          param="age"
          label="대수"
          defaultValue={String(DEFAULT_AGE)}
          options={AGES.map((a) => ({ value: String(a), label: `${a}대` }))}
        />
      </FilterBar>
      {!map ? (
        <p>{age}대 표결 지도를 아직 계산하지 않았어요.</p>
      ) : (
        <>
          <div className={styles.layout}>
            <VoteMap
              label={`${age}대 국회의원 표결 지도`}
              searchable
              options={options}
              points={map.points.map((p) => ({
                id: p.monaCd,
                name: p.name,
                party: { name: p.partyName, color: p.color, logo: p.logo },
                detail: "",
                href: `/members/${p.monaCd}?age=${age}`,
                x: p.x,
                y: p.y,
                fill: p.color,
              }))}
              legend={partyLegend(map.points)}
              markers={partyMedians(map.points)}
              note={
                <>
                  본회의에서 비슷하게 투표한 의원일수록 가까이 있어요.
                  {d2 ? "" : " 가로 위치만 뜻이 있고, 세로는 점이 겹치지 않게 쌓은 거예요."} 축은 표결 기록으로 계산해서 진보·보수 같은
                  이름을 붙이지 않았어요. 점 색은 {age}대 임기 중 마지막 소속 정당이에요. 점을 누르면 의원 페이지로 가요.
                </>
              }
            />
            <div className={styles.side}>
              <dl className={styles.facts}>
                <Fact
                  label="지도에 놓인 의원"
                  value={`${map.points.length}명`}
                  hint={map.excluded ? `찬반 20건 미만 ${map.excluded}명 빠짐` : undefined}
                />
                <Fact
                  label="사용한 표결"
                  value={`${map.model.rollCallsUsed.toLocaleString("ko-KR")}건`}
                  hint={`전체 ${map.model.rollCallsTotal.toLocaleString("ko-KR")}건 중`}
                  help={
                    options.boycottNay
                      ? "소수 의견이 2.5% 이상인 표결만 써요. 정당 집단 불참을 반대로 세면서 소수 의견이 늘어나 기본 지도보다 쓰는 표결이 많아요. 기권·불참은 계산에서 빼요."
                      : "소수 의견이 2.5% 이상인 표결만 써요. 표결 대부분은 거의 만장일치라 지도 계산에 쓰지 않고, 기권·불참·집단 불참도 계산에서 빼요."
                  }
                />
                <Fact
                  label="정분류율"
                  value={`${map.model.correctClass.toFixed(1)}%`}
                  help={`찬반 투표 중 모형이 맞힌 비율이에요.${d2 ? " 2차원 모형 값이에요." : ""}`}
                />
                <Fact label="APRE" value={map.model.apre.toFixed(3)} help="'모두 다수 쪽'으로 찍을 때보다 줄어든 오류 비율이에요." />
              </dl>
              <p className={styles.notes}>
                읽을 때 알아 두면 좋아요
                <InfoTip title="지도 읽는 법">
                  대수끼리 비교할 수 없어요. 대수마다 따로 계산해서 같은 좌표라도 뜻이 달라요. 축의 방향(+/−)은 원래 정해져 있지 않아서
                  대수마다 기준을 정해 고정했어요. 오른쪽·왼쪽에 특별한 뜻은 없어요.
                </InfoTip>
                <br />
                {map.model.computedAt} 계산 · <Link href="/methodology#vote-map">계산 방법</Link>
              </p>
            </div>
          </div>

          {d2 ? (
            <>
              <Section
                title="가로(1차원)로 가르는 표결"
                help="분할선이 세로에 가까워서 의원을 주로 왼쪽·오른쪽으로 나누는 표결이에요. 소수 의견이 20명 이상이고 분할선이 지도 안쪽을 지나는 표결을, 모형이 잘 맞힌 순서(PRE)로 골랐어요."
              >
                <DividingList votes={dividing.dim1} dims={2} />
              </Section>
              <Section
                title="세로(2차원)로 가르는 표결"
                help="분할선이 가로에 가까워서 의원을 주로 위·아래로 나누는 표결이에요. 2차원이 무엇을 가르는지 보여 줘요. 고르는 기준은 가로로 가르는 표결과 같아요."
              >
                <DividingList votes={dividing.dim2} dims={2} />
              </Section>
            </>
          ) : (
            <Section
              title="의원을 가장 잘 가르는 표결"
              help="지도의 가로축이 무엇을 가르는지 보여 주는 표결이에요. 찬반이 나뉘는 위치가 지도 안쪽에 있고 소수 의견이 20명 이상인 표결을, 모형이 잘 맞힌 순서(PRE)로 골랐어요."
            >
              <DividingList votes={dividing.dim1} dims={1} />
            </Section>
          )}
        </>
      )}
    </>
  );
}

/** 지도 밑 모형 숫자. 상자 격자 대신 한 줄로 흐르게 둔다(좁으면 줄바꿈) */
function Fact({ label, value, hint, help }: { label: string; value: string; hint?: string; help?: string }) {
  return (
    <div className={styles.fact}>
      <dt>
        {label}
        {help && <InfoTip title={label}>{help}</InfoTip>}
      </dt>
      <dd>
        <strong className="tabular-nums">{value}</strong>
        {hint && <span>{hint}</span>}
      </dd>
    </div>
  );
}

function DividingList({ votes, dims }: { votes: DividingVote[]; dims: 1 | 2 }) {
  if (!votes.length) return <p className={styles.empty}>의원을 뚜렷하게 가르는 표결이 없어요.</p>;
  return (
    <ol className={styles.cards}>
      {votes.map((v) => (
        <li key={v.id}>
          <Link href={`/votes/${v.id}`} className={styles.card}>
            <span className={styles.cardHead}>
              <ResultTag result={v.result} />
              <span className="tabular-nums">{v.date}</span>
            </span>
            <strong className={styles.cardTitle}>{v.billName}</strong>
            <span className={styles.cardMeta}>
              <span>
                소수 의견 <b className="tabular-nums">{v.minority}명</b>
              </span>
              {dims === 1 && (
                <span>
                  분할점 <b className="tabular-nums">{v.m1.toFixed(2)}</b>
                </span>
              )}
              <span>
                PRE <b className="tabular-nums">{v.pre?.toFixed(2) ?? "–"}</b>
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
