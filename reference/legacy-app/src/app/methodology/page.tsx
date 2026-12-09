import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo/site";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { Page, PageHeader, Section } from "@/components/page/Page";
import { PartyMark } from "@/components/party/PartyMark";
import { BOYCOTT, BOYCOTT_SENSITIVITY, CONTESTED } from "@/lib/methodology";
import { pct } from "@/lib/format";
import { getMapFits, getMethodologyStats } from "@/lib/queries";
import styles from "./methodology.module.scss";
import { Scroller } from "@/components/scroll/Scroller";
import { Loading, SkTable } from "@/components/skeleton/Skeletons";
import { breadcrumbLd, DATASET_ID, datasetLd, JsonLd, webPageLd } from "@/components/seo/JsonLd";
import { METRIC_TERMS } from "@/lib/metric-terms";
import { absoluteUrl } from "@/lib/seo/site";

export const metadata: Metadata = pageMetadata({
  title: "방법론",
  path: "/methodology",
  description:
    "ViewPoint의 지표 정의와 계산 기준이에요. 표결 당시 정당, 표결 참여율, 정당 이탈률, 정당 결집도, 정당 간 일치율, 정당 집단 불참, 표결 지도를 어떻게 계산하는지와 데이터의 한계를 적었어요.",
});

const TOC = [
  { id: "party-at-vote", label: "표결 당시 정당" },
  { id: "participation", label: "표결 참여율" },
  { id: "deviation", label: "정당 이탈률" },
  { id: "cohesion", label: "정당 결집도" },
  { id: "agreement", label: "정당 간 일치율" },
  { id: "boycott", label: "정당 집단 불참" },
  { id: "contested", label: "갈린 표결" },
  { id: "vote-map", label: "표결 지도" },
  { id: "district", label: "우리 지역 의원 찾기" },
  { id: "limits", label: "데이터의 한계" },
  { id: "upcoming", label: "준비 중인 지표" },
];

function Block({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <div id={id} className={styles.anchor}>
      <Section title={title}>{children}</Section>
    </div>
  );
}

export default function MethodologyPage() {
  return (
    <Page>
      <JsonLd
        data={[
          webPageLd({ path: "/methodology", name: "방법론", about: { "@id": DATASET_ID } }),
          datasetLd,
          {
            "@type": "DefinedTermSet",
            "@id": absoluteUrl("/methodology") + "#terms",
            name: "ViewPoint 지표 정의",
            hasDefinedTerm: METRIC_TERMS.map(([name, description]) => ({ "@type": "DefinedTerm", name, description })),
          },
          breadcrumbLd([{ name: "방법론", path: "/methodology" }]),
        ]}
      />
      <PageHeader title="방법론" />
      <nav aria-label="목차">
        <ul className={styles.toc}>
          {TOC.map((t) => (
            <li key={t.id}>
              <a href={`#${t.id}`}>{t.label}</a>
            </li>
          ))}
        </ul>
      </nav>

      <Block id="party-at-vote" title="표결 당시 정당">
        <p className={styles.body}>
          열린국회정보의 의원별 표결 자료에는 표결 당시 정당이 아니라 <strong>지금</strong> 정당이 적혀 있어요. 그래서 위키백과 「대한민국
          제N대 국회의원 목록」의 당선 정당과 탈당·입당·합당 기록으로 의원마다 어느 기간에 어느 정당이었는지 정리하고, 표결 날짜에 속한
          정당을 표결 당시 정당으로 써요. 정당 숫자는 모두 이 정당을 기준으로 계산해요. 원자료를 고친 내용은{" "}
          <Link href="/credits">자료 출처</Link>에 있어요.
        </p>
      </Block>

      <Block id="participation" title="표결 참여율">
        <p className={styles.body}>
          임기 중 본회의 기명 표결에서 찬성·반대·기권 중 하나를 누른 비율이에요. 불참은 참여하지 않은 것으로 세요. 정당 집단 불참 때의
          불참도 똑같이 불참으로 세고, 의원 페이지에 그 건수를 따로 보여 줘요.
        </p>
      </Block>

      <Block id="deviation" title="정당 이탈률">
        <p className={styles.body}>
          의원이 찬성이나 반대를 누른 표결 가운데, 표결 당시 정당의 다수 의견(찬성과 반대 중 많은 쪽)과 다르게 투표한 비율이에요. 기권·불참,
          무소속이던 기간, 정당 안에서 찬반이 같은 수였던 표결은 계산에서 빼요.
        </p>
      </Block>

      <Block id="cohesion" title="정당 결집도">
        <p className={styles.body}>
          정당 안에서 표가 한쪽으로 얼마나 모였는지 보여 줘요. 표결마다 |찬성 − 반대| ÷ (찬성 + 반대)를 구해 평균했어요(Rice 지수). 1이면
          모든 표결에서 소속 의원이 같은 쪽을 골랐다는 뜻이에요. 찬반을 누른 의원이 2명 이상인 표결만 세요.
        </p>
      </Block>

      <Block id="agreement" title="정당 간 일치율">
        <p className={styles.body}>
          두 정당 모두 다수 의견이 있는 표결(정당마다 찬반 투표자 5명 이상)에서 두 정당의 다수 의견이 같은 쪽이던 비율이에요. 함께 표결한
          건수가 20건이 안 되는 정당끼리는 보여 주지 않아요.
        </p>
      </Block>

      <Block id="boycott" title="정당 집단 불참">
        <p className={styles.body}>
          한 정당의 의원 대부분이 같은 표결에 함께 불참할 때가 있어요. 이런 불참을 보통 불참과 똑같이 다루면, 정당끼리 크게 갈린 표결이
          오히려 한쪽으로 쏠린 것처럼 보여요. 그래서 표결과 정당마다 아래 세 조건을 모두 만족하면 <strong>정당 집단 불참</strong>으로 봐요.
        </p>
        <ol className={styles.rules}>
          <li>표결 당시 그 정당 소속 의원이 {BOYCOTT.minMembers}명 이상</li>
          <li>그중 {pct(BOYCOTT.partyAbsentRate, 0)} 이상이 불참</li>
          <li>
            나머지 의원 전체의 불참은 {pct(BOYCOTT.othersAbsentRateBelow, 0)} 미만. 출석이 전반적으로 낮은 날을 집단 불참으로 잘못 보지
            않으려는 조건이에요.
          </li>
        </ol>
        <p className={styles.body}>
          화면에서는 집단 불참을 보통 불참과 나눠 보여 줘요. 표결 지도에서는 집단 불참을 찬성이나 반대로 바꾸지 않고 계산에서 빼요(결측).
          반대로 봤을 때 결과가 어떻게 달라지는지도 <a href="#vote-map">아래에 함께</a> 적었어요. 쟁점 요약도 같은 방식을 따라요.
        </p>
        <p className={styles.body}>
          <strong>왜 불참했는지는 판단하지 않아요.</strong> 표결 기록만으로는 퇴장인지 다른 이유인지 알 수 없어요. 예를 들어 2018년 7월 26일
          정의당의 집단 불참은 소속 의원의 장례 기간과 겹쳐요. 그래서 &lsquo;퇴장&rsquo; 대신 &lsquo;집단 불참&rsquo;이라고 불러요.
        </p>
        <Suspense
          fallback={
            <Loading>
              <SkTable rows={6} />
            </Loading>
          }
        >
          <BoycottStats />
        </Suspense>
      </Block>

      <Block id="contested" title="갈린 표결">
        <p className={styles.body}>
          본회의 표결은 대부분 만장일치에 가까워요. 쟁점 요약이나 표결 지도처럼 의원 사이의 차이를 볼 때는, 아래 중 하나 이상에 해당하는
          &lsquo;갈린 표결&rsquo;을 따로 골라 써요.
        </p>
        <ul className={styles.rules}>
          <li>반대와 기권을 합한 수가 찬성·반대·기권 합의 {pct(CONTESTED.dissentRate, 0)} 이상</li>
          <li>찬반 투표자가 {CONTESTED.splitMinVoters}명 이상인 정당들 사이에 다수 의견이 갈림 (표결 목록의 &lsquo;정당 간 대립&rsquo;)</li>
          <li>한 정당 이상이 집단 불참</li>
        </ul>
        <Suspense
          fallback={
            <Loading>
              <SkTable rows={6} />
            </Loading>
          }
        >
          <ContestedStats />
        </Suspense>
      </Block>

      <Block id="vote-map" title="표결 지도">
        <p className={styles.body}>
          표결 지도는 본회의 기명 표결 기록만으로 의원 사이의 거리를 추정한 그림이에요. 미국 의회 분석에서 널리 쓰는 W-NOMINATE(Poole &amp;
          Rosenthal, R <code>wnominate</code> 패키지)를 대수마다 따로 돌려요. 비슷하게 투표한 의원일수록 가까이 놓이고, 표결마다 찬성과
          반대가 나뉘는 위치(분할점)도 함께 계산돼요.
        </p>
        <ul className={styles.rules}>
          <li>
            찬성과 반대만 써요. 기권·불참·정당 집단 불참은 계산에서 빼요(결측, 집단 불참을 반대로 본 지도는 예외). 무기명 표결은 기록이 없어
            쓰지 않아요.
          </li>
          <li>
            소수 의견이 2.5%가 안 되는 표결(거의 만장일치)은 의원을 구분해 주지 못해서 빼요. 그래서 표결 대부분은 계산에 쓰이지 않아요.
          </li>
          <li>찬반을 누른 표결이 20건이 안 되는 의원은 지도에 넣지 않아요.</li>
          <li>
            <strong>기본은 1차원이에요.</strong> 2차원 모형도 계산했지만 더 설명해 주는 부분이 작고(아래 표의 APRE 차이), 22·20대에서는 집단
            불참을 반대로 보는 식으로 가정을 조금만 바꿔도 2차원 축이 전혀 다른 축이 돼요(아래 표의 2차원 상관). 1차원은 가정을 바꿔도 거의
            같아요(아래 표의 1차원 상관). 그래서 처음에는 1차원 지도를 보여 주고, 지도 위 단추로 2차원을 골라 볼 수 있게 했어요.
          </li>
          <li>
            <strong>집단 불참을 반대로 본 지도도 고를 수 있어요.</strong> 기본 지도는 정당 집단 불참을 계산에서 빼요. 단추를 누르면 집단
            불참을 반대표로 넣어 다시 계산한 지도가 나와요. 1차원과 2차원 모두에 쓸 수 있어요. 불참한 이유는 기록만으로 알 수 없어서 어느
            쪽이 맞다고 정하지 않았어요.
          </li>
          <li>
            <strong>축에 이름을 붙이지 않아요.</strong> 1차원은 표결을 가장 잘 설명하도록 계산된 방향일 뿐, 진보·보수 같은 뜻을 정해 두지
            않았어요. 축이 무엇을 가르는지 궁금하면 <Link href="/map">표결 지도</Link> 아래의 &lsquo;의원을 가장 잘 가르는 표결&rsquo;을
            보세요.
          </li>
          <li>
            축의 방향(+/−)은 원래 정해져 있지 않아요. 다시 계산할 때마다 뒤집히지 않도록, 그 대수에서 의석이 가장 많은 정당(임기 중 마지막
            소속 기준, 20~22대 모두 더불어민주당)의 의원 한 명이 있는 쪽을 +(오른쪽)로 정했어요. 의석수라는 정해진 규칙일 뿐 해석이
            아니에요. 2차원은 그 대수에서 2차원 좌표의 크기가 가장 큰 의원 쪽을 +(위)로 정했어요. 이것도 해석이 아니에요.
          </li>
          <li>대수마다 따로 계산해서 다른 대수의 좌표와 비교할 수 없어요.</li>
          <li>
            표결 상세의 분할점과 &lsquo;예측과 다르게 투표한 의원&rsquo;은 표결마다 계산된 값(중간점, 확산)으로 구하고, 패키지의 분류 결과와
            같은지 확인했어요.
          </li>
        </ul>
        <Suspense
          fallback={
            <Loading>
              <SkTable rows={6} />
            </Loading>
          }
        >
          <MapFits />
        </Suspense>
      </Block>

      <Block id="district" title="우리 지역 의원 찾기">
        <p className={styles.body}>
          선거구 구역은 「공직선거법」 별표 2 「국회의원지역선거구구역표」를 옮긴 한국어 위키백과 「대한민국의 국회의원 선거구 목록」(CC
          BY-SA 4.0)에서, 대수마다 그 선거구를 쓰던 때의 판을 골라 읽어요. 구역표는 읍면동 이름으로 적혀 있는데, 법을 고칠 때의 이름과
          그보다 앞선 이름이 섞여 있어요. 그래서 여러 시점의 행정동 경계(
          <a href="https://github.com/vuski/admdongkor">admdongkor</a>, CC BY 4.0, 원자료 통계청 SGIS 공공누리 제1유형)에서 이름마다 맞는
          경계를 찾아 선거구 모양을 만들어요.
        </p>
        <p className={styles.body}>
          지금의 행정동을 고르면, 그 동과 대수별 선거구 경계가 겹치는 면적으로 그 대수의 선거구를 찾아요. 그래서 동 하나만 골라도 20~22대
          의원이 모두 나와요. 겹치는 면적이 10%가 안 되는 선거구는 경계 자료끼리의 작은 차이로 보고 빼요. 같은 시군구의 선거구가 있으면 다른
          시군구 선거구도 빼요(하천 경계를 판마다 다르게 그려서 생기는 겹침).
        </p>
        <ul className={styles.rules}>
          <li>한 동이 당시 선거구 경계에 걸쳐 있으면 두 선거구를 겹치는 면적 비율과 함께 보여 줘요.</li>
          <li>구역표가 읍면동을 리 단위로 나눈 곳(예: 화성시 봉담읍 일부)은 걸친 선거구를 모두 보여 줘요.</li>
          <li>당시 경계 자료에 없던 땅(매립지 등)은 같은 시군구에서 가장 가까운 선거구로 추정하고 &lsquo;추정&rsquo;이라고 표시해요.</li>
          <li>위키백과 표의 오타와 의원 자료의 표기 차이는 근거와 함께 보정 파일(data/district/corrections.json)에 적었어요.</li>
        </ul>
      </Block>

      <Block id="quiz" title="성향 테스트">
        <p className={styles.body}>
          22대 본회의에서 정당끼리 다수 의견이 갈린 표결 가운데 12건을 골라, 내 답과 실제 표를 견줘요. 정당 집단 불참이 있던 표결은 고르지
          않았고, 한 분야에서 2건까지만 골랐어요. 문항 설명과 찬성·반대 쪽 생각은 의안의 제안이유·주요내용을 바탕으로 썼어요.
        </p>
        <ul className={styles.rules}>
          <li>
            정당과 같은 비율: 내가 찬성이나 반대를 고른 문항 중, 표결 당시 그 정당 다수 의견과 같은 쪽인 문항의 비율이에요. 그 표결에서 집단
            불참한 정당은 그 문항을 빼고 세요.
          </li>
          <li>
            의원과 같은 비율: 나와 의원 모두 찬성이나 반대를 고른 문항 중 같은 쪽인 비율이에요. 의원의 기권·불참과 그 문항 때 의원이 아니던
            경우는 빼고, 견줄 문항이 6개가 안 되는 의원은 순위에 넣지 않아요.
          </li>
          <li>22대 현직 의원만 견줘요. 의원의 정당은 지금 소속 정당이에요.</li>
          <li>계산은 내 브라우저에서만 하고, 답은 어디에도 보내거나 저장하지 않아요. 결과 링크에는 일치도만 담겨요.</li>
          <li>지난 표결과 견준 것일 뿐, 누구를 뽑으라는 추천이 아니에요.</li>
        </ul>
      </Block>

      <Block id="limits" title="데이터의 한계">
        <ul className={styles.rules}>
          <li>인사 안건처럼 무기명으로 투표한 표결은 의원별 기록이 없어 다루지 않아요.</li>
          <li>위원회 표결은 다루지 않아요. 본회의 기명 표결만 다뤄요.</li>
          <li>수정안 표결과 원안 표결을 나누지 않고 의안마다 표결 한 건으로 봐요(열린국회정보가 주는 방식).</li>
          <li>표결 당시 정당은 위키백과 기록으로 다시 정리한 것이라 틀린 곳이 있을 수 있어요.</li>
        </ul>
      </Block>

      <Block id="upcoming" title="준비 중인 지표">
        <ul className={`${styles.rules} ${styles.pending}`}>
          <li>쟁점별 투표 요약: 같은 쟁점의 표결을 묶어 의원이 어떻게 투표했는지 보여 줄 거예요.</li>
        </ul>
      </Block>
    </Page>
  );
}

async function BoycottStats() {
  await connection();
  const { boycottsByParty, sensitivity } = await getMethodologyStats(BOYCOTT_SENSITIVITY);
  const ages = [...new Set(sensitivity.map((s) => s.age))];
  return (
    <>
      <h3 className={styles.note}>대수·정당별 집단 불참 표결 수</h3>
      <Scroller axis="x">
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">대수</th>
              <th scope="col">정당</th>
              <th scope="col" className={styles.num}>
                표결 수
              </th>
            </tr>
          </thead>
          <tbody>
            {boycottsByParty.map((r) => (
              <tr key={`${r.age}-${r.partyName}-${r.logo}`}>
                <td>{r.age}대</td>
                <td>
                  <PartyMark name={r.partyName} logo={r.logo} color={r.color} size="xs" />
                </td>
                <td className={styles.num}>{r.n.toLocaleString("ko-KR")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Scroller>

      <h3 className={styles.note} style={{ marginTop: 24 }}>
        기준을 바꾸면: 정당 불참 비율 기준별 건수 (표결 × 정당, 다른 조건은 그대로)
      </h3>
      <Scroller axis="x">
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">대수</th>
              {BOYCOTT_SENSITIVITY.map((t) => (
                <th key={t} scope="col" className={styles.num}>
                  {pct(t, 0)} 이상
                  {t === BOYCOTT.partyAbsentRate ? " (기준)" : ""}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ages.map((age) => (
              <tr key={age}>
                <td>{age}대</td>
                {BOYCOTT_SENSITIVITY.map((t) => (
                  <td key={t} className={styles.num}>
                    {(sensitivity.find((s) => s.age === age && Math.abs(s.threshold - t) < 1e-9)?.n ?? 0).toLocaleString("ko-KR")}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Scroller>
    </>
  );
}

async function ContestedStats() {
  await connection();
  const { ages } = await getMethodologyStats(BOYCOTT_SENSITIVITY);
  return (
    <>
      <p className={styles.note}>한 표결이 여러 기준에 함께 해당할 수 있어서, 기준별 합이 갈린 표결 수보다 클 수 있어요.</p>
      <Scroller axis="x">
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">대수</th>
              <th scope="col" className={styles.num}>
                전체 표결
              </th>
              <th scope="col" className={styles.num}>
                갈린 표결
              </th>
              <th scope="col" className={styles.num}>
                반대·기권 {pct(CONTESTED.dissentRate, 0)} 이상
              </th>
              <th scope="col" className={styles.num}>
                정당 간 대립
              </th>
              <th scope="col" className={styles.num}>
                집단 불참
              </th>
            </tr>
          </thead>
          <tbody>
            {ages.map((a) => (
              <tr key={a.age}>
                <td>
                  <Link href={`/votes?age=${a.age}`}>{a.age}대</Link>
                </td>
                <td className={styles.num}>{a.rollCalls.toLocaleString("ko-KR")}</td>
                <td className={styles.num}>
                  {a.contested.toLocaleString("ko-KR")} ({pct(a.contested / a.rollCalls, 0)})
                </td>
                <td className={styles.num}>{a.dissent.toLocaleString("ko-KR")}</td>
                <td className={styles.num}>{a.partySplit.toLocaleString("ko-KR")}</td>
                <td className={styles.num}>
                  <Link href={`/votes?age=${a.age}&boycott=1`}>{a.boycott.toLocaleString("ko-KR")}</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Scroller>
    </>
  );
}

const VARIANT_LABEL: Record<string, string> = {
  base: "기본",
  boycott_nay: "집단 불참 = 반대",
  lop05: "소수 의견 5% 미만 제외",
  base_2d: "2차원",
  boycott_nay_2d: "2차원, 집단 불참 = 반대",
};

async function MapFits() {
  await connection();
  const fits = await getMapFits();
  if (!fits.length) return <p className={styles.note}>표결 지도를 아직 계산하지 않았어요.</p>;
  const n = (v: number | null | undefined, d = 3) => (v === null || v === undefined ? "–" : v.toFixed(d));
  return (
    <>
      <h3 className={styles.note}>모형 적합도와 민감도</h3>
      <p className={styles.note}>
        정분류율: 찬반 투표 중 모형이 맞힌 비율. APRE: &lsquo;모두 다수 쪽에 투표한다&rsquo;고 찍을 때보다 틀린 수가 줄어든 비율. 2차원
        모형은 1차원·2차원 값을 함께 적었어요. 1차원 상관: 같은 대수 기본 모형과 1차원 좌표가 얼마나 닮았는지(상관계수). 2차원 상관: 집단
        불참을 반대로 본 2차원 모형과 2차원 기본 모형의 2차원 좌표가 얼마나 닮았는지.
      </p>
      <Scroller axis="x">
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">대수</th>
              <th scope="col">모형</th>
              <th scope="col" className={styles.num}>
                의원 · 표결
              </th>
              <th scope="col" className={styles.num}>
                정분류율
              </th>
              <th scope="col" className={styles.num}>
                APRE
              </th>
              <th scope="col" className={styles.num}>
                1차원 상관
              </th>
              <th scope="col" className={styles.num}>
                2차원 상관
              </th>
            </tr>
          </thead>
          <tbody>
            {fits.map((f) => (
              <tr key={`${f.age}-${f.variant}`}>
                <td>{f.age}대</td>
                <td>{VARIANT_LABEL[f.variant] ?? f.variant}</td>
                <td className={styles.num}>
                  {f.legislators} · {f.rollCallsUsed.toLocaleString("ko-KR")}/{f.rollCallsTotal.toLocaleString("ko-KR")}
                </td>
                <td className={styles.num}>{f.correctClass.map((v) => `${n(v, 1)}%`).join(" / ")}</td>
                <td className={styles.num}>{f.apre.map((v) => n(v)).join(" / ")}</td>
                <td className={styles.num}>{f.variant === "base" ? "–" : n(f.r1)}</td>
                <td className={styles.num}>{n(f.r2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Scroller>
    </>
  );
}
