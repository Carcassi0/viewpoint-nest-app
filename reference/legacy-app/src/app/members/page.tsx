import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo/site";
import { Suspense } from "react";
import { FilterBar, PartyFilter, SearchFilter, SelectFilter } from "@/components/filters/Filters";
import { UrlPagination } from "@/components/filters/UrlPagination";
import { MemberCard, MemberGrid } from "@/components/member/MemberCard";
import { Page, PageHeader, ResultCount } from "@/components/page/Page";
import { one, parsePage } from "@/lib/format";
import { AGES, DEFAULT_AGE, getMembers, getPartyOptions, PAGE_SIZE } from "@/lib/queries";
import { ListSkeleton } from "@/components/skeleton/PageSkeletons";

export const metadata: Metadata = pageMetadata({
  title: "의원",
  path: "/members",
  description:
    "20대부터 22대까지 국회의원의 본회의 표결 기록이에요. 의원마다 표결 참여율과 정당 이탈률을 볼 수 있어요.",
});

type SP = Promise<Record<string, string | string[] | undefined>>;

export default function MembersPage({ searchParams }: { searchParams: SP }) {
  return (
    <Page>
      <PageHeader title="국회의원" />
      <Suspense fallback={<ListSkeleton filters={3} collapse />}>
        <MembersContent searchParams={searchParams} />
      </Suspense>
    </Page>
  );
}

async function MembersContent({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const age = Number(one(sp.age)) || DEFAULT_AGE;
  const page = parsePage(sp.page);
  const party = Number(one(sp.party)) || undefined;
  const [{ rows, total }, parties] = await Promise.all([
    getMembers({ age, q: one(sp.q), party, page }),
    getPartyOptions(age),
  ]);

  return (
    <>
      <FilterBar search={<SearchFilter placeholder="이름이나 지역구로 검색" />}>
        <SelectFilter param="age" label="대수" defaultValue={String(DEFAULT_AGE)} options={AGES.map((a) => ({ value: String(a), label: `${a}대` }))} />
        <PartyFilter
          param="party"
          label="정당 (임기 말 기준)"
          allLabel="전체"
          options={parties.map((p) => ({ value: String(p.id), name: p.name, color: p.color, logo: p.logo }))}
        />
      </FilterBar>
      <ResultCount total={total} unit="명" />
      {rows.length ? (
        <MemberGrid>
          {rows.map((m, i) => (
            <MemberCard key={m.monaCd} m={m} href={`/members/${m.monaCd}?age=${age}`} priority={i < 6} />
          ))}
        </MemberGrid>
      ) : (
        <p style={{ padding: "40px 0", textAlign: "center", color: "var(--seed-color-fg-neutral-subtle)" }}>찾는 의원이 없어요. 조건을 바꿔 보세요.</p>
      )}
      <div style={{ marginTop: 32 }}>
        <UrlPagination page={page} totalPages={Math.ceil(total / PAGE_SIZE)} />
      </div>
    </>
  );
}
