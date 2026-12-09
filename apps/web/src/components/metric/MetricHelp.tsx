import Link from "next/link";
import { InfoTip } from "@/components/help/InfoTip";
import { METRIC_TERMS } from "@/lib/metric-terms";
import styles from "./MetricHelp.module.scss";

export { METRIC_TERMS };

export const METRIC_HELP = Object.fromEntries(METRIC_TERMS) as Record<string, string>;

export function MetricHelp() {
  return (
    <div className={styles.help}>
      <span className={styles.label}>용어</span>
      <ul>
        {METRIC_TERMS.map(([term, def]) => (
          <li key={term}>
            {term}
            <InfoTip title={term}>{def}</InfoTip>
          </li>
        ))}
      </ul>
      <Link href="/methodology">계산 방법</Link>
    </div>
  );
}
