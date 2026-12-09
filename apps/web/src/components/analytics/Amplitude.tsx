"use client";

import { initAll } from "@amplitude/unified";
import { useEffect } from "react";

/** 맥에서 띄운 주소(localhost, 사설망 IP, .local). 배포 빌드를 로컬에서 `next start`로 열어도 기록하지 않는다 */
function isLocalHost(host: string): boolean {
  return (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host === "::1" ||
    host === "[::1]" ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  );
}

/**
 * Amplitude 초기화. 브라우저에서 한 번만 실행한다(서버 렌더링에서는 돌지 않는다).
 * 배포 환경에서만 켠다: `next dev`이거나 로컬 주소로 열면 초기화하지 않으므로 track()도 보내지지 않는다.
 */
export function Amplitude() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || isLocalHost(window.location.hostname)) return;
    const key = process.env.NEXT_PUBLIC_AMPLITUDE_API_KEY;
    if (!key) {
      console.error("[amplitude] NEXT_PUBLIC_AMPLITUDE_API_KEY is not set — no events will be sent");
      return;
    }
    // 키는 첫 번째 인자로 따로 넘긴다. 옵션 객체 하나로만 부르면 아무것도 초기화되지 않는다
    initAll(key, {
      serverZone: "US",
      analytics: { autocapture: true },
      sessionReplay: { sampleRate: 1 },
    });
  }, []);
  return null;
}
