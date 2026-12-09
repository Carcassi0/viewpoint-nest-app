import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DataTable } from "@/components/data-table/DataTable";
import {
  FilterBar,
  SelectFilter,
  ToggleFilter,
} from "@/components/filters/Filters";
import { UrlPagination } from "@/components/filters/UrlPagination";
import { InfoTip } from "@/components/help/InfoTip";
import { MemberLinks } from "@/components/member/MemberLinks";
import { METRIC_HELP, MetricHelp } from "@/components/metric/MetricHelp";
import { Page, PageHeader, ResultCount, Section } from "@/components/page/Page";
import { PartyMark } from "@/components/party/PartyMark";
import { BoycottTag, ChoiceTag, ResultTag } from "@/components/vote/VoteParts";
import { CHOICE_LABEL, one, parsePage, pct } from "@/lib/format";
import {
  getMember,
  getMemberVotes,
  PAGE_SIZE,
  type MemberVoteRecord,
  parseMapOptions,
} from "@/lib/queries";
import styles from "./member.module.scss";
import { ContextMap } from "@/components/map/ContextMap";
import { MemberDetailSkeleton } from "@/components/skeleton/PageSkeletons";
import { breadcrumbLd, JsonLd, webPageLd } from "@/components/seo/JsonLd";
import { memberDescription, memberLd } from "@/lib/seo/describe";
import { absoluteUrl, pageMetadata } from "@/lib/seo/site";

type Params = Promise<{ monaCd: string }>;
type SP = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const { monaCd } = await params;
  const m = await getMember(monaCd);
  if (!m || !m.terms.length) return { title: "의원" };
  return pageMetadata({
    title: m.name,
    path: `/members/${monaCd}`,
    type: "profile",
    description: memberDescription(m),
  });
}

export default function MemberPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SP;
}) {
  return (
    <Page>
      <Suspense fallback={<MemberDetailSkeleton />}>
        <MemberContent params={params} searchParams={searchParams} />
      </Suspense>
    </Page>
  );
}

async function MemberContent({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SP;
}) {
  const { monaCd } = await params;
  const sp = await searchParams;
  const m = await getMember(monaCd);
  if (!m || !m.terms.length) notFound();

  const ages = m.terms.map((t) => t.age);
  const age = ages.includes(Number(one(sp.age)))
    ? Number(one(sp.age))
    : ages[0];
  const term = m.terms.find((t) => t.age === age)!;
  const onlyDeviations = one(sp.dev) === "1";
  const page = parsePage(sp.page);
  const { rows, total } = await getMemberVotes(monaCd, age, {
    onlyDeviations,
    page,
  });
  const memberships = m.memberships.filter((x) => x.age === age);
  const current = memberships.at(-1);

  return (
    <>
      <JsonLd
        data={[
          webPageLd({ type: "ProfilePage", path: `/members/${monaCd}`, name: m.name, description: memberDescription(m), about: { "@id": absoluteUrl(`/members/${monaCd}`) + "#person" } }),
          memberLd(m),
          breadcrumbLd([
            { name: "의원", path: "/members" },
            { name: m.name, path: `/members/${monaCd}` },
          ]),
        ]}
      />
      <div className={styles.top}>
        <div className={styles.profile}>
          <div className={styles.photo}>
            {m.photo ? (
              <Image
                src={m.photo}
                alt={`${m.name} 의원 사진`}
                fill
                sizes="(min-width: 1280px) 240px, (min-width: 768px) 160px, 104px"
                priority
              />
            ) : (
              <span aria-hidden>{m.name.slice(0, 1)}</span>
            )}
          </div>
          <div className={styles.info}>
            <PageHeader
              title={
                <>
                  {m.name}
                  {m.nameHanja && (
                    <span className={styles.hanja}>{m.nameHanja}</span>
                  )}
                </>
              }
              description={
                <span className={styles.meta}>
                  {current && (
                    <PartyMark
                      name={current.partyName}
                      logo={current.logo}
                      color={current.color}
                      size="xs"
                    />
                  )}
                  <span>{term.district ?? "–"}</span>
                  {term.reelection && <span>{term.reelection}</span>}
                  {m.birthDate && <span>{m.birthDate.slice(0, 4)}년생</span>}
                </span>
              }
            />
            <MemberLinks name={m.name} links={m.links} />
            {ages.length > 1 && (
              <div className={styles.age}>
                <FilterBar>
                  <SelectFilter
                    param="age"
                    label="대수"
                    defaultValue={String(ages[0])}
                    options={ages.map((a) => ({
                      value: String(a),
                      label: `${a}대`,
                    }))}
                  />
                </FilterBar>
              </div>
            )}
          </div>
        </div>

        <div className={styles.stats}>
          <dl className={styles.figures}>
            <div>
              <dt>
                표결 참여율
                <InfoTip title="표결 참여율">
                  {METRIC_HELP["표결 참여율"]}
                </InfoTip>
              </dt>
              <dd className={`${styles.figure} tabular-nums`}>
                {pct(term.participation)}
              </dd>
              <dd className={styles.note}>
                {term.total.toLocaleString("ko-KR")}건 중 불참 {term.absent}건
                {term.boycottAbsent > 0 && (
                  <> (정당 집단 불참 {term.boycottAbsent}건)</>
                )}
              </dd>
            </div>
            <div>
              <dt>
                정당 이탈률
                <InfoTip title="정당 이탈률">
                  {METRIC_HELP["정당 이탈률"]}
                </InfoTip>
              </dt>
              <dd className={`${styles.figure} tabular-nums`}>
                {pct(term.deviationRate)}
              </dd>
              <dd className={styles.note}>
                정당 다수와 다르게 투표 {term.deviations}회
              </dd>
            </div>
          </dl>
          <ChoiceSplit
            parts={[
              { key: "yea", label: "찬성", n: term.yea },
              { key: "nay", label: "반대", n: term.nay },
              { key: "abstain", label: "기권", n: term.abstain },
              { key: "absent", label: "불참", n: term.absent },
            ]}
          />
          <Section title="소속 정당">
            <ol className={styles.timeline}>
              {memberships.map((x) => (
                <li key={`${x.partyId}-${x.start}`}>
                  <PartyMark
                    name={x.partyName}
                    logo={x.logo}
                    color={x.color}
                    size="xs"
                  />
                  <span className={styles.period}>
                    {x.start} ~ {x.end ?? "현재"}
                  </span>
                </li>
              ))}
            </ol>
            <p className={styles.source}>
              출처: 위키백과 「대한민국 제{age}대 국회의원 목록」의 당적 변동
              기록을 다시 정리 (CC BY-SA 4.0)
            </p>
          </Section>
        </div>
      </div>

      <Section title="표결 지도">
        <ContextMap
          age={age}
          options={parseMapOptions(sp)}
          mode={{ kind: "member", monaCd }}
        />
      </Section>

      <Section title="표결 기록">
        <FilterBar>
          <ToggleFilter param="dev" label="정당 다수와 다르게 투표한 표결만" />
        </FilterBar>
        <ResultCount total={total} />
        <DataTable<MemberVoteRecord>
          rows={rows}
          rowKey={(r) => r.rollCallId}
          columns={[
            {
              key: "date",
              header: "표결일",
              cell: (r) => r.date,
              width: "110px",
            },
            {
              key: "bill",
              header: "안건",
              primary: true,
              cell: (r) => (
                <Link href={`/votes/${r.rollCallId}`}>{r.billName}</Link>
              ),
            },
            {
              key: "result",
              header: "결과",
              cell: (r) => <ResultTag result={r.result} />,
              width: "100px",
            },
            {
              key: "choice",
              header: "본인",
              width: "150px",
              cell: (r) => (
                <span className={styles.choice}>
                  <ChoiceTag choice={r.choice} />
                  {r.boycott && <BoycottTag />}
                </span>
              ),
            },
            {
              key: "party",
              header: "정당 다수",
              width: "140px",
              cell: (r) => (
                <span className={r.deviated ? styles.deviated : styles.muted}>
                  {r.partyMajority ? CHOICE_LABEL[r.partyMajority] : "–"}
                  {r.deviated && " · 다르게 투표"}
                </span>
              ),
            },
          ]}
        />
        <div style={{ marginTop: 24 }}>
          <UrlPagination
            page={page}
            totalPages={Math.ceil(total / PAGE_SIZE)}
          />
        </div>
      </Section>
      <MetricHelp />
    </>
  );
}

/** 찬성·반대·기권·불참이 전체 표결에서 차지하는 몫을 한 줄 막대로 */
function ChoiceSplit({
  parts,
}: {
  parts: { key: string; label: string; n: number }[];
}) {
  const sum = parts.reduce((acc, p) => acc + p.n, 0);
  return (
    <div className={styles.split}>
      <div className={styles.splitBar} aria-hidden>
        {sum > 0 &&
          parts.map((p) =>
            p.n > 0 ? (
              <span
                key={p.key}
                className={styles[`seg_${p.key}`]}
                style={{ flexGrow: p.n }}
              />
            ) : null,
          )}
      </div>
      <ul className={styles.splitLegend}>
        {parts.map((p) => (
          <li key={p.key}>
            <i className={styles[`seg_${p.key}`]} aria-hidden />
            {p.label}{" "}
            <strong className="tabular-nums">
              {p.n.toLocaleString("ko-KR")}
            </strong>
          </li>
        ))}
      </ul>
    </div>
  );
}
