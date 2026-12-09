"use client";

import { ScrollFog } from "@seed-design/react";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

type Side = "top" | "bottom" | "left" | "right";

/**
 * 스크롤 영역. 서비스의 모든 스크롤 영역은 이것으로 감싼다 (SEED Scroll Fog).
 * SEED ScrollFog는 지정한 방향에 늘 안개를 깔아서, 처음 위치에서도 첫 열이 흐려진다.
 * 그래서 더 볼 내용이 남은 쪽에만 안개를 켠다.
 *
 * axis: x 가로(표·메뉴), y 세로(긴 목록, maxHeight와 함께)
 */
export function Scroller({
  axis = "x",
  maxHeight,
  size = 24,
  hideScrollBar = false,
  className,
  style,
  label,
  children,
}: {
  axis?: "x" | "y";
  maxHeight?: number | string;
  size?: number;
  hideScrollBar?: boolean;
  className?: string;
  style?: CSSProperties;
  /** 키보드로 스크롤할 수 있게 tabIndex를 줄 때 낭독기가 읽을 이름 */
  label?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [sides, setSides] = useState<Side[]>([]);

  const update = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const next: Side[] = [];
    if (axis === "x") {
      if (el.scrollLeft > 1) next.push("left");
      if (el.scrollLeft + el.clientWidth < el.scrollWidth - 1) next.push("right");
    } else {
      if (el.scrollTop > 1) next.push("top");
      if (el.scrollTop + el.clientHeight < el.scrollHeight - 1) next.push("bottom");
    }
    setSides((prev) => (prev.join() === next.join() ? prev : next));
  }, [axis]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    for (const child of Array.from(el.children)) ro.observe(child);
    return () => ro.disconnect();
  }, [update]);

  const scrollable = sides.length > 0;
  return (
    <ScrollFog
      ref={ref}
      placement={sides}
      size={size}
      hideScrollBar={hideScrollBar}
      onScroll={update}
      className={className}
      // 넘칠 때만 키보드 포커스를 받는다
      tabIndex={scrollable && label ? 0 : undefined}
      role={label ? "region" : undefined}
      aria-label={label}
      style={{
        height: "auto",
        overflowX: axis === "x" ? "auto" : "hidden",
        overflowY: axis === "y" ? "auto" : "hidden",
        maxHeight: axis === "y" ? maxHeight : undefined,
        ...style,
      }}
    >
      {children}
    </ScrollFog>
  );
}
