"use client";

import { useState } from "react";
import { Skeleton } from "@seed-design/react";
import { ActionButton } from "seed-design/ui/action-button";
import { Badge } from "seed-design/ui/badge";
import { Chip } from "seed-design/ui/chip";
import { HelpBubbleTooltipTrigger } from "seed-design/ui/help-bubble-tooltip";
import { SearchInput } from "seed-design/ui/search-input";
import { SegmentedControl, SegmentedControlItem } from "seed-design/ui/segmented-control";
import { SelectContent, SelectItem, SelectRoot, SelectTrigger } from "seed-design/ui/select";
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from "seed-design/ui/tabs";
import { PartyVoteTable } from "@/components/vote/VoteParts";
import styles from "./design.module.scss";

const SAMPLE_PARTIES = [
  {
    key: 1,
    party: { name: "더불어민주당", color: "#152484", logo: "/party-logos/democratic.svg" },
    yea: 0,
    nay: 160,
    abstain: 2,
    absent: 5,
  },
  { key: 2, party: { name: "국민의힘", color: "#E61E2B", logo: "/party-logos/people-power.svg" }, yea: 95, nay: 3, abstain: 1, absent: 8 },
  {
    key: 3,
    party: { name: "조국혁신당", color: "#0073CF", logo: "/party-logos/rebuilding-korea.svg" },
    yea: 0,
    nay: 12,
    abstain: 0,
    absent: 0,
  },
  { key: 4, label: "기타·무소속", yea: 2, nay: 6, abstain: 0, absent: 6 },
];

export function DesignShowcase() {
  const [age, setAge] = useState<string[]>(["22"]);
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState("all");

  return (
    <div className={styles.grid}>
      <section className={styles.card}>
        <h2>버튼 · 배지 · 칩</h2>
        <div className={styles.row}>
          <ActionButton variant="brandSolid">브랜드 버튼</ActionButton>
          <ActionButton variant="neutralSolid">중립 버튼</ActionButton>
          <ActionButton variant="neutralWeak">약한 버튼</ActionButton>
          <ActionButton variant="brandOutline">외곽선</ActionButton>
        </div>
        <div className={styles.row}>
          <Badge tone="brand" variant="solid">
            가결
          </Badge>
          <Badge tone="critical" variant="weak">
            부결
          </Badge>
          <Badge tone="neutral" variant="outline">
            법률안
          </Badge>
          <Badge tone="brand" variant="weak">
            박빙
          </Badge>
        </div>
        <div className={styles.row}>
          <Chip.Toggle defaultChecked>
            <Chip.Label>가결만</Chip.Label>
          </Chip.Toggle>
          <Chip.Toggle>
            <Chip.Label>당론 이탈 있음</Chip.Label>
          </Chip.Toggle>
        </div>
      </section>

      <section className={styles.card}>
        <h2>필터 입력</h2>
        <SearchInput placeholder="의원 이름이나 법안명으로 검색" value={query} onValueChange={setQuery} />
        <SelectRoot label="대수" value={age} onValueChange={setAge}>
          <SelectTrigger placeholder="대수 선택" />
          <SelectContent>
            <SelectItem value="22" label="제22대 (2024~)" />
            <SelectItem value="21" label="제21대 (2020~2024)" />
            <SelectItem value="20" label="제20대 (2016~2020)" />
          </SelectContent>
        </SelectRoot>
        <SegmentedControl value={scope} onValueChange={setScope} aria-label="표결 범위">
          <SegmentedControlItem value="all">전체</SegmentedControlItem>
          <SegmentedControlItem value="law">법률안</SegmentedControlItem>
          <SegmentedControlItem value="close">박빙</SegmentedControlItem>
        </SegmentedControl>
      </section>

      <section className={`${styles.card} ${styles.wide}`}>
        <div className={styles.titleRow}>
          <h2>정당별 표결 (예시 데이터)</h2>
          <HelpBubbleTooltipTrigger
            title="정당별 표결"
            description="표결 당시 정당 기준으로 찬성·반대·기권·불참 인원을 세요."
            placement="top"
          >
            <button type="button" className={styles.infoButton} aria-label="정당별 표결 설명">
              ⓘ
            </button>
          </HelpBubbleTooltipTrigger>
        </div>
        <PartyVoteTable rows={SAMPLE_PARTIES} />
      </section>

      <section className={`${styles.card} ${styles.wide}`}>
        <h2>탭 · 로딩</h2>
        <TabsRoot defaultValue="record">
          <TabsList>
            <TabsTrigger value="record">표결 기록</TabsTrigger>
            <TabsTrigger value="stats">지표</TabsTrigger>
            <TabsTrigger value="history">경력</TabsTrigger>
          </TabsList>
          <TabsContent value="record">
            <div className={styles.skeletons}>
              <Skeleton width="full" height="x6" radius="8" />
              <Skeleton width="full" height="x6" radius="8" />
              <Skeleton width="full" height="x6" radius="8" />
            </div>
          </TabsContent>
          <TabsContent value="stats">지표 탭</TabsContent>
          <TabsContent value="history">경력 탭</TabsContent>
        </TabsRoot>
      </section>
    </div>
  );
}
