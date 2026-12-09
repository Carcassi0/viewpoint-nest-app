"use client";

import { useContext, useEffect, useRef, useState, type ReactNode } from "react";
import styles from "./Landing.module.scss";
import { LandingContext } from "./reveal";

/**
 * 기획 글의 한 장(h2 하나). 한 화면 높이를 차지하고, 화면 가운데를 지나는 장만 또렷하게(data-active) 보인다.
 * 처음 화면에 들어올 때 제목과 문단이 차례로 떠오른다(data-reveal).
 */
export function StorySection({
  id,
  number,
  title,
  kind,
  children,
}: {
  id: string;
  number?: number;
  title?: ReactNode;
  kind: "hero" | "intro" | "chapter" | "end";
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const landing = useContext(LandingContext);
  const [live, setLive] = useState(false);
  const [active, setActive] = useState(false);

  // 제목과 본문 덩어리를 하나씩 지켜보다가, 화면에 들어오면 data-in="1"로 떠오르게 한다
  useEffect(() => {
    const el = ref.current;
    if (!landing || !el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const blocks = el.querySelectorAll<HTMLElement>(`.${styles.chapterHead}, .${styles.body} > *, .${styles.hero} > *`);
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries)
          if (e.isIntersecting) {
            (e.target as HTMLElement).dataset.in = "1";
            io.unobserve(e.target);
          }
      },
      { rootMargin: "0px 0px -6% 0px" },
    );
    blocks.forEach((b) => {
      if (!b.dataset.in) b.dataset.in = "0";
      io.observe(b);
    });
    setLive(true);
    return () => io.disconnect();
  }, [landing]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // 화면 세로 가운데 줄에 걸친 장이 지금 읽는 장이다
    const io = new IntersectionObserver(([e]) => setActive(e.isIntersecting), { rootMargin: "-50% 0px -50% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <section ref={ref} id={id} className={styles.section} data-kind={kind} data-live={live || undefined} data-active={active || undefined}>
      <div className={styles.inner}>
        {title && (
          <header className={styles.chapterHead}>
            {number != null && <span className={styles.chapterNum}>{String(number).padStart(2, "0")}</span>}
            <h2>{title}</h2>
          </header>
        )}
        <div className={styles.body}>{children}</div>
      </div>
    </section>
  );
}

/** 오른쪽 장 목록. 지금 읽는 장을 표시하고, 누르면 그 장으로 간다 */
export function StoryNav({ items }: { items: { id: string; label: string }[] }) {
  const [current, setCurrent] = useState<string | null>(null);
  useEffect(() => {
    const els = items.map((i) => document.getElementById(i.id)).filter((e): e is HTMLElement => !!e);
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setCurrent(e.target.id);
      },
      { rootMargin: "-50% 0px -50% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [items]);
  return (
    <nav className={styles.nav} aria-label="글 차례">
      <ol>
        {items.map((i) => (
          <li key={i.id}>
            <a href={`#${i.id}`} aria-current={current === i.id ? "location" : undefined}>
              <span className={styles.navDot} aria-hidden />
              <span className={styles.navLabel}>{i.label}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function LandingRoot({ children }: { children: ReactNode }) {
  return (
    <LandingContext.Provider value={true}>
      <div className={styles.landing} data-landing>
        {children}
      </div>
    </LandingContext.Provider>
  );
}
