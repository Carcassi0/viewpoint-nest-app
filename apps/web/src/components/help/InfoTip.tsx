"use client";

import { IconILowercaseSerifCircleLine } from "@karrotmarket/react-monochrome-icon";
import type { ReactNode } from "react";
import { HelpBubbleTooltipTriggerPortal } from "seed-design/ui/help-bubble-tooltip";
import styles from "./InfoTip.module.scss";

/**
 * 데이터 설명·해석 팁용 ⓘ 버튼. 마우스를 올리거나 키보드로 포커스하면 SEED Help Bubble Tooltip으로 설명이 나온다.
 * 서비스 전체에서 데이터 설명과 읽는 법은 화면에 늘어놓지 않고 이것으로 보여 준다 (AGENTS.md 화면 구성 규칙).
 * 툴팁 안의 링크는 누르기 어려우므로 설명에는 글만 넣고, 링크는 툴팁 밖에 둔다.
 * 스크롤 영역·고정 헤더에 잘리지 않게 포털로 띄운다.
 */
export function InfoTip({ title, children }: { title: string; children: ReactNode }) {
  return (
    <HelpBubbleTooltipTriggerPortal title={title} description={children} placement="bottom" contentProps={{ style: { maxWidth: 320 } }}>
      <button type="button" className={styles.button} aria-label={`${title} 설명`}>
        <IconILowercaseSerifCircleLine aria-hidden />
      </button>
    </HelpBubbleTooltipTriggerPortal>
  );
}
