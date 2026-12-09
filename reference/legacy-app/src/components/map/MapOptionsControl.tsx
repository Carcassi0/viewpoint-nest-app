"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { IconCheckmarkFatLine } from "@karrotmarket/react-monochrome-icon";
import { Chip } from "seed-design/ui/chip";
import { SegmentedControl, SegmentedControlItem } from "seed-design/ui/segmented-control";
import type { MapOptions } from "@/lib/queries";
import styles from "./MapParts.module.scss";

/**
 * 표결 지도 설정: 1차원·2차원, 집단 불참을 반대로 본 모형. 값은 URL(dim=2, boycott=nay)에 두고
 * 서버가 그 모형으로 지도를 다시 그린다. 같은 URL을 쓰는 네 화면(표결 지도, 표결·정당·의원 상세)에 같이 적용된다.
 */
export function MapOptionsControl({ options }: { options: MapOptions }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  const go = (next: MapOptions) => {
    const q = new URLSearchParams(params.toString());
    if (next.dims === 2) q.set("dim", "2");
    else q.delete("dim");
    if (next.boycottNay) q.set("boycott", "nay");
    else q.delete("boycott");
    const s = q.toString();
    startTransition(() => router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false }));
  };

  return (
    <div className={styles.options} aria-busy={pending}>
      <SegmentedControl
        aria-label="지도 차원"
        value={String(options.dims)}
        onValueChange={(v) => go({ ...options, dims: v === "2" ? 2 : 1 })}
      >
        <SegmentedControlItem value="1">1차원</SegmentedControlItem>
        <SegmentedControlItem value="2">2차원</SegmentedControlItem>
      </SegmentedControl>
      {/* 테두리가 아니라 배경으로 상태를 보인다: 꺼짐은 옅은 회색, 켜짐은 진한 배경 + 체크 */}
      <Chip.Toggle
        size="medium"
        variant="solid"
        checked={options.boycottNay}
        onCheckedChange={(on) => go({ ...options, boycottNay: on })}
      >
        {options.boycottNay && (
          <Chip.PrefixIcon>
            <IconCheckmarkFatLine />
          </Chip.PrefixIcon>
        )}
        <Chip.Label>집단 불참을 반대로</Chip.Label>
      </Chip.Toggle>
    </div>
  );
}
