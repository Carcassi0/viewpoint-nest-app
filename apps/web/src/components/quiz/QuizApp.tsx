"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { PartyMarks } from "@/components/party/PartyMark";
import type { Answer, QuizData, QuizItem } from "@/lib/quiz/compute";
import styles from "./Quiz.module.scss";
import { QuizResult } from "./QuizResult";
import { QuizShell } from "./QuizShell";

type Phase = "intro" | "play" | "done";

/** 밀어서 고르는 거리(px). 이보다 짧으면 제자리로 돌아온다 */
const COMMIT_DX = 110;

/** 글자·여백을 줄일 수 있는 가장 작은 비율 */
const MIN_FIT = 0.62;

/**
 * 카드 안에서 스크롤이 생기지 않게, 내용이 칸에 다 들어갈 때까지 글자·여백 비율(--fit)을 줄인다.
 * 칸의 크기는 부모가 정하므로 부모 크기가 바뀔 때마다 다시 잰다.
 */
function useFit<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const box = el?.parentElement;
    if (!el || !box) return;
    const fit = () => {
      let f = 1;
      el.style.setProperty("--fit", "1");
      while (f > MIN_FIT && el.scrollHeight > el.clientHeight + 1) {
        f = Math.round((f - 0.04) * 100) / 100;
        el.style.setProperty("--fit", String(f));
      }
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    document.fonts?.ready.then(fit);
    return () => ro.disconnect();
  }, []);
  return ref;
}

/**
 * 성향 테스트 진행. 카드를 오른쪽으로 밀면 찬성, 왼쪽은 반대. 버튼과 키보드(←, →, ↓)로도 고른다.
 * 고르면 그 표결에서 정당들이 어느 쪽이었는지 바로 보여 준다. 응답은 이 컴포넌트 상태에만 있고 어디에도 보내지 않는다.
 */
export function QuizApp({ data }: { data: QuizData }) {
  const [phase, setPhase] = useState<Phase>("intro");
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [shown, setShown] = useState<Answer | null>(null);
  const total = data.items.length;
  const index = answers.length - (shown ? 1 : 0);

  const choose = (a: Answer) => {
    setAnswers((prev) => [...prev, a]);
    setShown(a);
  };
  const next = () => {
    setShown(null);
    if (answers.length >= total) setPhase("done");
  };
  const restart = () => {
    setAnswers([]);
    setShown(null);
    setPhase("play");
  };

  const progress = phase === "play" && (
    <div className={styles.progress} aria-label={`${total}문항 중 ${Math.min(index + 1, total)}번째`}>
      <span className={styles.progressText}>
        {Math.min(index + 1, total)} / {total}
      </span>
      <span className={styles.progressBar}>
        <span style={{ width: `${(answers.length / total) * 100}%` }} />
      </span>
    </div>
  );

  return (
    <QuizShell top={progress} confirmExit={phase !== "done"}>
      {phase === "intro" && <Intro total={total} draft={data.status === "draft"} onStart={() => setPhase("play")} />}
      {phase === "play" &&
        (shown ? (
          <Feedback key={`f${index}`} item={data.items[index]} answer={shown} data={data} last={answers.length >= total} onNext={next} />
        ) : (
          <Deck key={`d${index}`} items={data.items} index={index} onChoose={choose} />
        ))}
      {phase === "done" && <QuizResult data={data} answers={answers} onRestart={restart} />}
    </QuizShell>
  );
}

function Intro({ total, draft, onStart }: { total: number; draft: boolean; onStart: () => void }) {
  return (
    <div className={styles.intro}>
      <div className={styles.introCards} aria-hidden>
        <span />
        <span />
        <span />
      </div>
      <h1>내 생각은 국회 표결과 얼마나 같을까</h1>
      <p>
        22대 국회 본회의에서 정당끼리 의견이 갈린 법안 {total}개를 차례로 보여 드려요. 오른쪽으로 밀면 찬성, 왼쪽으로 밀면 반대예요. 고를
        때마다 실제로 정당들이 어느 쪽이었는지 볼 수 있어요.
      </p>
      <ul className={styles.introNotes}>
        <li>답은 이 브라우저에서만 계산하고, 어디에도 보내거나 저장하지 않아요.</li>
        <li>결과는 지난 표결과 견준 것이고, 누구를 뽑으라는 추천이 아니에요.</li>
        {draft && <li>문항은 아직 검수 전이라 문구가 바뀔 수 있어요.</li>}
      </ul>
      <button type="button" className={styles.primary} onClick={onStart}>
        시작하기
      </button>
    </div>
  );
}

function Deck({ items, index, onChoose }: { items: QuizItem[]; index: number; onChoose: (a: Answer) => void }) {
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [leaving, setLeaving] = useState<Answer | null>(null);
  const start = useRef<{ x: number; id: number } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const item = items[index];
  const nextItem = items[index + 1];

  const commit = useCallback(
    (a: Answer) => {
      if (leaving) return;
      setLeaving(a);
      window.setTimeout(() => onChoose(a), 260);
    },
    [leaving, onChoose],
  );

  useEffect(() => {
    cardRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") commit("yea");
      else if (e.key === "ArrowLeft") commit("nay");
      else if (e.key === "ArrowDown") commit("skip");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [commit]);

  const onPointerDown = (e: React.PointerEvent) => {
    if (leaving || (e.target as HTMLElement).closest("button")) return;
    start.current = { x: e.clientX, id: e.pointerId };
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // 캡처할 수 없는 포인터면 그냥 따라간다
    }
    setDragging(true);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!start.current || start.current.id !== e.pointerId) return;
    setDx(e.clientX - start.current.x);
  };
  const onPointerUp = () => {
    if (!start.current) return;
    start.current = null;
    setDragging(false);
    if (dx > COMMIT_DX) commit("yea");
    else if (dx < -COMMIT_DX) commit("nay");
    else setDx(0);
  };

  const x = leaving === "yea" ? 640 : leaving === "nay" ? -640 : dx;
  const y = leaving === "skip" ? 520 : 0;
  const lean = Math.max(-1, Math.min(1, dx / COMMIT_DX));

  return (
    <div className={styles.play}>
      <div className={styles.deck}>
        {nextItem && (
          <div className={`${styles.card} ${styles.cardNext}`} aria-hidden>
            <CardBody item={nextItem} />
          </div>
        )}
        <div
          ref={cardRef}
          tabIndex={-1}
          className={styles.card}
          data-dragging={dragging || undefined}
          style={{ transform: `translate(${x}px, ${y}px) rotate(${x / 18}deg)`, opacity: leaving ? 0 : 1 }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          aria-label={`${index + 1}번 문항: ${item.title}`}
        >
          <span className={`${styles.stamp} ${styles.stampYea}`} style={{ opacity: leaving === "yea" ? 1 : Math.max(0, lean) }} aria-hidden>
            찬성
          </span>
          <span
            className={`${styles.stamp} ${styles.stampNay}`}
            style={{ opacity: leaving === "nay" ? 1 : Math.max(0, -lean) }}
            aria-hidden
          >
            반대
          </span>
          <CardBody item={item} />
        </div>
      </div>

      <div className={styles.choices}>
        <button type="button" className={styles.nay} onClick={() => commit("nay")}>
          <span aria-hidden>←</span> 반대
        </button>
        <button type="button" className={styles.skip} onClick={() => commit("skip")}>
          모르겠어요
        </button>
        <button type="button" className={styles.yea} onClick={() => commit("yea")}>
          찬성 <span aria-hidden>→</span>
        </button>
      </div>
    </div>
  );
}

function CardBody({ item }: { item: QuizItem }) {
  const ref = useFit<HTMLDivElement>();
  return (
    <div ref={ref} className={styles.cardBody}>
      <h2>{item.title}</h2>
      <p className={styles.statement}>{item.statement}</p>
      <dl className={styles.sides}>
        <div>
          <dt>찬성하는 쪽</dt>
          <dd>{item.pro}</dd>
        </div>
        <div>
          <dt>반대하는 쪽</dt>
          <dd>{item.con}</dd>
        </div>
      </dl>
      <p className={styles.cardFoot}>
        {item.topic} · {item.date} 본회의
      </p>
    </div>
  );
}

const ANSWER_LABEL: Record<Answer, string> = { yea: "찬성", nay: "반대", skip: "잘 모르겠어요" };

function Feedback({
  item,
  answer,
  data,
  last,
  onNext,
}: {
  item: QuizItem;
  answer: Answer;
  data: QuizData;
  last: boolean;
  onNext: () => void;
}) {
  const party = (id: number) => data.parties.find((p) => p.id === id)!;
  const side = (m: "yea" | "nay") => item.parties.filter((p) => !p.boycott && p.majority === m).map((p) => party(p.partyId));
  const boycott = item.parties.filter((p) => p.boycott).map((p) => party(p.partyId));
  const yea = side("yea");
  const nay = side("nay");
  const ref = useRef<HTMLButtonElement>(null);
  const fitRef = useFit<HTMLDivElement>();

  useEffect(() => {
    ref.current?.focus();
  }, []);

  return (
    <div className={styles.play}>
      <div className={styles.feedbackBox}>
        <div ref={fitRef} className={styles.feedback} data-answer={answer}>
          <p className={styles.myAnswer}>
            내 선택 <strong>{ANSWER_LABEL[answer]}</strong>
          </p>
          <h2>{item.title}</h2>
          <p className={styles.outcome}>
            실제 표결: <strong>{item.result ?? "결과 미상"}</strong>
            <span className="tabular-nums">
              {" "}
              · 찬성 {item.yea} · 반대 {item.nay} · 기권 {item.abstain}
            </span>
          </p>

          <div className={styles.split}>
            <div className={styles.sideCol} data-side="yea" data-mine={answer === "yea" || undefined}>
              <span className={styles.sideLabel}>찬성한 정당</span>
              {yea.length ? <PartyMarks parties={yea} size="sm" /> : <span className={styles.none}>없음</span>}
            </div>
            <div className={styles.sideCol} data-side="nay" data-mine={answer === "nay" || undefined}>
              <span className={styles.sideLabel}>반대한 정당</span>
              {nay.length ? <PartyMarks parties={nay} size="sm" /> : <span className={styles.none}>없음</span>}
            </div>
          </div>
          {boycott.length > 0 && (
            <p className={styles.boycott}>
              집단 불참 <PartyMarks parties={boycott} size="xs" />
            </p>
          )}
          <p className={styles.feedbackNote}>정당마다 표결 당시 소속 의원의 다수 의견이에요.</p>
        </div>
      </div>

      <div className={styles.choices}>
        <button ref={ref} type="button" className={styles.primary} onClick={onNext}>
          {last ? "결과 보기" : "다음 문항"}
        </button>
      </div>
    </div>
  );
}
