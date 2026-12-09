import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo/site";
import Link from "next/link";
import { Suspense } from "react";
import { DataTable } from "@/components/data-table/DataTable";
import { FilterBar, SelectFilter } from "@/components/filters/Filters";
import { MetricHelp } from "@/components/metric/MetricHelp";
import { Page, PageHeader } from "@/components/page/Page";
import { PartyMark } from "@/components/party/PartyMark";
import { one, pct } from "@/lib/format";
import { AGES, DEFAULT_AGE, getParties, type PartySummary } from "@/lib/queries";
import { ListSkeleton } from "@/components/skeleton/PageSkeletons";

export const metadata: Metadata = pageMetadata({
  title: "정당",
  path: "/parties",
  description:
    "국회 정당별 본회의 표결 기록이에요. 정당 결집도와 정당 간 일치율을 같은 기준으로 볼 수 있어요.",
});

type SP = Promise<Record<string, string | string[] | undefined>>;

export default function PartiesPage({ searchParams }: { searchParams: SP }) {
  return (
    <Page>
      <PageHeader title="정당" />
      <Suspense fallback={<ListSkeleton filters={1} rows={8} />}>
        <PartiesContent searchParams={searchParams} />
      </Suspense>
    </Page>
  );
}

async function PartiesContent({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const age = Number(one(sp.age)) || DEFAULT_AGE;
  const parties = await getParties(age);
  return (
    <>
      <FilterBar>
        <SelectFilter param="age" label="대수" defaultValue={String(DEFAULT_AGE)} options={AGES.map((a) => ({ value: String(a), label: `${a}대` }))} />
      </FilterBar>
      <DataTable<PartySummary>
        rows={parties}
        rowKey={(r) => r.id}
        columns={[
          { key: "name", header: "정당", primary: true, cell: (r) => <Link href={`/parties/${r.id}?age=${age}`}><PartyMark color={r.color} name={r.name} logo={r.logo} size="md" /></Link> },
          { key: "members", header: "소속 의원(누적)", align: "end", cell: (r) => `${r.members}명` },
          { key: "rollCalls", header: "참여 표결", align: "end", cell: (r) => r.rollCalls.toLocaleString("ko-KR") },
          { key: "cohesion", header: "결집도", align: "end", cell: (r) => pct(r.cohesion) },
        ]}
      />
      <MetricHelp />
    </>
  );
}
