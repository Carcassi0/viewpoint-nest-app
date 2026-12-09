import styles from "./Bill.module.scss";

/** 처리 경과에 쓰는 값. 표결 상세(RollCallDetail)와 의안 상세가 같이 쓴다 */
export type BillProgress = {
  billName: string;
  kind: string | null;
  committee: string | null;
  proposer: string | null;
  proposedAt: string | null;
  committeeReferredAt: string | null;
  committeeProcessedAt: string | null;
  committeeResult: string | null;
  lawReferredAt: string | null;
  lawProcessedAt: string | null;
  lawResult: string | null;
  plenaryResolvedAt: string | null;
  plenaryConfName: string | null;
  plenaryResult: string | null;
  govTransferredAt: string | null;
  promulgatedAt: string | null;
  promulgationNo: string | null;
  promulgatedLawName: string | null;
  /** 본회의 표결 결과와 날짜. 표결이 없으면 null */
  result: string | null;
  date: string | null;
  /** 아직 처리되지 않은(계류 중인) 의안이면 true. 다음 단계를 회색으로 보여 준다 */
  pending?: boolean;
};

type Step = { label: string; date: string | null; detail?: string | null; pending?: boolean };

/** 발의 → 위원회 → 법사위 → 본회의 → 정부 이송 → 공포. 자료가 있는 단계만 보여 준다(SEED에 단계 표시 컴포넌트가 없어 직접 만듦). */
export function BillTimeline({ d }: { d: BillProgress }) {
  const steps: Step[] = [];
  // 위원회 대안은 위원회 심사를 마친 뒤 위원장이 제안하므로 '발의'가 아니라 대안 제안으로 표시한다.
  const isAlternative = d.billName.includes("(대안)");
  if (d.proposedAt) steps.push({ label: isAlternative ? "위원회 대안 제안" : "발의·제출", date: d.proposedAt, detail: d.proposer });
  const reviewing = !!d.pending && !d.committeeProcessedAt;
  if (d.committeeReferredAt || d.committeeProcessedAt)
    steps.push({
      label: d.committee ? `${d.committee} 심사` : "위원회 심사",
      date: d.committeeProcessedAt ?? d.committeeReferredAt,
      detail:
        [d.committeeReferredAt && `회부 ${d.committeeReferredAt}`, reviewing ? "심사 중" : d.committeeResult].filter(Boolean).join(" · ") ||
        null,
      pending: reviewing,
    });
  else if (d.pending) steps.push({ label: "위원회 심사", date: null, detail: "아직 위원회에 회부되지 않았어요", pending: true });
  if (d.lawReferredAt || d.lawProcessedAt)
    steps.push({ label: "법사위 체계·자구 심사", date: d.lawProcessedAt ?? d.lawReferredAt, detail: d.lawResult });
  if (d.plenaryResolvedAt || d.date || d.plenaryResult)
    steps.push({
      label: "본회의 의결",
      date: d.plenaryResolvedAt ?? d.date,
      detail: [d.plenaryResult ?? d.result, d.plenaryConfName].filter(Boolean).join(" · ") || null,
    });
  else if (d.pending && !reviewing) steps.push({ label: "본회의 의결", date: null, detail: "아직 의결 전이에요", pending: true });
  const passed = (d.plenaryResult ?? d.result ?? "").endsWith("가결");
  if (d.govTransferredAt) steps.push({ label: "정부 이송", date: d.govTransferredAt });
  if (d.promulgatedAt)
    steps.push({
      label: "공포",
      date: d.promulgatedAt,
      detail: [d.promulgatedLawName, d.promulgationNo && `법률 제${d.promulgationNo}호`].filter(Boolean).join(" · ") || null,
    });
  else if (passed && d.kind === "법률안")
    steps.push({ label: "공포", date: null, detail: "아직 공포 전이거나 기록이 없어요", pending: true });

  // 날짜순으로 정렬(같은 날은 위 순서 유지), 미완료 단계는 끝에
  const ordered = steps
    .map((s, i) => ({ s, i }))
    .sort((a, b) => {
      if (!a.s.date || !b.s.date) return (a.s.date ? 0 : 1) - (b.s.date ? 0 : 1) || a.i - b.i;
      return a.s.date.localeCompare(b.s.date) || a.i - b.i;
    })
    .map(({ s }) => s);

  return (
    <ol className={styles.timeline}>
      {ordered.map((s) => (
        <li key={s.label} data-pending={s.pending || undefined}>
          <span className={styles.dot} aria-hidden />
          <div className={styles.stepLabel}>{s.label}</div>
          {s.date && <div className={`${styles.stepDate} tabular-nums`}>{s.date}</div>}
          {s.detail && <div className={styles.stepDetail}>{s.detail}</div>}
        </li>
      ))}
    </ol>
  );
}
