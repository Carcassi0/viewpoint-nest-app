import type { Metadata } from "next";
import { DesignShowcase } from "./DesignShowcase";
import styles from "./design.module.scss";

export const metadata: Metadata = { title: "디자인 점검", robots: { index: false, follow: true } };

/** SEED 컴포넌트·브랜드 색·폰트·차트가 Next.js에서 제대로 동작하는지 확인하는 페이지 */
export default function DesignPage() {
  return (
    <div className={styles.page}>
      <h1>디자인 점검</h1>
      <p className={styles.lead}>
        SEED 컴포넌트, 브랜드 색 <code>#2ba6ff</code>, Wanted Sans, Recharts 조합을 확인하는 페이지예요(라이트 모드
        전용).
      </p>
      <div className={styles.swatches}>
        {[100, 200, 300, 400, 500, 600, 700, 800, 900, 1000].map((step) => (
          <div key={step} className={styles.swatch} style={{ background: `var(--vp-brand-${step})` }}>
            <span>{step}</span>
          </div>
        ))}
      </div>
      <DesignShowcase />
    </div>
  );
}
