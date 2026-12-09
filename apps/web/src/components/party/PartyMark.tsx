import Image from "next/image";
import type { ReactNode } from "react";
import styles from "./PartyMark.module.scss";

/**
 * 정당 표시. **본문 문장 밖에서는 정당 이름을 글자로 쓰지 않고 항상 이 컴포넌트를 쓴다** (docs/writing-principles.md 3.5).
 * - 로고가 있으면 로고, 없으면(무소속·로고 없는 소수 정당) 색 점 + 이름.
 * - 로고의 대체 텍스트와 title은 정당 이름이라 화면 낭독기와 마우스 올림에서 이름이 나온다.
 * - 로고는 가로·세로 비율이 정당마다 달라 높이만 맞추고 폭은 비율대로 둔다.
 * 크기: xs 표·목록·차트 툴팁 안(글줄 높이), sm 의원 카드, md 정당 표, lg 페이지 제목.
 */
export function PartyMark({
  name,
  logo,
  color,
  size = "sm",
}: {
  name: string;
  logo: string | null | undefined;
  color: string;
  size?: "xs" | "sm" | "md" | "lg";
}) {
  if (!logo) {
    return (
      <span className={styles.text} data-size={size}>
        <i style={{ background: color }} aria-hidden />
        {name}
      </span>
    );
  }
  return (
    <Image
      src={logo}
      alt={name}
      title={name}
      width={120}
      height={24}
      className={styles.logo}
      data-size={size}
      // SVG는 최적화 대상이 아니고 크기가 작아 그대로 쓴다
      unoptimized
    />
  );
}

/** 정당 여러 개를 나란히. after는 정당마다 뒤에 붙일 내용(예: 인원) */
export function PartyMarks({
  parties,
  size = "xs",
  after,
}: {
  parties: { name: string; color: string; logo: string | null }[];
  size?: "xs" | "sm";
  after?: (index: number) => ReactNode;
}) {
  return (
    <span className={styles.group}>
      {parties.map((p, i) => (
        <span key={`${p.name}-${p.logo ?? ""}`} className={styles.item}>
          <PartyMark name={p.name} logo={p.logo} color={p.color} size={size} />
          {after?.(i)}
        </span>
      ))}
    </span>
  );
}
