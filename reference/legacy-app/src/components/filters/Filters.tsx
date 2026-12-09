"use client";

import { IconSlider2HorizontalLine } from "@karrotmarket/react-monochrome-icon";
import { useId, useState } from "react";
import { ActionButton } from "seed-design/ui/action-button";
import { Chip } from "seed-design/ui/chip";
import { SearchInput } from "seed-design/ui/search-input";
import { SelectContent, SelectItem, SelectRoot, SelectTrigger } from "seed-design/ui/select";
import { PartyMark } from "@/components/party/PartyMark";
import { useUrlState } from "./useUrlState";
import styles from "./Filters.module.scss";

/** URL에서 필터로 치지 않는 값: 검색어와 쪽 번호 */
const NOT_FILTERS = new Set(["q", "page"]);

/**
 * 필터 줄. search를 넘기면 모바일에서는 검색창만 보이고, 나머지 필터는 "필터" 단추를 눌러야 펼쳐진다.
 * 넓은 화면에서는 모두 한 줄로 펼쳐 둔다.
 */
export function FilterBar({ children, search }: { children?: React.ReactNode; search?: React.ReactNode }) {
  const url = useUrlState();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  if (!search) return <div className={styles.bar}>{children}</div>;

  // 기본값이 아닐 때만 URL에 남으므로, 검색어·쪽 번호 말고 남은 값의 수가 켜진 필터 수다
  const active = url.keys().filter((k) => !NOT_FILTERS.has(k)).length;
  return (
    <div className={`${styles.bar} ${styles.collapsible}`}>
      <div className={styles.searchRow}>
        {search}
        {children && (
          <ActionButton
            className={styles.filterButton}
            variant={active ? "neutralSolid" : "neutralWeak"}
            size="medium"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((o) => !o)}
          >
            <IconSlider2HorizontalLine aria-hidden width={18} height={18} />
            필터{active > 0 && <span className="tabular-nums"> {active}</span>}
          </ActionButton>
        )}
      </div>
      {children && (
        <div id={panelId} className={styles.panel} data-open={open || undefined}>
          {children}
        </div>
      )}
    </div>
  );
}

/** 켜고 끄는 필터 칩 묶음. 고르는 필터와 따로 한 줄을 차지한다 */
export function FilterToggles({ children }: { children: React.ReactNode }) {
  return <div className={styles.toggles}>{children}</div>;
}

/** Enter로 검색어를 URL에 반영 */
export function SearchFilter({ param = "q", placeholder }: { param?: string; placeholder: string }) {
  const url = useUrlState();
  const current = url.get(param) ?? "";
  const [value, setValue] = useState(current);
  // URL 값이 바뀌면(뒤로 가기 등) 입력값도 맞춘다
  const [prev, setPrev] = useState(current);
  if (prev !== current) {
    setPrev(current);
    setValue(current);
  }
  return (
    <div className={styles.search}>
      <SearchInput
        placeholder={placeholder}
        value={value}
        onValueChange={(v) => {
          setValue(v);
          if (v === "" && current) url.set({ [param]: undefined });
        }}
        onSubmit={(v) => url.set({ [param]: v.trim() || undefined })}
        blurOnSubmit={false}
      />
    </div>
  );
}

export type Option = { value: string; label: string };

export function SelectFilter({
  param,
  label,
  options,
  defaultValue,
  allLabel,
}: {
  param: string;
  label: string;
  options: Option[];
  defaultValue?: string;
  /** 지정하면 '전체' 선택지를 맨 앞에 둔다 */
  allLabel?: string;
}) {
  const url = useUrlState();
  const ALL = "__all__";
  const current = url.get(param) ?? defaultValue ?? (allLabel ? ALL : options[0]?.value);
  const items = allLabel ? [{ value: ALL, label: allLabel }, ...options] : options;
  return (
    <div className={styles.select}>
      <SelectRoot
        label={label}
        value={current ? [current] : []}
        onValueChange={(v) => {
          const next = v[0];
          url.set({ [param]: !next || next === ALL || next === defaultValue ? undefined : next });
        }}
      >
        <SelectTrigger placeholder={label} />
        <SelectContent>
          {items.map((o) => (
            <SelectItem key={o.value} value={o.value} label={o.label} />
          ))}
        </SelectContent>
      </SelectRoot>
    </div>
  );
}

export function ToggleFilter({ param, label }: { param: string; label: string }) {
  const url = useUrlState();
  const on = url.get(param) === "1";
  return (
    <Chip.Toggle checked={on} onCheckedChange={(checked: boolean) => url.set({ [param]: checked ? "1" : undefined })}>
      <Chip.Label>{label}</Chip.Label>
    </Chip.Toggle>
  );
}

export type PartyOptionItem = { value: string; name: string; color: string; logo: string | null };

/**
 * 정당 고르기. 정당은 글자 대신 로고로 보여 줘야 해서(docs/writing-principles.md 3.5)
 * 글자만 넣을 수 있는 Select 대신 로고를 넣은 라디오 칩 줄로 둔다.
 */
export function PartyFilter({ param, label, allLabel, options }: { param: string; label: string; allLabel: string; options: PartyOptionItem[] }) {
  const url = useUrlState();
  const ALL = "__all__";
  const current = url.get(param) ?? ALL;
  return (
    <div className={styles.partyFilter} role="group" aria-label={label}>
      <span className={styles.partyFilterLabel}>{label}</span>
      <Chip.RadioRoot value={current} onValueChange={(v: string) => url.set({ [param]: v === ALL ? undefined : v })} aria-label={label}>
        <Chip.RadioItem value={ALL}>
          <Chip.Label>{allLabel}</Chip.Label>
        </Chip.RadioItem>
        {options.map((o) => (
          <Chip.RadioItem key={o.value} value={o.value}>
            <Chip.Label>
              <PartyMark name={o.name} logo={o.logo} color={o.color} size="xs" />
            </Chip.Label>
          </Chip.RadioItem>
        ))}
      </Chip.RadioRoot>
    </div>
  );
}
