"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useTransition } from "react";

/** 필터 값을 URL 쿼리에 쓴다. 값을 바꾸면 page는 1로 돌아간다. */
export function useUrlState() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  const set = useCallback(
    (updates: Record<string, string | undefined>) => {
      const q = new URLSearchParams(params.toString());
      for (const [k, v] of Object.entries(updates)) {
        if (v === undefined || v === "") q.delete(k);
        else q.set(k, v);
      }
      q.delete("page");
      const qs = q.toString();
      startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
    },
    [params, pathname, router],
  );

  return { get: (k: string) => params.get(k) ?? undefined, keys: () => [...new Set(params.keys())], set, pending };
}
