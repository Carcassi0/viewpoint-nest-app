"use client";

import { IconHeartFill } from "@karrotmarket/react-monochrome-icon";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { SUPPORT_PATH } from "@/lib/support";
import styles from "./Support.module.scss";

/** 오른쪽 아래에 늘 떠 있는 후원 단추. 후원 페이지에서는 숨긴다 */
export function SupportFabButton({ hidden }: { hidden?: boolean }) {
  if (hidden) return null;
  return (
    <Link href={SUPPORT_PATH} className={styles.fab} aria-label="후원" title="후원">
      <IconHeartFill aria-hidden width={22} height={22} />
    </Link>
  );
}

export function SupportFab() {
  const pathname = usePathname();
  return <SupportFabButton hidden={pathname === SUPPORT_PATH} />;
}
