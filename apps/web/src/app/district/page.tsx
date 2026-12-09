import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo/site";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { PlacePicker } from "@/components/district/PlacePicker";
import { Page, PageHeader, Section } from "@/components/page/Page";
import { PartyMark } from "@/components/party/PartyMark";
import { sidoLabel, sidoOrder, sigunguLabel } from "@/lib/district";
import { one } from "@/lib/format";
import { getDistrictExamples, getPlaceDistricts, getPlaceOptions, type PlaceDistrict } from "@/lib/queries";
import styles from "./district.module.scss";
import { InfoTip } from "@/components/help/InfoTip";
import { DistrictSkeleton } from "@/components/skeleton/PageSkeletons";

export const metadata: Metadata = pageMetadata({
  title: "우리 지역 국회의원",
  path: "/district",
  description:
    "시·도와 시·군·구를 고르면 우리 지역 국회의원과 그 의원의 본회의 표결 기록을 볼 수 있어요.",
});

type SP = Promise<Record<string, string | string[] | undefined>>;

/** 예시 선거구 (22대 키). 정치 1번지·접전지·당 대표급 정치인 지역구를 정당이 한쪽으로 쏠리지 않게 골랐다 */
const EXAMPLES = [
  "서울 종로구",
  "서울 동작구을",
  "서울 용산구",
  "서울 마포구을",
  "서울 도봉구갑",
  "인천 계양구을",
  "경기 성남시분당구갑",
  "경기 화성시을",
  "경기 하남시갑",
  "부산 북구갑",
  "대구 수성구갑",
  "전남광주통합특별시 해남군완도군진도군",
];

export default function DistrictPage({ searchParams }: { searchParams: SP }) {
  return (
    <Page>
      <PageHeader title="우리 지역 국회의원" />
      <Suspense fallback={<DistrictSkeleton />}>
        <DistrictContent searchParams={searchParams} />
      </Suspense>
    </Page>
  );
}

async function DistrictContent({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const sido = one(sp.sido);
  const sigungu = one(sp.sigungu);
  const dong = one(sp.dong);
  const options = await getPlaceOptions(sido, sigungu);
  const validSido = sido && options.sidos.includes(sido) ? sido : undefined;
  const validSigungu = validSido && sigungu && options.sigungus.includes(sigungu) ? sigungu : undefined;
  const place = validSido && validSigungu ? await getPlaceDistricts(validSido, validSigungu, dong) : null;
  const examples = await getDistrictExamples(EXAMPLES);

  return (
    <>
      <div className={styles.layout}>
        <div className={styles.side}>
          <PlacePicker
            examples={examples}
            sidos={[...options.sidos].sort((a, b) => sidoOrder(a) - sidoOrder(b)).map((s) => ({ value: s, label: sidoLabel(s) }))}
            sigungus={options.sigungus.map((s) => ({ value: s, label: sigunguLabel(s) }))}
            dongs={options.dongs.map((d) => ({ value: d.code, label: d.emd }))}
            showDong={!!place?.needsDong}
          />
        </div>

        <div className={styles.main}>
          {!place && <p className={styles.empty}>지역을 찾거나 고르면 이곳에 20~22대 지역구 의원이 나와요.</p>}

          {place?.needsDong && !place.dong && (
            <p className={styles.hint}>{sigunguLabel(validSigungu!)}는 선거구가 나뉘어 있어요. 읍면동까지 골라 주세요.</p>
          )}

          {place && place.results.length > 0 && (
            <Section
              title={
                place.dong
                  ? `${sidoLabel(place.dong.sido)} ${sigunguLabel(place.dong.sigungu)} ${place.dong.emd}`
                  : `${sidoLabel(validSido!)} ${sigunguLabel(validSigungu!)}`
              }
            >
              <div className={styles.ages}>
                {groupByAge(place.results).map(([age, list]) => (
                  <AgeBlock key={age} age={age} list={list} />
                ))}
              </div>
            </Section>
          )}
        </div>
      </div>

      <aside className={styles.notes}>
        <p>
          알아 두면 좋아요
          <InfoTip title="선거구 찾는 법">
            비례대표 의원은 특정 지역을 대표하지 않아서 여기에 나오지 않아요. 선거구 경계는 선거마다 바뀌어요. 지금의 행정동과 당시 선거구
            경계가 겹치는 면적으로 대수별 선거구를 찾았어요. 한 동이 두 선거구에 걸쳐 있으면 둘 다 보여 줘요.
          </InfoTip>
        </p>
        <ul>
          <li>
            출처: 선거구 구역은 「공직선거법」 별표 2를 옮긴 한국어 위키백과 「대한민국의 국회의원 선거구 목록」(CC BY-SA 4.0), 행정동
            경계는 <a href="https://github.com/vuski/admdongkor">admdongkor</a>(CC BY 4.0, 원자료 통계청 SGIS). 자세한 내용은{" "}
            <Link href="/methodology#district">방법론</Link>에 있어요.
          </li>
        </ul>
      </aside>
    </>
  );
}

function groupByAge(results: PlaceDistrict[]): [number, PlaceDistrict[]][] {
  const ages = [...new Set(results.map((r) => r.age))].sort((a, b) => b - a);
  return ages.map((a) => [a, results.filter((r) => r.age === a)]);
}

function AgeBlock({ age, list }: { age: number; list: PlaceDistrict[] }) {
  const split = list.length > 1;
  return (
    <section className={styles.age}>
      <h3>
        {age}대
        {split && (
          <InfoTip title="선거구가 여럿인 이유">
            {list.every((d) => d.partial)
              ? "구역표가 이 읍면동을 나눠 여러 선거구에 넣었어요. 리 단위 구역은 「공직선거법」 별표 2 원문에서 볼 수 있어요."
              : "이 동은 당시 선거구 경계에 걸쳐 있어요. 겹치는 면적 비율과 함께 보여 줘요."}
          </InfoTip>
        )}
      </h3>
      {list.map((d) => (
        <div key={d.district} className={styles.district}>
          <div className={styles.districtHead}>
            <strong>{d.label}</strong>
            {split && !d.partial && <span className={styles.share}>면적 {Math.round(d.share * 100)}%</span>}
            {d.approx && (
              <span className={styles.share}>
                추정
                <InfoTip title="추정한 선거구">
                  당시 경계 자료에 없던 땅(매립지·신도시 등)이라 같은 시군구에서 가장 가까운 선거구로 추정했어요.
                </InfoTip>
              </span>
            )}
          </div>
          <ul className={styles.members}>
            {d.members.map((m) => (
              <li key={m.monaCd}>
                <Link href={`/members/${m.monaCd}?age=${age}`} className={styles.member}>
                  <span className={styles.photo}>
                    {m.photo ? <Image src={m.photo} alt="" fill sizes="56px" /> : <span aria-hidden>{m.name.slice(0, 1)}</span>}
                  </span>
                  <span className={styles.memberText}>
                    <strong>{m.name}</strong>
                    <PartyMark name={m.partyName} logo={m.partyLogo} color={m.color} size="xs" />
                    {d.members.length > 1 && (
                      <span className={styles.term}>
                        {m.termStart ?? ""} ~ {m.termEnd ?? ""}
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            ))}
            {d.members.length === 0 && <li className={styles.note}>의원 정보가 없어요.</li>}
          </ul>
        </div>
      ))}
    </section>
  );
}
