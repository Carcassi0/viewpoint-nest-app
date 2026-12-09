"use client";

import { useState, type ReactNode } from "react";
import { ActionButton } from "seed-design/ui/action-button";
import styles from "./Bill.module.scss";

/** 긴 본문을 일정 높이까지만 보여 주고 SEED 버튼으로 펼친다. 내용은 서버에서 렌더링된 그대로 받는다. */
export function Collapsible({ children, collapsible }: { children: ReactNode; collapsible: boolean }) {
  const [open, setOpen] = useState(false);
  if (!collapsible) return <div>{children}</div>;
  return (
    <div>
      <div className={open ? undefined : styles.collapsed} id="bill-summary-body">
        {children}
      </div>
      <div className={styles.toggle}>
        <ActionButton
          variant="neutralWeak"
          size="small"
          aria-expanded={open}
          aria-controls="bill-summary-body"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? "접기" : "전체 내용 보기"}
        </ActionButton>
      </div>
    </div>
  );
}
