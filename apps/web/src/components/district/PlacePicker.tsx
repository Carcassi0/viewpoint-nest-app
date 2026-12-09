"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Chip } from "seed-design/ui/chip";
import { SearchInput } from "seed-design/ui/search-input";
import { SelectContent, SelectItem, SelectRoot, SelectTrigger } from "seed-design/ui/select";
import type { Option } from "@/components/filters/Filters";
import { PartyMark } from "@/components/party/PartyMark";
import type { DistrictExample, PlaceHit, PlaceTarget } from "@/lib/queries";
import styles from "./PlacePicker.module.scss";

/**
 * 지역 고르기: 검색, 시도 → 시군구 → 읍면동 선택, 예시 선거구 버튼. 값은 URL(sido, sigungu, dong)에 둔다.
 * 상위 단계를 바꾸면 하위 선택은 지운다.
 */
export function PlacePicker({
  sidos,
  sigungus,
  dongs,
  showDong,
  examples,
}: {
  sidos: Option[];
  sigungus: Option[];
  dongs: Option[];
  /** 시군구 안에서 선거구가 나뉠 때만 읍면동 단계를 보인다 */
  showDong: boolean;
  examples: DistrictExample[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  const go = (next: Record<string, string | null | undefined>) => {
    const q = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(next)) {
      if (v) q.set(k, v);
      else q.delete(k);
    }
    startTransition(() => router.replace(`${pathname}?${q}`, { scroll: false }));
  };
  const goTo = (t: PlaceTarget) => go({ sido: t.sido, sigungu: t.sigungu, dong: t.dong });
  const isCurrent = (t: PlaceTarget) =>
    params.get("sido") === t.sido && params.get("sigungu") === t.sigungu && (params.get("dong") ?? null) === t.dong;

  return (
    <div className={styles.picker} aria-busy={pending}>
      <PlaceSearch onPick={goTo} />

      <div className={styles.steps}>
        <Step
          label="시도"
          placeholder="시도 선택"
          options={sidos}
          value={params.get("sido")}
          onChange={(v) => go({ sido: v, sigungu: undefined, dong: undefined })}
        />
        <Step
          label="시군구"
          placeholder="시군구 선택"
          options={sigungus}
          value={params.get("sigungu")}
          disabled={!sigungus.length}
          onChange={(v) => go({ sigungu: v, dong: undefined })}
        />
        {showDong && (
          <Step label="읍면동" placeholder="읍면동 선택" options={dongs} value={params.get("dong")} onChange={(v) => go({ dong: v })} />
        )}
      </div>

      {examples.length > 0 && (
        <div className={styles.examples} role="group" aria-label="예시 선거구">
          {examples.map((e) => (
            <Chip.Toggle key={e.key} size="medium" variant="solid" checked={isCurrent(e)} onCheckedChange={() => goTo(e)}>
              <Chip.Label>{e.label}</Chip.Label>
            </Chip.Toggle>
          ))}
        </div>
      )}
    </div>
  );
}

/** 지역 이름이나 22대 지역구 의원 이름으로 찾기. 입력을 멈추면 서버에 물어 후보를 보여 준다 */
function PlaceSearch({ onPick }: { onPick: (t: PlaceTarget) => void }) {
  const [q, setQ] = useState("");
  // 받은 후보는 어느 검색어의 것인지와 함께 둔다. 지금 검색어와 다르면 보이지 않는다
  const [result, setResult] = useState<{ q: string; hits: PlaceHit[] } | null>(null);
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  const hits = q.trim() && result?.q === q.trim() ? result.hits : null;

  useEffect(() => {
    const s = q.trim();
    if (!s) return;
    const ctrl = new AbortController();
    const t = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/district/search?q=${encodeURIComponent(s)}`, { signal: ctrl.signal });
        if (res.ok) {
          setResult({ q: s, hits: await res.json() });
          setActive(0);
        }
      } catch {
        // 입력이 바뀌어 취소된 요청
      }
    }, 180);
    return () => {
      window.clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  const pick = (h: PlaceHit) => {
    onPick(h);
    setQ("");
    setResult(null);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!hits?.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (i + 1) % hits.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i - 1 + hits.length) % hits.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      pick(hits[active]);
    } else if (e.key === "Escape") {
      setResult(null);
    }
  };

  return (
    <div className={styles.search}>
      <SearchInput
        aria-label="지역이나 의원 이름으로 찾기"
        placeholder="동네나 의원 이름 (예: 역삼동)"
        value={q}
        onValueChange={setQ}
        inputProps={{
          onKeyDown,
          role: "combobox",
          "aria-expanded": !!hits?.length,
          "aria-controls": "place-hits",
          "aria-activedescendant": hits?.length ? `place-hit-${active}` : undefined,
          autoComplete: "off",
        }}
      />
      {hits && (
        <ul id="place-hits" ref={listRef} className={styles.hits} role="listbox" aria-label="찾은 지역">
          {hits.length === 0 && <li className={styles.noHit}>찾는 지역이나 의원이 없어요.</li>}
          {hits.map((h, i) => (
            <li
              key={`${h.kind}-${h.label}-${h.kind === "member" ? h.name : ""}`}
              id={`place-hit-${i}`}
              role="option"
              aria-selected={i === active}
              className={styles.hit}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActive(i)}
              onClick={() => pick(h)}
            >
              {h.kind === "member" ? (
                <>
                  <strong>{h.name}</strong>
                  <PartyMark name={h.partyName} logo={h.partyLogo} color={h.color} size="xs" />
                  <span className={styles.hitSub}>{h.label}</span>
                </>
              ) : (
                <span>{h.label}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Step({
  label,
  placeholder,
  options,
  value,
  disabled,
  onChange,
}: {
  label: string;
  placeholder: string;
  options: Option[];
  value: string | null;
  disabled?: boolean;
  onChange: (v: string) => void;
}) {
  return (
    <div className={styles.step}>
      <SelectRoot label={label} value={value ? [value] : []} disabled={disabled} onValueChange={(v) => v[0] && onChange(v[0])}>
        <SelectTrigger placeholder={placeholder} />
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value} label={o.label} />
          ))}
        </SelectContent>
      </SelectRoot>
    </div>
  );
}
