"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { PartyMark } from "@/components/party/PartyMark";
import { ChoiceTag } from "@/components/vote/VoteParts";
import type { Choice } from "@/lib/queries";
import styles from "./MemberPeek.module.scss";

export type PeekMember = {
  monaCd: string;
  name: string;
  partyName: string;
  color: string;
  logo: string | null;
  district: string | null;
  reelection: string | null;
  photo: string | null;
  choice?: Choice;
};

/** 처음 열 때만 잠깐 기다린다(지나가며 스친 이름에 카드가 깜빡이지 않게). 한 번 열린 뒤에는 이름을 옮기면 바로 바뀐다 */
const OPEN_DELAY = 70;
/** 이름 사이 빈칸을 지나는 동안 카드를 닫지 않고 기다리는 시간 */
const CLOSE_DELAY = 140;
const CARD_W = 248;
const GAP = 8;

// ---------- 사진 미리 받기 ----------
// 받아서 디코딩까지 끝낸 이미지를 붙잡아 둔다. 카드의 <img>는 같은 주소라 메모리 캐시에서 바로 그려진다.
const warmed = new Map<string, HTMLImageElement>();

function warm(src: string, priority = false): void {
  if (warmed.has(src)) return;
  const img = new Image();
  img.decoding = "async";
  if (priority) img.fetchPriority = "high";
  img.src = src;
  warmed.set(src, img);
  img.decode().catch(() => {});
}

/** 여러 장을 한 번에 몰아 보내지 않고, 브라우저가 한가할 때 몇 장씩 받는다 */
function warmAll(srcs: string[]): () => void {
  let i = 0;
  let stopped = false;
  const idle =
    typeof window.requestIdleCallback === "function"
      ? (cb: () => void) => window.requestIdleCallback(cb, { timeout: 300 })
      : (cb: () => void) => window.setTimeout(cb, 16);
  const step = () => {
    if (stopped) return;
    for (const end = i + 12; i < end && i < srcs.length; i++) warm(srcs[i]);
    if (i < srcs.length) idle(step);
  };
  idle(step);
  return () => {
    stopped = true;
  };
}

const canHover = () => window.matchMedia("(hover: hover) and (pointer: fine)").matches;

type Open = { m: PeekMember; rect: DOMRect };

/**
 * 안쪽에서 `data-peek="{monaCd}"`가 붙은 이름에 마우스를 올리거나 키보드로 옮기면 의원 사진과 간단한 정보를 띄운다.
 * - 이름마다 컴포넌트를 두지 않고 이벤트 위임으로 카드 하나만 쓴다(수백 명 명단).
 * - 마우스를 쓰는 기기에서는 명단이 화면에 가까워지면 사진을 미리 받아 디코딩해 둔다. 빠르게 훑어도 사진이 늦게 뜨지 않는다.
 * - 터치 기기에서는 카드를 띄우지 않는다(누르면 의원 페이지로 간다).
 */
export function MemberPeek({ members, children }: { members: PeekMember[]; children: ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<Open | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const openTimer = useRef<number | undefined>(undefined);
  const closeTimer = useRef<number | undefined>(undefined);
  const isOpen = useRef(false);
  const byId = useMemo(() => new Map(members.map((m) => [m.monaCd, m])), [members]);

  // 명단이 화면 가까이 오면(또는 마우스가 들어오면) 사진을 미리 받는다
  useEffect(() => {
    const root = rootRef.current;
    if (!root || !canHover()) return;
    const srcs = members.map((m) => m.photo).filter((s): s is string => !!s);
    let stop: (() => void) | undefined;
    const start = () => {
      if (stop) return;
      stop = warmAll(srcs);
      io.disconnect();
      root.removeEventListener("pointerenter", start);
    };
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && start(), { rootMargin: "800px 0px" });
    io.observe(root);
    root.addEventListener("pointerenter", start);
    return () => {
      io.disconnect();
      root.removeEventListener("pointerenter", start);
      stop?.();
    };
  }, [members]);

  const clearTimers = () => {
    window.clearTimeout(openTimer.current);
    window.clearTimeout(closeTimer.current);
  };

  const show = useCallback((el: HTMLElement, immediate: boolean) => {
    const m = byId.get(el.dataset.peek ?? "");
    if (!m) return;
    if (m.photo) warm(m.photo, true);
    clearTimers();
    const go = () => {
      isOpen.current = true;
      setOpen({ m, rect: el.getBoundingClientRect() });
    };
    if (immediate || isOpen.current) go();
    else openTimer.current = window.setTimeout(go, OPEN_DELAY);
  }, [byId]);

  const hide = useCallback((immediate: boolean) => {
    clearTimers();
    const go = () => {
      isOpen.current = false;
      setOpen(null);
      setPos(null);
    };
    if (immediate) go();
    else closeTimer.current = window.setTimeout(go, CLOSE_DELAY);
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const target = (e: Event) => (e.target as Element | null)?.closest<HTMLElement>("[data-peek]") ?? null;
    const over = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const el = target(e);
      if (el) show(el, false);
    };
    const out = (e: PointerEvent) => {
      if (e.pointerType === "touch" || !target(e)) return;
      const next = (e.relatedTarget as Element | null)?.closest("[data-peek]");
      if (!next) hide(false);
    };
    const focusIn = (e: FocusEvent) => {
      const el = target(e);
      if (el && el.matches(":focus-visible")) show(el, true);
    };
    const focusOut = (e: FocusEvent) => target(e) && hide(true);
    const close = () => hide(true);
    const key = (e: KeyboardEvent) => e.key === "Escape" && hide(true);
    root.addEventListener("pointerover", over);
    root.addEventListener("pointerout", out);
    root.addEventListener("focusin", focusIn);
    root.addEventListener("focusout", focusOut);
    root.addEventListener("pointerdown", close);
    window.addEventListener("scroll", close, { passive: true, capture: true });
    window.addEventListener("resize", close);
    window.addEventListener("keydown", key);
    return () => {
      clearTimers();
      root.removeEventListener("pointerover", over);
      root.removeEventListener("pointerout", out);
      root.removeEventListener("focusin", focusIn);
      root.removeEventListener("focusout", focusOut);
      root.removeEventListener("pointerdown", close);
      window.removeEventListener("scroll", close, { capture: true });
      window.removeEventListener("resize", close);
      window.removeEventListener("keydown", key);
    };
  }, [show, hide]);

  // 카드 높이를 재서 이름 위(자리가 없으면 아래)에 두고, 화면 밖으로 나가지 않게 맞춘다
  useLayoutEffect(() => {
    if (!open || !cardRef.current) return;
    const { rect } = open;
    const h = cardRef.current.offsetHeight;
    const vw = document.documentElement.clientWidth;
    const left = Math.min(Math.max(rect.left + rect.width / 2 - CARD_W / 2, 8), vw - CARD_W - 8);
    const above = rect.top - GAP - h;
    const top = above >= 8 ? above : rect.bottom + GAP;
    setPos({ left, top });
  }, [open]);

  const m = open?.m;
  return (
    <div ref={rootRef}>
      {children}
      {m &&
        createPortal(
          <div
            ref={cardRef}
            className={styles.card}
            role="tooltip"
            style={{ width: CARD_W, left: pos?.left ?? 0, top: pos?.top ?? 0, visibility: pos ? "visible" : "hidden" }}
          >
            <div className={styles.photo}>
              {m.photo ? (
                // 미리 받아 둔 같은 주소를 쓴다. next/image를 거치면 주소가 달라져 미리 받은 것이 쓰이지 않는다
                // eslint-disable-next-line @next/next/no-img-element
                <img key={m.monaCd} src={m.photo} alt="" width={230} height={323} decoding="sync" />
              ) : (
                <span aria-hidden>{m.name.slice(0, 1)}</span>
              )}
            </div>
            <div className={styles.text}>
              <strong>{m.name}</strong>
              <PartyMark name={m.partyName} logo={m.logo} color={m.color} size="xs" />
              {(m.district || m.reelection) && (
                <span className={styles.sub}>{[m.district, m.reelection].filter(Boolean).join(" · ")}</span>
              )}
              {m.choice && (
                <span className={styles.choice}>
                  <ChoiceTag choice={m.choice} />
                </span>
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
