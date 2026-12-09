import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BillSummary } from "@/components/bill/BillSummary";
import { BillTimeline } from "@/components/bill/BillTimeline";
import { Hemicycle } from "@/components/charts/Hemicycle";
import { RollCallMap } from "@/components/map/RollCallMap";
import { Page, PageHeader, Section } from "@/components/page/Page";
import { MemberPeek } from "@/components/member/MemberPeek";
import { PartyMark, PartyMarks } from "@/components/party/PartyMark";
import { BoycottTag, ChoiceTag, PartyVoteTable, ResultTag, VoteCounts } from "@/components/vote/VoteParts";
import { CHOICE_LABEL } from "@/lib/format";
import { getRollCall, parseMapOptions, type Choice, type MemberVote } from "@/lib/queries";
import styles from "./detail.module.scss";
import { VoteDetailSkeleton } from "@/components/skeleton/PageSkeletons";
import { breadcrumbLd, JsonLd, webPageLd } from "@/components/seo/JsonLd";
import { voteBillLd, voteDescription, voteTitle } from "@/lib/seo/describe";
import { pageMetadata } from "@/lib/seo/site";

type Params = Promise<{ id: string }>;
type SP = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const id = Number((await params).id);
  const data = Number.isInteger(id) ? await getRollCall(id) : null;
  if (!data) return { title: "표결" };
  return pageMetadata({ title: voteTitle(data.detail), path: `/votes/${id}`, description: voteDescription(data.detail) });
}

export default function VotePage({ params, searchParams }: { params: Params; searchParams: SP }) {
  return (
    <Page>
      <Suspense fallback={<VoteDetailSkeleton />}>
        <VoteDetail params={params} searchParams={searchParams} />
      </Suspense>
    </Page>
  );
}

const ORDER: Choice[] = ["yea", "nay", "abstain", "absent"];

async function VoteDetail({ params, searchParams }: { params: Params; searchParams: SP }) {
  const id = Number((await params).id);
  const mapOptions = parseMapOptions(await searchParams);
  if (!Number.isInteger(id)) notFound();
  const data = await getRollCall(id);
  if (!data) notFound();
  const { detail: d, parties, members } = data;

  const count = (c: Choice) => members.filter((m) => m.choice === c).length;
  const deviators = members.filter((m) => m.deviated);
  const boycotts = parties.filter((p) => p.boycott);

  // 정당별로 묶은 명단 (의석 많은 정당 순)
  const byParty = parties.map((p) => ({
    ...p,
    members: members.filter((m) => m.partyId === p.partyId),
  }));

  return (
    <>
      <JsonLd
        data={[
          webPageLd({ path: `/votes/${id}`, name: voteTitle(d), description: voteDescription(d), about: voteBillLd(d) }),
          breadcrumbLd([
            { name: "표결", path: "/votes" },
            { name: d.billName, path: `/votes/${id}` },
          ]),
        ]}
      />
      <PageHeader
        title={d.billName}
        description={
          <>
            <span className={styles.facts}>
              <ResultTag result={d.result} />
              <Link href={`/votes?age=${d.age}`}>{d.age}대</Link>
              <span>{d.votedAt ?? d.date}</span>
              {d.kind && <span>{d.kind}</span>}
            </span>
            {d.proposer && <>{d.proposer} 제안. </>}
            {d.detailUrl && (
              <a href={d.detailUrl} target="_blank" rel="noreferrer" className={styles.ext}>
                의안정보시스템에서 보기 ↗
              </a>
            )}
          </>
        }
      />

      {d.summary && (
        <Section title="제안 이유와 주요 내용">
          <BillSummary summary={d.summary} />
        </Section>
      )}

      <Section title="처리 경과">
        <BillTimeline d={d} />
      </Section>

      <Section title="표결 결과">
        {members.length === 0 && <p className={styles.note}>의원별 표결 기록을 아직 받지 않았어요.</p>}
        {members.length > 0 && <VoteCounts yea={count("yea")} nay={count("nay")} abstain={count("abstain")} absent={count("absent")} />}
        {boycotts.length > 0 && (
          <div className={styles.boycottNote}>
            <BoycottTag />
            <div>
              <p>
                <PartyMarks
                  parties={boycotts.map((p) => ({ name: p.partyName, color: p.color, logo: p.logo }))}
                  after={(i) => (
                    <span>
                      {boycotts[i].yea + boycotts[i].nay + boycotts[i].abstain + boycotts[i].absent}명 중 {boycotts[i].absent}명 불참
                    </span>
                  )}
                />
              </p>
              <p>
                소속 의원 대부분이 함께 빠지고 다른 의원들은 대체로 자리에 있던 표결이라 정당 집단 불참으로 봤어요. 왜 불참했는지는 이
                기록만으로는 알 수 없어요.
              </p>
            </div>
          </div>
        )}
      </Section>

      {members.length === 0 ? null : (
        <>
          <div className={styles.maps}>
            <Section title="의석 배치도">
              <Hemicycle
                parties={parties.map((p) => ({ name: p.partyName, color: p.color }))}
                members={members.map((m) => ({
                  monaCd: m.monaCd,
                  name: m.name,
                  partyName: m.partyName,
                  partyColor: m.color,
                  choice: m.choice,
                }))}
              />
            </Section>
            <Section title="표결 지도">
              <RollCallMap rollCallId={d.id} age={d.age} members={members} options={mapOptions} />
            </Section>
          </div>

          <Section title="정당별 표결" help="표결 당시 소속 정당 기준이에요.">
            <PartyVoteTable
              rows={parties.map((p) => ({
                key: p.partyId ?? p.partyName,
                party: { name: p.partyName, color: p.color, logo: p.logo },
                boycott: p.boycott,
                yea: p.yea,
                nay: p.nay,
                abstain: p.abstain,
                absent: p.absent,
              }))}
            />
          </Section>

          <MemberPeek
            members={members.map((m) => ({
              monaCd: m.monaCd,
              name: m.name,
              partyName: m.partyName,
              color: m.color,
              logo: m.logo,
              district: m.district,
              reelection: m.reelection,
              photo: m.photo,
              choice: m.choice,
            }))}
          >
            {deviators.length > 0 && (
              <Section title={`소속 정당 다수와 다르게 투표한 의원 ${deviators.length}명`}>
                <ul className={styles.deviators}>
                  {deviators.map((m) => {
                    const party = parties.find((p) => p.partyId === m.partyId);
                    return (
                      <li key={m.monaCd}>
                        <Link href={`/members/${m.monaCd}`} data-peek={m.monaCd}>
                          {m.name}
                        </Link>
                        <PartyMark name={m.partyName} logo={m.logo} color={m.color} size="xs" />
                        <span className={styles.muted}>정당 다수 {party?.majority ? CHOICE_LABEL[party.majority] : "–"} → 본인</span>
                        <ChoiceTag choice={m.choice} />
                      </li>
                    );
                  })}
                </ul>
              </Section>
            )}

            <Section title="의원별 표결">
              <div className={styles.groups}>
                {byParty.map((p) => (
                  <PartyGroup
                    key={p.partyId ?? "none"}
                    name={p.partyName}
                    color={p.color}
                    logo={p.logo}
                    members={p.members}
                    boycott={p.boycott}
                  />
                ))}
              </div>
            </Section>
          </MemberPeek>
        </>
      )}
    </>
  );
}

function PartyGroup({
  name,
  color,
  logo,
  members,
  boycott,
}: {
  name: string;
  color: string;
  logo: string | null;
  members: MemberVote[];
  boycott: boolean;
}) {
  return (
    <div className={styles.group}>
      <h3>
        <PartyMark name={name} logo={logo} color={color} size="sm" />
        <span className={styles.muted}>{members.length}명</span>
        {boycott && <BoycottTag />}
      </h3>
      {ORDER.map((c) => {
        const list = members.filter((m) => m.choice === c);
        if (!list.length) return null;
        return (
          <div key={c} className={styles.choiceRow}>
            <ChoiceTag choice={c} />
            <span className={styles.names}>
              {list.map((m, i) => (
                <span key={m.monaCd}>
                  <Link href={`/members/${m.monaCd}`} data-peek={m.monaCd} className={m.deviated ? styles.deviated : undefined}>
                    {m.name}
                  </Link>
                  {i < list.length - 1 && ", "}
                </span>
              ))}
            </span>
          </div>
        );
      })}
    </div>
  );
}
