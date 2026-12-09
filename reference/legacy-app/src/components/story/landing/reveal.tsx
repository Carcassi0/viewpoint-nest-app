"use client";

import { createContext, createElement, useContext, useEffect, useRef, useState, type ReactNode } from "react";

/**
 * 기획 글 랜딩 화면의 스크롤 효과.
 * - LandingContext: 기획 글 안에서만 true. 브리핑처럼 같은 그림 컴포넌트를 쓰는 다른 화면은 움직이지 않는다.
 * - Reveal: 화면에 들어오면 data-reveal="done"이 되고, 안쪽 차트는 useRevealProgress로 0→1 진행도를 받아 차오른다.
 * - 서버 렌더와 자바스크립트가 없을 때는 "static"이라 처음부터 다 보인다. 움직임 줄이기 설정이면 효과를 끈다.
 */
export const LandingContext = createContext(false);

export type RevealState = "static" | "pending" | "done";
const RevealCtx = createContext<RevealState>("static");

function reducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** 요소가 화면에 들어왔는지 (한 번 들어오면 계속 done) */
export function useRevealState(ref: React.RefObject<Element | null>, enabled: boolean, threshold = 0.15): RevealState {
  const [state, setState] = useState<RevealState>("static");
  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el || reducedMotion()) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setState("done");
          io.disconnect();
        } else setState((s) => (s === "static" ? "pending" : s));
      },
      { threshold, rootMargin: "0px 0px -8% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref, enabled, threshold]);
  return state;
}

export function Reveal({ as = "div", className, children }: { as?: "div" | "figure"; className?: string; children: ReactNode }) {
  const landing = useContext(LandingContext);
  const ref = useRef<HTMLElement>(null);
  const state = useRevealState(ref, landing);
  return <RevealCtx.Provider value={state}>{createElement(as, { ref, className, "data-reveal": state }, children)}</RevealCtx.Provider>;
}

/** 0→1 진행도 (ease-out). 효과가 없는 곳에서는 늘 1 */
export function useRevealProgress(duration = 1100, delay = 350): number {
  const state = useContext(RevealCtx);
  const [t, setT] = useState(1);
  useEffect(() => {
    if (state !== "done") return;
    let raf = 0;
    // 그림이 떠오르는 동안 잠깐 기다렸다가 차오르기 시작한다
    const start = performance.now() + delay;
    const tick = (now: number) => {
      const x = Math.max(0, Math.min(1, (now - start) / duration));
      setT(1 - Math.pow(1 - x, 3));
      if (x < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [state, duration, delay]);
  return state === "pending" ? 0 : t;
}
