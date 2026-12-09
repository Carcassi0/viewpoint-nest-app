import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CohesionTrend } from "@/components/charts/CohesionTrend";
import { ContextMap } from "@/components/map/ContextMap";
import { DataTable } from "@/components/data-table/DataTable";
import { FilterBar, SelectFilter } from "@/components/filters/Filters";
import { METRIC_HELP, MetricHelp } from "@/components/metric/MetricHelp";
import { Page, PageHeader, Section, Stat, StatGrid } from "@/components/page/Page";
import { PartyMark } from "@/components/party/PartyMark";
import { one, pct } from "@/lib/format";
import { getParty, type PartyDetail, parseMapOptions } from "@/lib/queries";
import { PartyDetailSkeleton } from "@/components/skeleton/PageSkeletons";
import { breadcrumbLd, JsonLd, webPageLd } from "@/components/seo/JsonLd";
import { partyDescription, partyLd } from "@/lib/seo/describe";
import { absoluteUrl, pageMetadata } from "@/lib/seo/site";

type Params = Promise<{ id: string }>;
type SP = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const id = Number((await params).id);
  // 화면 기본값(대수 없이 들어온 경우)과 같은 인자로 불러 캐시를 함께 쓴다
  const d = Number.isInteger(id) ? await getParty(id, 0) : null;
  if (!d || !d.ages.length) return { title: "정당" };
  return pageMetadata({ title: d.party.name, path: `/parties/${id}`, description: partyDescription(d) });
}

export default function PartyPage({ params, searchParams }: { params: Params; searchParams: SP }) {
  return (
    <Page>
      <Suspense fallback={<PartyDetailSkeleton />}>
        <PartyContent params={params} searchParams={searchParams} />
      </Suspense>
    </Page>
  );
}

async function PartyContent({ params, searchParams }: { params: Params; searchParams: SP }) {
  const id = Number((await params).id);
  const sp = await searchParams;
  if (!Number.isInteger(id)) notFound();
  // 먼저 정당이 존재하는 대수를 알아낸 뒤, 요청 대수가 없으면 가장 최근 대수를 쓴다.
  const probe = await getParty(id, Number(one(sp.age)) || 0);
  if (!probe || !probe.ages.length) notFound();
  const ages = probe.ages.map((a) => a.age);
  const age = ages.includes(Number(one(sp.age))) ? Number(one(sp.age)) : ages[0];
  const d = age === Number(one(sp.age)) ? probe : (await getParty(id, age))!;
  const ageStat = d.ages.find((a) => a.age === age)!;

  return (
    <>
      <JsonLd
        data={[
          webPageLd({ path: `/parties/${id}`, name: d.party.name, description: partyDescription(d), about: { "@id": absoluteUrl(`/parties/${id}`) + "#party" } }),
          partyLd(d),
          breadcrumbLd([
            { name: "정당", path: "/parties" },
            { name: d.party.name, path: `/parties/${id}` },
          ]),
        ]}
      />
      <PageHeader title={<PartyMark color={d.party.color} name={d.party.name} logo={d.party.logo} size="lg" />} />
      {ages.length > 1 && (
        <FilterBar>
          <SelectFilter
            param="age"
            label="대수"
            defaultValue={String(ages[0])}
            options={ages.map((a) => ({ value: String(a), label: `${a}대` }))}
          />
        </FilterBar>
      )}
      <StatGrid>
        <Stat label="소속 의원(누적)" value={`${ageStat.members}명`} />
        <Stat label="참여 표결" value={ageStat.rollCalls.toLocaleString("ko-KR")} />
        <Stat label="결집도" value={pct(ageStat.cohesion)} help={METRIC_HELP["정당 결집도"]} />
        <Stat label="이탈 의원" value={`${d.deviators.length}명`} help="한 번 이상 정당 다수와 다르게 투표한 의원이에요." />
      </StatGrid>

      <Section title="표결 지도">
        <ContextMap
          age={age}
          options={parseMapOptions(sp)}
          mode={{ kind: "party", partyName: d.party.name, memberIds: [...new Set(d.members.map((m) => m.monaCd))] }}
        />
      </Section>

      {d.trend.length > 1 && (
        <Section title="월별 결집도">
          <CohesionTrend data={d.trend} color={d.party.color} />
        </Section>
      )}

      <Section
        title="다른 정당과의 일치율"
        help="두 정당 모두 찬반 의견이 있는 표결에서 다수 의견이 같은 쪽이던 비율이에요. 함께 표결한 건이 20건 이상인 정당만 보여 줘요."
      >
        <DataTable<PartyDetail["agreement"][number]>
          rows={d.agreement}
          rowKey={(r) => r.partyId}
          columns={[
            {
              key: "name",
              header: "정당",
              primary: true,
              cell: (r) => (
                <Link href={`/parties/${r.partyId}?age=${age}`}>
                  <PartyMark color={r.color} name={r.name} logo={r.logo} size="md" />
                </Link>
              ),
            },
            {
              key: "rate",
              header: "일치율",
              cell: (r) => (
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <div
                    style={{
                      flex: 1,
                      minWidth: 80,
                      height: 8,
                      borderRadius: 4,
                      background: "var(--seed-color-bg-neutral-weak)",
                    }}
                  >
                    <div
                      style={{
                        width: `${r.agreeRate * 100}%`,
                        height: "100%",
                        borderRadius: 4,
                        background: "var(--vp-brand-primary)",
                      }}
                    />
                  </div>
                  <span className="tabular-nums">{pct(r.agreeRate)}</span>
                </div>
              ),
            },
            {
              key: "shared",
              header: "함께 표결",
              align: "end",
              cell: (r) => `${r.shared.toLocaleString("ko-KR")}건`,
            },
          ]}
        />
      </Section>

      <Section title="정당 다수와 다르게 투표한 의원">
        <DataTable<PartyDetail["deviators"][number]>
          rows={d.deviators}
          rowKey={(r) => r.monaCd}
          empty="이 대수에는 정당 다수와 다르게 투표한 의원이 없어요."
          columns={[
            {
              key: "name",
              header: "의원",
              primary: true,
              cell: (r) => <Link href={`/members/${r.monaCd}?age=${age}&dev=1`}>{r.name}</Link>,
            },
            {
              key: "rate",
              header: "이탈률",
              align: "end",
              cell: (r) => pct(r.rate),
            },
            {
              key: "n",
              header: "이탈 / 찬반 표결",
              align: "end",
              cell: (r) => `${r.deviations} / ${r.base}`,
            },
          ]}
        />
      </Section>

      <Section title={`소속 의원 ${new Set(d.members.map((m) => m.monaCd)).size}명`}>
        <DataTable<PartyDetail["members"][number]>
          rows={d.members}
          rowKey={(r) => `${r.monaCd}-${r.start}`}
          columns={[
            {
              key: "name",
              header: "의원",
              primary: true,
              cell: (r) => <Link href={`/members/${r.monaCd}?age=${age}`}>{r.name}</Link>,
            },
            {
              key: "district",
              header: "지역구",
              cell: (r) => r.district ?? "–",
            },
            {
              key: "period",
              header: "소속 기간",
              cell: (r) => `${r.start} ~ ${r.end ?? "현재"}`,
            },
          ]}
        />
      </Section>
      <MetricHelp />
    </>
  );
}
