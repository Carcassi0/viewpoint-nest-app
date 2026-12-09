import styles from "./Skeletons.module.scss";
import {
  Bone,
  Loading,
  SkCards,
  SkChart,
  SkFilters,
  SkLines,
  SkSection,
  SkStats,
  SkTable,
  SkTitle,
} from "./Skeletons";
import memberStyles from "@/app/members/[monaCd]/member.module.scss";

/** 페이지별 로딩 틀. 각 페이지의 Suspense 안쪽과 같은 순서·높이로 그린다 */

export function ListSkeleton({
  filters = 4,
  rows = 12,
  collapse,
}: {
  filters?: number;
  rows?: number;
  /** 모바일에서 검색 말고 필터를 접는 페이지(표결·의원 목록) */
  collapse?: boolean;
}) {
  return (
    <Loading>
      <SkFilters n={filters} collapse={collapse} />
      <Bone w={80} h={16} />
      <SkTable rows={rows} rowH={56} />
    </Loading>
  );
}

export function MapSkeleton() {
  return (
    <Loading>
      <SkFilters n={1} />
      <SkChart h={420} />
      {/* 모형 숫자 네 개는 상자 없이 한 줄로, 가르는 표결은 카드 */}
      <div className={styles.facts}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i}>
            <Bone w={88} h={14} />
            <div style={{ height: 6 }} />
            <Bone w={72} h={22} />
          </div>
        ))}
      </div>
      <SkSection>
        <SkCards n={6} h={132} />
      </SkSection>
    </Loading>
  );
}

export function DistrictSkeleton() {
  return (
    <Loading>
      <div className={styles.district}>
        <div className={styles.districtSide}>
          <Bone h={44} r="full" />
          <Bone h={48} />
          <Bone h={48} />
          <div className={styles.chips}>
            {[96, 120, 88, 110, 100, 130, 92, 124].map((w, i) => (
              <Bone key={i} w={w} h={36} r="full" />
            ))}
          </div>
        </div>
        <Bone h={240} r="16" />
      </div>
    </Loading>
  );
}

export function VoteDetailSkeleton() {
  return (
    <Loading>
      <SkTitle />
      <SkSection title="25%">
        <SkLines n={4} />
      </SkSection>
      <SkSection title="20%">
        <Bone h={48} />
      </SkSection>
      <SkSection title="20%">
        <SkStats n={4} />
      </SkSection>
      <SkSection title="20%">
        <SkChart h={280} />
      </SkSection>
      <SkSection title="25%">
        <SkTable rows={5} />
      </SkSection>
    </Loading>
  );
}

export function MemberDetailSkeleton() {
  return (
    <Loading>
      <div className={memberStyles.top}>
        <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
          <div className={memberStyles.photo}>
            <Bone w="100%" h="100%" r="16" />
          </div>
          <div style={{ flex: 1 }}>
            <SkTitle />
          </div>
        </div>
        <div className={memberStyles.stats}>
          <div className={memberStyles.figures}>
            {[0, 1].map((i) => (
              <div key={i}>
                <Bone w="50%" h={14} />
                <div style={{ height: 8 }} />
                <Bone w="60%" h={36} />
                <div style={{ height: 8 }} />
                <Bone w="80%" h={12} />
              </div>
            ))}
          </div>
          <div className={memberStyles.split}>
            <Bone h={8} r="full" />
            <div style={{ height: 12 }} />
            <Bone w="70%" h={14} />
          </div>
          <SkSection title="20%">
            <SkTable rows={3} />
          </SkSection>
        </div>
      </div>
      <SkSection title="20%">
        <SkChart h={200} />
      </SkSection>
      <SkSection title="20%">
        <SkTable rows={10} rowH={56} />
      </SkSection>
    </Loading>
  );
}

export function PartyDetailSkeleton() {
  return (
    <Loading>
      <SkTitle />
      <SkFilters n={1} />
      <SkStats n={4} />
      <SkSection title="20%">
        <SkChart h={200} />
      </SkSection>
      <SkSection title="20%">
        <SkChart h={220} />
      </SkSection>
      <SkSection title="30%">
        <SkTable rows={6} />
      </SkSection>
    </Loading>
  );
}

export function BillDetailSkeleton() {
  return (
    <Loading>
      <SkTitle />
      <SkSection title="25%">
        <SkLines n={6} />
      </SkSection>
      <SkSection title="15%">
        <SkTable rows={4} rowH={64} />
      </SkSection>
    </Loading>
  );
}

export function CommitteeDetailSkeleton() {
  return (
    <Loading>
      <SkTitle />
      <SkStats n={4} />
      <SkSection title="10%">
        <SkCards n={6} h={240} />
      </SkSection>
      <SkSection title="15%">
        <SkChart h={240} />
      </SkSection>
      <SkSection title="15%">
        <SkTable rows={8} rowH={64} />
      </SkSection>
    </Loading>
  );
}

export function HomeOverviewSkeleton() {
  return (
    <Loading>
      <SkSection title={180}>
        <SkStats n={4} />
      </SkSection>
      <SkSection title={120}>
        <SkChart h={180} />
      </SkSection>
      <SkSection title={200}>
        <SkTable rows={6} rowH={52} />
      </SkSection>
    </Loading>
  );
}

export { SkCards };
