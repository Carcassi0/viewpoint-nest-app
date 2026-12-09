/**
 * 기획 글 본문에서 쓰는 내장 컴포넌트 (docs/plan-v2.md 7.1).
 * 모두 Server Component이고, 글의 기준일(asOf)을 받아 그날까지의 표결만 쓴다.
 * 글 쪽에서는 asOf를 넘기지 않는다: storyComponents(asOf)가 미리 묶어 MDX에 넘긴다.
 *
 * 기준일 이후 표결을 인용하면 개발 중에는 빨간 상자로, 빌드(프로덕션)에서는 오류로 멈춘다.
 */
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Hemicycle as HemicycleChart } from "@/components/charts/Hemicycle";
import { PartyVoteTable } from "@/components/vote/VoteParts";
import { Stat as PageStat, StatGrid } from "@/components/page/Page";
import { PartyMark, PartyMarks } from "@/components/party/PartyMark";
import {
  storyBoycottByParty,
  storyBoycottByYear,
  storyBoycottDays,
  storyBoycottOverview,
  storyDeviationByParty,
  storyDeviationLeaders,
  storyDeviationOverview,
  storyMember,
  storyMostDeviatedVotes,
  storyRollCall,
  storyRollCallRange,
} from "@/lib/story/queries";
import { Scroller } from "@/components/scroll/Scroller";
import { Reveal } from "@/components/story/landing/reveal";
import styles from "./Story.module.scss";
import { InfoTip } from "@/components/help/InfoTip";

const n = (v: number) => v.toLocaleString("ko-KR");
const pct = (v: number, digits = 1) => `${(v * 100).toFixed(digits)}%`;

function StoryProblem({ children }: { children: ReactNode }): ReactNode {
  if (process.env.NODE_ENV === "production") throw new Error(`기획 글 오류: ${String(children)}`);
  return (
    <div role="alert" className={styles.problem}>
      {children}
    </div>
  );
}

function Figure({ title, note, asOf, children }: { title?: ReactNode; note?: ReactNode; asOf: string; children: ReactNode }) {
  return (
    <Reveal as="figure" className={styles.figure}>
      {title && (
        <figcaption className={styles.figTitle}>
          {title}
          {note && <InfoTip title="그림 읽는 법">{note}</InfoTip>}
        </figcaption>
      )}
      <Scroller axis="x">{children}</Scroller>
      <p className={styles.figNote}>
        {asOf}까지 본회의 표결 기준
        {!title && note && <InfoTip title="그림 읽는 법">{note}</InfoTip>}
      </p>
    </Reveal>
  );
}

// ---------- 표결 한 건 ----------

async function rollCallOrProblem(id: number, asOf: string) {
  const rc = await storyRollCall(id, asOf);
  if (rc.status === "missing") return { problem: <StoryProblem>표결 #{id}이(가) 없어요.</StoryProblem> };
  if (rc.status === "after")
    return {
      problem: (
        <StoryProblem>
          표결 #{id}({rc.date})은 글 기준일 {rc.asOf} 뒤라서 쓸 수 없어요.
        </StoryProblem>
      ),
    };
  return { rc };
}

function RollCallTitle({ rc }: { rc: { id: number; billName: string; date: string; result: string | null } }) {
  return (
    <>
      <Link href={`/votes/${rc.id}`}>{rc.billName}</Link>
      <span className={styles.figMeta}>
        {" "}
        {rc.date} · {rc.result ?? "결과 미상"}
      </span>
    </>
  );
}

/** 표결 한 건의 정당별 찬성·반대·기권·불참 인원 표. 소속 의원이 minMembers(기본 5)명 미만인 정당은 생략한다. */
async function VoteBar({
  asOf,
  rollCall,
  title,
  minMembers = 5,
}: {
  asOf: string;
  rollCall: number;
  title?: ReactNode;
  minMembers?: number;
}) {
  const { rc, problem } = await rollCallOrProblem(rollCall, asOf);
  if (!rc) return problem;
  const size = (p: (typeof rc.parties)[number]) => p.yea + p.nay + p.abstain + p.absent;
  const shown = rc.parties.filter((p) => size(p) >= minMembers);
  const hidden = rc.parties.length - shown.length;
  return (
    <Figure
      asOf={asOf}
      title={title ?? <RollCallTitle rc={rc} />}
      note={
        <>
          표결 당시 소속 정당 기준이에요.
          {hidden > 0 && (
            <>
              {" "}
              소속 {minMembers}명 미만 정당 {hidden}곳은 뺐어요.
            </>
          )}
        </>
      }
    >
      <PartyVoteTable
        rows={shown.map((p) => ({
          key: p.partyId ?? p.partyName,
          party: { name: p.partyName, color: p.color, logo: p.logo },
          boycott: p.boycott,
          yea: p.yea,
          nay: p.nay,
          abstain: p.abstain,
          absent: p.absent,
        }))}
      />
    </Figure>
  );
}

/** 표결 한 건의 의석 배치도 */
async function Hemicycle({ asOf, rollCall, title }: { asOf: string; rollCall: number; title?: ReactNode }) {
  const { rc, problem } = await rollCallOrProblem(rollCall, asOf);
  if (!rc) return problem;
  return (
    <Figure asOf={asOf} title={title ?? <RollCallTitle rc={rc} />}>
      <HemicycleChart parties={rc.parties.map((p) => ({ name: p.partyName, color: p.color }))} members={rc.members} />
    </Figure>
  );
}

// ---------- 의원 ----------

/** 의원 한 명의 대수별 표결 요약 카드 */
async function MemberCard({ asOf, mona, age }: { asOf: string; mona: string; age: number }) {
  const m = await storyMember(mona, age, asOf);
  if (!m)
    return (
      <StoryProblem>
        의원 {mona}의 {age}대 표결 기록이 기준일 {asOf}까지 없어요.
      </StoryProblem>
    );
  return (
    <Link href={`/members/${m.monaCd}?age=${age}`} className={styles.member}>
      <span className={styles.memberPhoto}>
        {m.photo ? <Image src={m.photo} alt="" fill sizes="64px" /> : <span aria-hidden>{m.name.slice(0, 1)}</span>}
      </span>
      <span className={styles.memberBody}>
        <strong>{m.name}</strong>
        <span className={styles.memberMeta}>
          <PartyMark name={m.partyName} logo={m.logo} color={m.color} size="xs" /> · {age}대 {m.district ?? ""}
        </span>
        <span className={styles.memberStats}>
          표결 {n(m.rollCalls)}건 · 찬성 {n(m.yea)} · 반대 {n(m.nay)} · 기권 {n(m.abstain)} · 불참 {n(m.absent)}
          {m.boycottAbsent > 0 && <> (정당 집단 불참 {n(m.boycottAbsent)})</>}
        </span>
        <span className={styles.memberStats}>
          정당 다수와 다른 찬반 {n(m.deviations)} / {n(m.deviationBase)}건
          {m.deviationBase > 0 && <> ({pct(m.deviations / m.deviationBase)})</>}
        </span>
      </span>
    </Link>
  );
}

// ---------- 이탈 ----------

/** 대수별 이탈률 표 */
async function DeviationOverview({ asOf }: { asOf: string }) {
  const rows = await storyDeviationOverview(asOf);
  return (
    <Figure
      asOf={asOf}
      title="대수별 정당 다수와 다른 찬반"
      note="의원이 찬성·반대를 누르고, 표결 당시 정당에 다수 의견이 있던 표만 셌어요(무소속 빼고). 정당 간 대립 표결은 찬반 10명 이상인 정당끼리 다수 의견이 갈린 표결이에요."
    >
      <table className={styles.table}>
        <thead>
          <tr>
            <th>대수</th>
            <th className={styles.num}>표결</th>
            <th className={styles.num}>이탈이 1건 이상인 표결</th>
            <th className={styles.num}>이탈 표 / 찬반 표</th>
            <th className={styles.num}>이탈률</th>
            <th className={styles.num}>정당 간 대립 표결에서 나온 이탈</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.age}>
              <td>{r.age}대</td>
              <td className={styles.num}>{n(r.rollCalls)}</td>
              <td className={styles.num}>
                {n(r.rollCallsWithDeviation)} ({pct(r.rollCallsWithDeviation / r.rollCalls, 0)})
              </td>
              <td className={styles.num}>
                {n(r.deviations)} / {n(r.base)}
              </td>
              <td className={styles.num}>{pct(r.rate, 2)}</td>
              <td className={styles.num}>
                {n(r.splitDeviations)} ({pct(r.deviations ? r.splitDeviations / r.deviations : 0, 0)})
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Figure>
  );
}

/** 정당별 이탈률 */
async function DeviationByParty({ asOf, age, minBase }: { asOf: string; age: number; minBase?: number }) {
  const rows = await storyDeviationByParty(age, asOf, minBase);
  return (
    <Figure
      asOf={asOf}
      title={`${age}대 정당별 이탈률`}
      note={`표결 당시 정당 기준. 찬반 표가 ${n(minBase ?? 1000)}개가 안 되는 정당은 뺐어요.`}
    >
      <table className={styles.table}>
        <thead>
          <tr>
            <th>정당</th>
            <th className={styles.num}>이탈 표 / 찬반 표</th>
            <th className={styles.num}>이탈률</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.partyId}>
              <td>
                <PartyMark name={r.partyName} logo={r.logo} color={r.color} size="xs" />
              </td>
              <td className={styles.num}>
                {n(r.deviations)} / {n(r.base)}
              </td>
              <td className={styles.num}>{pct(r.rate, 2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Figure>
  );
}

/** 이탈률 상위 의원 */
async function DeviationLeaders({
  asOf,
  age,
  limit,
  minBase,
  party,
}: {
  asOf: string;
  age: number;
  limit?: number;
  minBase?: number;
  party?: number;
}) {
  const rows = await storyDeviationLeaders(age, asOf, minBase, limit, party);
  return (
    <Figure
      asOf={asOf}
      title={
        party && rows[0] ? (
          <>
            {age}대 <PartyMark name={rows[0].partyName} logo={rows[0].logo} color={rows[0].color} size="xs" /> 이탈률 상위 {rows.length}명
          </>
        ) : (
          `${age}대 이탈률 상위 ${rows.length}명`
        )
      }
      note={
        party
          ? `표결 당시 이 정당이던 표만 셌어요. 찬반 표가 ${n(minBase ?? 100)}개 이상인 의원만.`
          : `찬반 표가 ${n(minBase ?? 100)}개 이상인 의원만. 정당은 기준일까지 마지막 표결 때 소속.`
      }
    >
      <table className={styles.table}>
        <thead>
          <tr>
            <th className={styles.num}>순위</th>
            <th>의원</th>
            <th>정당</th>
            <th className={styles.num}>이탈 / 찬반 표</th>
            <th className={styles.num}>이탈률</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.monaCd}>
              <td className={styles.num}>{i + 1}</td>
              <td>
                <Link href={`/members/${r.monaCd}?age=${age}`}>{r.name}</Link>
              </td>
              <td>
                <PartyMark name={r.partyName} logo={r.logo} color={r.color} size="xs" />
              </td>
              <td className={styles.num}>
                {n(r.deviations)} / {n(r.base)}
              </td>
              <td className={styles.num}>{pct(r.rate)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Figure>
  );
}

/** 정당 다수와 다르게 투표한 의원이 가장 많았던 표결 */
async function MostDeviatedVotes({ asOf, age, limit }: { asOf: string; age: number; limit?: number }) {
  const rows = await storyMostDeviatedVotes(age, asOf, limit ?? 5);
  return (
    <Figure asOf={asOf} title={`${age}대 이탈 표가 가장 많았던 표결`} note="정당 로고 옆 숫자는 다르게 투표한 의원의 표결 당시 정당별 인원">
      <ol className={styles.voteList}>
        {rows.map((r) => (
          <li key={r.id}>
            <Link href={`/votes/${r.id}`}>{r.billName}</Link>
            <span className={styles.figMeta}>
              {r.date} · {r.result ?? "결과 미상"} · 이탈 {r.deviations}명{" "}
              <PartyMarks parties={r.parties} after={(i) => <span className="tabular-nums">{r.parties[i].n}명</span>} />
            </span>
          </li>
        ))}
      </ol>
    </Figure>
  );
}

// ---------- 집단 불참 ----------

async function BoycottOverview({ asOf }: { asOf: string }) {
  const rows = await storyBoycottOverview(asOf);
  return (
    <Figure
      asOf={asOf}
      title="대수별 정당 집단 불참 표결"
      note="한 정당 이상이 집단 불참한 표결 수. 날짜 수는 그런 표결이 있던 본회의 날 수"
    >
      <table className={styles.table}>
        <thead>
          <tr>
            <th>대수</th>
            <th className={styles.num}>표결</th>
            <th className={styles.num}>집단 불참 표결</th>
            <th className={styles.num}>비율</th>
            <th className={styles.num}>날짜 수</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.age}>
              <td>{r.age}대</td>
              <td className={styles.num}>{n(r.rollCalls)}</td>
              <td className={styles.num}>{n(r.boycottRollCalls)}</td>
              <td className={styles.num}>{pct(r.boycottRollCalls / r.rollCalls)}</td>
              <td className={styles.num}>{n(r.days)}일</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Figure>
  );
}

async function BoycottByParty({ asOf, age }: { asOf: string; age: number }) {
  const rows = await storyBoycottByParty(age, asOf);
  return (
    <Figure asOf={asOf} title={`${age}대 정당별 집단 불참`} note="표결 당시 정당 기준. 정당의 표결 수는 그 정당 의원이 명단에 있던 표결 수">
      <table className={styles.table}>
        <thead>
          <tr>
            <th>정당</th>
            <th className={styles.num}>집단 불참 표결</th>
            <th className={styles.num}>날짜 수</th>
            <th className={styles.num}>정당의 표결 수</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.partyId}>
              <td>
                <PartyMark name={r.partyName} logo={r.logo} color={r.color} size="xs" />
              </td>
              <td className={styles.num}>{n(r.boycotts)}</td>
              <td className={styles.num}>{n(r.days)}일</td>
              <td className={styles.num}>{n(r.rollCalls)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Figure>
  );
}

async function BoycottDays({ asOf, age, limit }: { asOf: string; age: number; limit?: number }) {
  const rows = await storyBoycottDays(age, asOf, limit ?? 5);
  return (
    <Figure asOf={asOf} title={`${age}대 집단 불참 표결이 많았던 날`} note="날짜를 누르면 그날 첫 집단 불참 표결로 가요.">
      <table className={styles.table}>
        <thead>
          <tr>
            <th>날짜</th>
            <th>집단 불참 정당</th>
            <th className={styles.num}>집단 불참 표결 / 그날 표결</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.date}>
              <td>
                <Link href={`/votes/${r.firstRollCallId}`}>{r.date}</Link>
              </td>
              <td>
                <PartyMarks parties={r.parties} />
              </td>
              <td className={styles.num}>
                {n(r.boycottRollCalls)} / {n(r.rollCalls)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Figure>
  );
}

/** 해별 집단 불참 표결 수. 막대가 붙은 표(행마다 값 표시)라 따로 범례나 툴팁을 두지 않는다. */
async function BoycottByYear({ asOf }: { asOf: string }) {
  const rows = await storyBoycottByYear(asOf);
  const max = Math.max(1, ...rows.map((r) => r.boycottRollCalls));
  return (
    <Figure
      asOf={asOf}
      title="해마다 정당 집단 불참 표결 수"
      note="1~12월 기준이라 대수가 바뀌는 해(2016·2020·2024)에는 두 대수가 섞여 있어요."
    >
      <table className={`${styles.table} ${styles.barTable}`}>
        <thead>
          <tr>
            <th>해</th>
            <th>집단 불참 표결</th>
            <th className={styles.num}>그해 표결</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.year}>
              <td>{r.year}</td>
              <td>
                <span className={styles.barCell}>
                  <span className={styles.bar} style={{ width: `${(r.boycottRollCalls / max) * 100}%` }} aria-hidden />
                  <span className={styles.barValue}>{n(r.boycottRollCalls)}</span>
                </span>
              </td>
              <td className={styles.num}>{n(r.rollCalls)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Figure>
  );
}

// ---------- 글쓰기 도구 ----------

// ---------- 기간 표결 목록 (주간 브리핑) ----------

const CONTESTED_LABEL: Record<string, string> = { dissent: "반대·기권 많음", party_split: "정당 간 대립", boycott: "집단 불참" };

/** 기간 안의 본회의 표결 목록. contestedOnly면 갈린 표결만 */
async function RollCallList({
  asOf,
  from,
  to,
  contestedOnly,
  title,
}: {
  asOf: string;
  from: string;
  to: string;
  contestedOnly?: boolean;
  title?: ReactNode;
}) {
  const rows = await storyRollCallRange(from, to, asOf, contestedOnly ?? false);
  const label = title ?? (contestedOnly ? "갈린 표결" : "본회의 표결");
  if (!rows.length) {
    return (
      <Figure asOf={asOf} title={label}>
        <p className={styles.figMeta}>이 기간에는 표결이 없어요.</p>
      </Figure>
    );
  }
  return (
    <Figure asOf={asOf} title={`${label} ${n(rows.length)}건`} note="찬성·반대·기권·불참 순서의 인원">
      {/* 긴 목록은 높이를 묶고 세로로 스크롤한다 */}
      <Scroller axis="y" maxHeight={rows.length > 12 ? 520 : undefined} label={`${label} 목록`}>
        <ol className={styles.voteList}>
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={`/votes/${r.id}`}>{r.billName}</Link>
              <span className={styles.figMeta}>
                {r.date} · {r.result ?? "결과 미상"} · {n(r.yea)}/{n(r.nay)}/{n(r.abstain)}/{n(r.absent)}
                {r.contested.length ? ` · ${r.contested.map((c) => CONTESTED_LABEL[c] ?? c).join(", ")}` : ""}
              </span>
            </li>
          ))}
        </ol>
      </Scroller>
    </Figure>
  );
}

function Stat({ label, value, hint }: { label: ReactNode; value: ReactNode; hint?: ReactNode }) {
  return <PageStat label={label} value={value} hint={hint} />;
}

function Stats({ children }: { children: ReactNode }) {
  return (
    <div className={styles.stats}>
      <StatGrid>{children}</StatGrid>
    </div>
  );
}

function Note({ children }: { children: ReactNode }) {
  return (
    <Reveal className={styles.callout}>
      <aside>{children}</aside>
    </Reveal>
  );
}

type Bound<P> = (props: Omit<P, "asOf">) => ReactNode | Promise<ReactNode>;
function bind<P extends { asOf: string }>(C: (p: P) => ReactNode | Promise<ReactNode>, asOf: string): Bound<P> {
  const Bound = (props: Omit<P, "asOf">) => C({ ...props, asOf } as P);
  Bound.displayName = C.name;
  return Bound;
}

/** 글 한 편에 넘길 컴포넌트 묶음. 데이터를 읽는 컴포넌트는 모두 글의 기준일에 묶인다. */
export function storyComponents(asOf: string) {
  return {
    VoteBar: bind(VoteBar, asOf),
    Hemicycle: bind(Hemicycle, asOf),
    MemberCard: bind(MemberCard, asOf),
    DeviationOverview: bind(DeviationOverview, asOf),
    DeviationByParty: bind(DeviationByParty, asOf),
    DeviationLeaders: bind(DeviationLeaders, asOf),
    MostDeviatedVotes: bind(MostDeviatedVotes, asOf),
    BoycottOverview: bind(BoycottOverview, asOf),
    BoycottByParty: bind(BoycottByParty, asOf),
    BoycottDays: bind(BoycottDays, asOf),
    BoycottByYear: bind(BoycottByYear, asOf),
    RollCallList: bind(RollCallList, asOf),
    Stat,
    Stats,
    Note,
  };
}
