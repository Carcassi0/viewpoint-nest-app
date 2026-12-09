import { parseBillSummary, summaryLength } from "@/lib/bill-summary";
import { Collapsible } from "./Collapsible";
import styles from "./Bill.module.scss";

/** 제안이유 및 주요내용. 원문은 국회가 작성한 것이라 고치지 않고 절·문단만 나눈다. */
export function BillSummary({ summary }: { summary: string | null }) {
  const sections = parseBillSummary(summary);
  if (!sections.length) return null;
  return (
    <Collapsible collapsible={summaryLength(sections) > 700}>
      <div className={styles.summary}>
        {sections.map((s, i) => (
          <section key={i}>
            {s.title && <h3>{s.title}</h3>}
            {s.paragraphs.map((p, j) => (
              <p key={j} className={p.item ? styles.item : undefined}>
                {p.text}
              </p>
            ))}
          </section>
        ))}
      </div>
    </Collapsible>
  );
}
