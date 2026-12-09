"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./SiteHeader.module.scss";

/**
 * 고정 헤더와 본문 사이의 Scroll Fog.
 * 문서 전체가 스크롤되므로 SEED ScrollFog(스크롤 컨테이너 마스크)를 쓸 수 없어, 헤더 아래에 같은 곡선의 안개를 깔고
 * 본문이 헤더 밑으로 들어갔을 때(스크롤했을 때)만 보이게 한다.
 */
export function HeaderFog() {
  const [on, setOn] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  // 헤더 높이를 --header-h로 알려 준다 (기획 글의 한 화면 높이·스크롤 위치 계산에 쓴다)
  useEffect(() => {
    const header = ref.current?.parentElement;
    if (!header) return;
    const ro = new ResizeObserver(() => document.documentElement.style.setProperty("--header-h", `${header.offsetHeight}px`));
    ro.observe(header);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const update = () => setOn(window.scrollY > 0);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  return <div ref={ref} className={styles.fog} data-on={on || undefined} aria-hidden />;
}
