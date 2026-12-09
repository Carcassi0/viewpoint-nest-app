"use client";

import IconXmarkLine from "@karrotmarket/react-monochrome-icon/IconXmarkLine";
import { useRouter } from "next/navigation";
import { ResponsivePair } from "@seed-design/react";
import { useEffect, useState, type ReactNode } from "react";
import { DialogAction, DialogContent, DialogFooter, DialogRoot } from "seed-design/ui/dialog";
import styles from "./Quiz.module.scss";

/**
 * 성향 테스트 전체 화면 틀. 사이트 헤더·푸터 위를 덮고, 오른쪽 위 X로 나간다.
 * confirmExit이면 나가기 전에 SEED Dialog로 한 번 더 묻는다.
 */
export function QuizShell({ children, top, confirmExit }: { children: ReactNode; top?: ReactNode; confirmExit: boolean }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);

  const leave = () => router.push("/");
  const requestExit = () => (confirmExit ? setAsking(true) : leave());

  // 뒤 페이지가 스크롤되지 않게 잠그고, Esc로 나가기를 묻는다
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !asking) {
        e.preventDefault();
        if (confirmExit) setAsking(true);
        else router.push("/");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [asking, confirmExit, router]);

  return (
    <div className={styles.shell} role="dialog" aria-modal="true" aria-label="성향 테스트">
      <div className={styles.topBar}>
        <div className={styles.topSlot}>{top}</div>
        <button type="button" className={styles.close} onClick={requestExit} aria-label="테스트 나가기">
          <IconXmarkLine aria-hidden />
        </button>
      </div>
      <div className={styles.stage}>{children}</div>

      <DialogRoot open={asking} onOpenChange={setAsking}>
        <DialogContent title="테스트를 그만할까요?" description="지금까지 고른 답은 저장되지 않아요." showCloseButton={false}>
          <DialogFooter>
            {/* 두 단추 사이 간격: SEED Dialog 예시처럼 ResponsivePair로 나란히(좁으면 위아래로) 둔다 */}
            <ResponsivePair gap="x2">
              <DialogAction variant="neutralWeak" size="large" onClick={() => setAsking(false)}>
                계속하기
              </DialogAction>
              <DialogAction variant="criticalSolid" size="large" onClick={leave}>
                그만하기
              </DialogAction>
            </ResponsivePair>
          </DialogFooter>
        </DialogContent>
      </DialogRoot>
    </div>
  );
}
