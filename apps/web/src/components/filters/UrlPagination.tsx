"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Pagination } from "seed-design/ui/pagination";

/** SEED Pagination을 URL의 page 쿼리와 연결한다. */
export function UrlPagination({ page, totalPages }: { page: number; totalPages: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  return (
    <Pagination
      page={page}
      totalPages={totalPages}
      justify="center"
      onPageChange={(next) => {
        const q = new URLSearchParams(params.toString());
        if (next <= 1) q.delete("page");
        else q.set("page", String(next));
        router.push(`${pathname}?${q.toString()}`, { scroll: true });
      }}
    />
  );
}
