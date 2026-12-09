"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { PartyMark, PartyMarks } from "@/components/party/PartyMark";
import {
  encodeResult,
  memberAgreement,
  memberResults,
  MIN_COMPARED,
  partyResults,
  type Answer,
  type QuizData,
  type QuizMember,
} from "@/lib/quiz/compute";
import styles from "./Quiz.module.scss";

const ANSWER_LABEL: Record<Answer, string> = { yea: "찬성", nay: "반대", skip: "건너뜀" };

/** 결과 화면. 정당별 일치도, 가장 비슷한 의원 5명, 의원 찾아 비교, 문항별 비교 */
export function QuizResult({ data, answers, onRestart }: { data: QuizData; answers: Answer[]; onRestart: () => void }) {
  const parties = useMemo(() => partyResults(answers, data), [answers, data]);
  const members = useMemo(() => memberResults(answers, data), [answers, data]);
  const answered = answers.filter((a) => a !== "skip").length;
  const [copied, setCopied] = useState(false);

  const copyLink = async () => {
    const url = `${window.location.origin}/quiz/result?${encodeResult(parties, members, data.version)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      window.prompt("결과 링크", url);
    }
  };

  return (
    <div className={styles.result}>
      <header className={styles.resultHead}>
        <h1>지난 표결과 견준 결과</h1>
        <p>
          {answers.length}문항 중 {answered}문항에 답했어요. 누구를 뽑으라는 추천이 아니라, 22대 본회의에서 실제로 누른 표와 내 답이 얼마나
          같은지예요.
        </p>
      </header>

      {answered === 0 ? (
        <p className={styles.empty}>찬성이나 반대를 고른 문항이 없어서 견줄 수 없어요.</p>
      ) : (
        <>
          <section className={styles.block}>
            <h2>정당과 같은 쪽이었던 비율</h2>
            <PartyBars
              rows={parties.map((p) => ({
                ...p,
                sub: `${p.compared}건 중 ${p.same}건 같음${p.boycotts ? ` · 집단 불참 ${p.boycotts}건 제외` : ""}`,
              }))}
            />
          </section>

          <section className={styles.block}>
            <h2>가장 비슷하게 투표한 의원</h2>
            {members.length === 0 ? (
              <p className={styles.empty}>견줄 수 있는 문항이 {MIN_COMPARED}개가 안 돼서 의원 순위는 보여 드리지 못해요.</p>
            ) : (
              <MemberList
                data={data}
                rows={members.slice(0, 5).map((m) => ({ member: m, pct: m.pct ?? 0, sub: `${m.compared}건 중 ${m.same}건 같음` }))}
              />
            )}
          </section>

          <section className={styles.block}>
            <h2>의원 찾아 비교하기</h2>
            <MemberSearch data={data} answers={answers} />
          </section>
        </>
      )}

      <section className={styles.block}>
        <h2>문항별로 보기</h2>
        <ol className={styles.byItem}>
          {data.items.map((it, i) => {
            const side = (m: "yea" | "nay") =>
              it.parties.filter((p) => !p.boycott && p.majority === m).map((p) => data.parties.find((x) => x.id === p.partyId)!);
            return (
              <li key={it.rollCall}>
                <div className={styles.byItemHead}>
                  <Link href={`/votes/${it.rollCall}`}>{it.title}</Link>
                  <span className={styles.mine} data-answer={answers[i]}>
                    내 답 {ANSWER_LABEL[answers[i]]}
                  </span>
                </div>
                <div className={styles.byItemSides}>
                  <span>
                    찬성 <PartyMarks parties={side("yea")} size="xs" />
                  </span>
                  <span>
                    반대 <PartyMarks parties={side("nay")} size="xs" />
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <p className={styles.privacy}>
        답은 이 브라우저에서만 계산했고, 어디에도 보내거나 저장하지 않았어요. 결과 링크에는 일치도만 담기고 문항별 답은 담기지 않아요.
      </p>

      <div className={styles.resultActions}>
        {answered > 0 && (
          <button type="button" className={styles.primary} onClick={copyLink}>
            {copied ? "링크를 복사했어요" : "결과 링크 복사"}
          </button>
        )}
        <button type="button" className={styles.secondary} onClick={onRestart}>
          다시 하기
        </button>
        <Link href="/methodology#quiz" className={styles.textLink}>
          계산 방법
        </Link>
      </div>
    </div>
  );
}

export function PartyBars({
  rows,
}: {
  rows: { id: number; name: string; color: string; logo: string | null; pct: number | null; sub?: string }[];
}) {
  return (
    <ul className={styles.bars}>
      {rows.map((p, i) => (
        <li key={p.id} style={{ "--i": i } as React.CSSProperties}>
          <span className={styles.barParty}>
            <PartyMark name={p.name} logo={p.logo} color={p.color} size="sm" />
          </span>
          <span className={styles.barTrack}>
            <span className={styles.barFill} style={{ width: `${p.pct ?? 0}%`, background: p.color }} />
          </span>
          <span className={`${styles.barPct} tabular-nums`}>{p.pct ?? "–"}%</span>
          {p.sub && <span className={styles.barSub}>{p.sub}</span>}
        </li>
      ))}
    </ul>
  );
}

export function MemberList({
  data,
  rows,
}: {
  data: QuizData;
  rows: { member: Pick<QuizMember, "monaCd" | "name" | "partyId" | "district" | "photo">; pct: number | null; sub?: string }[];
}) {
  return (
    <ol className={styles.members}>
      {rows.map(({ member: m, pct, sub }) => {
        const party = data.parties.find((p) => p.id === m.partyId);
        return (
          <li key={m.monaCd}>
            <Link href={`/members/${m.monaCd}?age=22`} className={styles.member}>
              <span className={styles.photo}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {m.photo ? <img src={m.photo} alt="" loading="lazy" /> : <span aria-hidden>{m.name.slice(0, 1)}</span>}
              </span>
              <span className={styles.memberInfo}>
                <strong>{m.name}</strong>
                <span className={styles.memberMeta}>
                  {party ? <PartyMark name={party.name} logo={party.logo} color={party.color} size="xs" /> : "무소속"}
                  {m.district && <span>{m.district}</span>}
                </span>
                {sub && <span className={styles.memberMeta}>{sub}</span>}
              </span>
              <span className={`${styles.memberPct} tabular-nums`}>{pct === null ? "–" : `${pct}%`}</span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

function MemberSearch({ data, answers }: { data: QuizData; answers: Answer[] }) {
  const [q, setQ] = useState("");
  const hits = useMemo(() => {
    const s = q.trim();
    if (!s) return [];
    return data.members.filter((m) => m.name.includes(s) || (m.district ?? "").includes(s)).slice(0, 5);
  }, [q, data.members]);
  return (
    <div className={styles.search}>
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="의원 이름이나 지역구 (예: 강남)"
        aria-label="의원 이름이나 지역구로 찾기"
      />
      {q.trim() && hits.length === 0 && <p className={styles.empty}>찾는 의원이 없어요. 22대 현직 의원만 찾을 수 있어요.</p>}
      {hits.length > 0 && (
        <MemberList
          data={data}
          rows={hits.map((m) => {
            const a = memberAgreement(answers, m);
            return { member: m, pct: a.pct, sub: a.compared ? `${a.compared}건 중 ${a.same}건 같음` : "견줄 문항이 없어요" };
          })}
        />
      )}
    </div>
  );
}
