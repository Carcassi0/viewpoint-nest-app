"use client";

import { track } from "@amplitude/unified";
import { IconCheckmarkLine, IconSquare2StackedLine } from "@karrotmarket/react-monochrome-icon";
import { useEffect, useState } from "react";
import { ActionButton } from "seed-design/ui/action-button";
import styles from "./Support.module.scss";

/** 계좌번호 복사. 은행 앱에 바로 붙여 넣을 수 있게 숫자만 복사한다 */
export function CopyAccount({ bank, number, holder }: { bank: string; number: string; holder: string }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  // 단추 글은 2초 뒤 되돌리지만, 예금주 안내는 이체하는 동안 볼 수 있게 남겨 둔다
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(number.replace(/\D/g, ""));
      setFailed(false);
      setCopied(true);
      track("Support Account Copied");
      setShown(true);
    } catch {
      setFailed(true);
    }
  };

  return (
    <div className={styles.copy}>
      <ActionButton variant="brandSolid" size="large" onClick={copy} className={styles.copyButton}>
        {copied ? <IconCheckmarkLine aria-hidden width={18} height={18} /> : <IconSquare2StackedLine aria-hidden width={18} height={18} />}
        {copied ? "복사했어요" : "계좌번호 복사"}
      </ActionButton>
      <p className={styles.copyStatus} role="status" aria-live="polite">
        {shown && !failed && `${bank} 계좌번호를 복사했어요. 예금주는 ${holder}이에요.`}
        {failed && "복사하지 못했어요. 계좌번호를 길게 눌러 직접 복사해 주세요."}
      </p>
    </div>
  );
}
