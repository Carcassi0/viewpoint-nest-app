import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo/site";
import Link from "next/link";
import { Suspense } from "react";
import { DataTable } from "@/components/data-table/DataTable";
import { FilterBar, FilterToggles, SearchFilter, SelectFilter, ToggleFilter } from "@/components/filters/Filters";
import { UrlPagination } from "@/components/filters/UrlPagination";
import { Page, PageHeader, ResultCount } from "@/components/page/Page";
import { BoycottTag, ResultTag, VoteTally } from "@/components/vote/VoteParts";
import { one, parsePage } from "@/lib/format";
import { AGES, DEFAULT_AGE, getBillKinds, getRollCalls, PAGE_SIZE, type RollCallListItem } from "@/lib/queries";
import { ListSkeleton } from "@/components/skeleton/PageSkeletons";

export const metadata: Metadata = pageMetadata({
  title: "표결",
  path: "/votes",
  description:
    "국회 본회의에서 기명 투표로 처리한 안건이에요. 20대부터 22대까지 표결마다 의원별·정당별 찬성·반대·기권·불참을 볼 수 있어요.",
});

type SP = Promise<Record<string, string | string[] | undefined>>;

export default function VotesPage({ searchParams }: { searchParams: SP }) {
  return (
    <Page>
      <PageHeader title="본회의 표결" />
      <Suspense fallback={<ListSkeleton filters={6} collapse />}>
        <VotesContent searchParams={searchParams} />
      </Suspense>
    </Page>
  );
}

async function VotesContent({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const age = Number(one(sp.age)) || DEFAULT_AGE;
  const page = parsePage(sp.page);
  const filter = {
    age,
    q: one(sp.q),
    result: one(sp.result),
    kind: one(sp.kind),
    split: one(sp.split) === "1",
    boycott: one(sp.boycott) === "1",
    page,
  };
  const [{ rows, total }, kinds] = await Promise.all([getRollCalls(filter), getBillKinds(age)]);

  return (
    <>
      <FilterBar search={<SearchFilter placeholder="안건명으로 검색" />}>
        <SelectFilter
          param="age"
          label="대수"
          defaultValue={String(DEFAULT_AGE)}
          options={AGES.map((a) => ({ value: String(a), label: `${a}대` }))}
        />
        <SelectFilter
          param="result"
          label="결과"
          allLabel="전체"
          options={[
            { value: "가결", label: "가결" },
            { value: "부결", label: "부결" },
          ]}
        />
        <SelectFilter
          param="kind"
          label="안건 종류"
          allLabel="전체"
          options={kinds.map((k) => ({ value: k.kind, label: `${k.kind} (${k.n})` }))}
        />
        <FilterToggles>
          <ToggleFilter param="split" label="정당 간 대립" />
          <ToggleFilter param="boycott" label="정당 집단 불참" />
        </FilterToggles>
      </FilterBar>
      <ResultCount total={total} />
      <DataTable<RollCallListItem>
        rows={rows}
        rowKey={(r) => r.id}
        columns={[
          { key: "date", header: "표결일", cell: (r) => r.date, width: "110px" },
          {
            key: "name",
            header: "안건",
            primary: true,
            cell: (r) => (
              <Link href={`/votes/${r.id}`}>
                {r.billName}
                {r.partySplit && <span className="sr-only"> (정당 간 대립)</span>}
                {r.boycottParties.length > 0 && (
                  <>
                    {" "}
                    <BoycottTag link={false} label={`${r.boycottParties.join("·")} 집단 불참`} />
                  </>
                )}
              </Link>
            ),
          },
          { key: "kind", header: "종류", cell: (r) => r.kind ?? "–", hideOnMobile: true, width: "90px" },
          { key: "result", header: "결과", cell: (r) => <ResultTag result={r.result} />, width: "100px" },
          {
            key: "tally",
            header: "인원",
            cell: (r) => <VoteTally yea={r.yea} nay={r.nay} abstain={r.abstain} absent={r.absent} compact />,
            width: "250px",
          },
        ]}
      />
      <div style={{ marginTop: 24 }}>
        <UrlPagination page={page} totalPages={Math.ceil(total / PAGE_SIZE)} />
      </div>
    </>
  );
}
