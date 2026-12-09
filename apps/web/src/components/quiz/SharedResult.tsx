"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { decodeResult, type QuizData } from "@/lib/quiz/compute";
import styles from "./Quiz.module.scss";
import { MemberList, PartyBars } from "./QuizResult";
import { QuizShell } from "./QuizShell";

/** 공유받은 결과 링크. 링크에는 일치도만 있어서 문항별 답은 보여 줄 수 없다 */
export function SharedResult({ data }: { data: QuizData }) {
  const r = decodeResult(useSearchParams());
  const parties = r.parties.flatMap(({ id, pct }) => {
    const p = data.parties.find((x) => x.id === id);
    return p ? [{ ...p, pct }] : [];
  });
  const members = r.members.flatMap(({ monaCd, pct }) => {
    const m = data.members.find((x) => x.monaCd === monaCd);
    return m ? [{ member: m, pct }] : [];
  });
  const stale = r.version !== data.version;

  return (
    <QuizShell confirmExit={false}>
      <div className={styles.result}>
        <header className={styles.resultHead}>
          <h1>공유받은 성향 테스트 결과</h1>
          <p>
            누군가 22대 본회의 표결 {data.items.length}건과 자기 답을 견준 결과예요. 링크에는 일치도만 담겨 있어서, 문항별 답은 알 수
            없어요.
          </p>
          {stale && <p className={styles.empty}>지금과 다른 문항 버전의 결과예요.</p>}
        </header>
        {parties.length === 0 ? (
          <p className={styles.empty}>링크에서 결과를 읽지 못했어요.</p>
        ) : (
          <>
            <section className={styles.block}>
              <h2>정당과 같은 쪽이었던 비율</h2>
              <PartyBars rows={parties} />
            </section>
            {members.length > 0 && (
              <section className={styles.block}>
                <h2>가장 비슷하게 투표한 의원</h2>
                <MemberList data={data} rows={members} />
              </section>
            )}
          </>
        )}
        <div className={styles.resultActions}>
          <Link href="/quiz" className={styles.primary}>
            나도 해 보기
          </Link>
        </div>
      </div>
    </QuizShell>
  );
}
