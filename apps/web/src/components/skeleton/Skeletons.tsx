import { Skeleton } from "@seed-design/react";
import pageStyles from "@/components/page/Page.module.scss";
import styles from "./Skeletons.module.scss";

/**
 * 로딩 중 자리 잡기 (SEED Skeleton). 실제 화면과 같은 틀·높이로 그려서, 데이터가 들어와도 레이아웃과 푸터 위치가 튀지 않게 한다.
 * Suspense fallback에는 "불러오는 중…" 같은 글 대신 여기 있는 조각을 쓴다 (AGENTS.md 화면 구성 규칙).
 */

type Size = string | number;

export function Bone({ w = "100%", h = 16, r = "8" }: { w?: Size; h?: Size; r?: "0" | "8" | "16" | "full" }) {
  return <Skeleton radius={r} style={{ width: w, height: h }} aria-hidden />;
}

/** 스크린 리더용 알림과 함께 감싸는 틀 */
export function Loading({ children, label = "불러오는 중" }: { children: React.ReactNode; label?: string }) {
  return (
    <div className={styles.loading} role="status" aria-busy="true">
      <span className={styles.srOnly}>{label}</span>
      {children}
    </div>
  );
}

export function SkTitle() {
  return (
    <div className={styles.title}>
      <Bone w="min(420px, 80%)" h={32} />
      <Bone w="min(260px, 60%)" h={18} />
    </div>
  );
}

/** collapse: 모바일에서 검색창과 "필터" 단추만 보이는 필터 줄(FilterBar search)의 틀 */
export function SkFilters({ n = 3, collapse }: { n?: number; collapse?: boolean }) {
  return (
    <div className={collapse ? `${styles.filters} ${styles.filtersCollapse}` : styles.filters}>
      <div className={styles.filtersSearch}>
        <Bone w="100%" h={40} />
      </div>
      {collapse && (
        <div className={styles.filtersButton}>
          <Bone w={76} h={40} />
        </div>
      )}
      {Array.from({ length: n - 1 }, (_, i) => (
        <div key={i} className={styles.filtersRest}>
          <Bone w={120} h={40} />
        </div>
      ))}
    </div>
  );
}

export function SkStats({ n = 4 }: { n?: number }) {
  return (
    <div className={pageStyles.statGrid}>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className={pageStyles.stat}>
          <Bone w="50%" h={14} />
          <div style={{ height: 8 }} />
          <Bone w="70%" h={26} />
        </div>
      ))}
    </div>
  );
}

/** 표: 머리 한 줄 + 행 */
export function SkTable({ rows = 10, rowH = 44 }: { rows?: number; rowH?: number }) {
  return (
    <div className={styles.table}>
      <Bone h={20} w="40%" />
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={styles.row} style={{ height: rowH }}>
          <Bone w="14%" h={14} />
          <Bone w={`${46 - (i % 3) * 8}%`} h={14} />
          <Bone w="18%" h={14} />
        </div>
      ))}
    </div>
  );
}

export function SkChart({ h = 320 }: { h?: number }) {
  return <Bone h={h} r="16" />;
}

export function SkSection({ title = "30%", children }: { title?: Size; children: React.ReactNode }) {
  return (
    <section className={pageStyles.section}>
      <div className={pageStyles.sectionHead}>
        <Bone w={title} h={24} />
      </div>
      {children}
    </section>
  );
}

/** 카드 목록 (홈 새 글 등) */
export function SkCards({ n = 3, h = 160 }: { n?: number; h?: number }) {
  return (
    <div className={styles.cards}>
      {Array.from({ length: n }, (_, i) => (
        <Bone key={i} h={h} r="16" />
      ))}
    </div>
  );
}

/** 짧은 문단 몇 줄 */
export function SkLines({ n = 3 }: { n?: number }) {
  return (
    <div className={styles.lines}>
      {Array.from({ length: n }, (_, i) => (
        <Bone key={i} w={i === n - 1 ? "60%" : "100%"} h={16} />
      ))}
    </div>
  );
}
