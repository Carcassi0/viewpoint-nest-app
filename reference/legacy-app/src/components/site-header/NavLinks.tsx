"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { Scroller } from "@/components/scroll/Scroller";
import { SegmentedControl, SegmentedControlItem } from "seed-design/ui/segmented-control";
import styles from "./SiteHeader.module.scss";

/**
 * 주 메뉴 목록. 넓은 화면은 Segmented Control, 모바일은 ☰ 단추로 여는 SEED Side Panel이 같은 목록을 쓴다.
 * group: 모바일 메뉴에서 구분선으로 나누는 묶음 (데이터 / 글 / 참여)
 */
export const NAV = [
  { href: "/votes", label: "표결", group: 0 },
  { href: "/members", label: "의원", group: 0 },
  { href: "/parties", label: "정당", group: 0 },
  { href: "/committees", label: "위원회", group: 0 },
  { href: "/map", label: "표결 지도", group: 0 },
  { href: "/district", label: "우리 지역", group: 0 },
  { href: "/stories", label: "기획", group: 1 },
  { href: "/briefings", label: "브리핑", group: 1 },
  { href: "/quiz", label: "성향 테스트", group: 2 },
];

/** 아무 메뉴에도 속하지 않는 페이지(홈 등)의 값. 표시기가 사라진다 */
const NONE = "";

export function sectionOf(pathname: string | undefined) {
  if (!pathname) return NONE;
  return NAV.find((item) => pathname === item.href || pathname.startsWith(item.href + "/"))?.href ?? NONE;
}

/**
 * 주 메뉴: SEED Segmented Control. 고르면 그 페이지로 이동한다.
 * 칸이 화면보다 넓으면(모바일) 가로로 스크롤되고, 더 있는 쪽에 Scroll Fog가 깔린다.
 * pathname이 없으면(정적 셸·Suspense fallback) 아무것도 고르지 않은 상태로 그린다.
 */
export function NavList({ pathname }: { pathname?: string }) {
  const router = useRouter();
  const current = sectionOf(pathname);

  const navRef = useRef<HTMLElement>(null);

  // Link의 자동 prefetch를 대신한다
  useEffect(() => {
    for (const item of NAV) router.prefetch(item.href);
  }, [router]);

  // 모바일에서 고른 메뉴가 화면 밖이면 가로로 당겨 보여 준다 (페이지 세로 위치는 건드리지 않는다)
  useEffect(() => {
    const nav = navRef.current;
    const item = nav?.querySelector<HTMLElement>("[data-checked]");
    const scroller = item?.closest<HTMLElement>(".seed-scroll-fog");
    if (!item || !scroller) return;
    const left = item.offsetLeft - (scroller.clientWidth - item.offsetWidth) / 2;
    scroller.scrollTo({ left: Math.max(0, left) });
  }, [current]);

  return (
    <nav aria-label="주 메뉴" className={styles.navWrap} ref={navRef}>
      <Scroller axis="x" hideScrollBar size={32} className={styles.navScroll}>
        <SegmentedControl
          aria-label="주 메뉴"
          value={current}
          onValueChange={(href: string) => {
            if (href && href !== current) router.push(href);
          }}
          className={`${styles.nav} ${current === NONE ? styles.navNone : ""}`}
        >
          {NAV.map((item) => (
            <SegmentedControlItem key={item.href} value={item.href} className={styles.navItem}>
              {item.label}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
      </Scroller>
    </nav>
  );
}

export function NavLinks() {
  return <NavList pathname={usePathname()} />;
}
