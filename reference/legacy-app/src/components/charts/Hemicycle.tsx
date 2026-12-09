import type { Choice } from "@/lib/queries";
import { CHOICE_LABEL } from "@/lib/format";
import { hemicycleSeats } from "./seat-layout";
import styles from "./Hemicycle.module.scss";
import { InfoTip } from "@/components/help/InfoTip";

export type HemicycleMember = {
  monaCd: string;
  name: string;
  partyName: string;
  partyColor: string;
  choice: Choice;
};

const CHOICE_ORDER: Choice[] = ["yea", "abstain", "absent", "nay"];
const W = 400;
const C = W / 2;

/**
 * 의석 배치도. 정당 순서대로 왼쪽부터 자리를 채우고 좌석 색은 표결 선택을 뜻한다.
 * 바깥 띠는 정당 구역. SEED에 없는 시각화라 SVG로 직접 그린다(서버 렌더링, 좌석은 의원 페이지 링크).
 */
export function Hemicycle({ parties, members }: { parties: { name: string; color: string }[]; members: HemicycleMember[] }) {
  const ordered = parties.flatMap((p) =>
    members
      .filter((m) => m.partyName === p.name)
      .sort((a, b) => CHOICE_ORDER.indexOf(a.choice) - CHOICE_ORDER.indexOf(b.choice) || a.name.localeCompare(b.name, "ko")),
  );
  const seats = hemicycleSeats(ordered.length, { width: W });
  const angleOf = (i: number) => Math.atan2(C - seats[i].y, seats[i].x - C);

  // 정당 구역 띠: 각 정당 첫·끝 좌석의 각도 범위
  const bands: { name: string; color: string; from: number; to: number }[] = [];
  let i = 0;
  for (const p of parties) {
    const n = ordered.filter((m) => m.partyName === p.name).length;
    if (!n) continue;
    bands.push({ name: p.name, color: p.color, from: angleOf(i), to: angleOf(i + n - 1) });
    i += n;
  }
  const R = C + 6;
  const pt = (a: number) => `${(C + R * Math.cos(a)).toFixed(2)} ${(C - R * Math.sin(a)).toFixed(2)}`;

  return (
    <figure className={styles.figure}>
      <svg viewBox={`-10 -10 ${W + 20} ${C + 16}`} className={styles.svg} role="img" aria-label="의석 배치도: 정당별 표결">
        {bands.map((b) => (
          <path key={b.name} d={`M ${pt(b.from)} A ${R} ${R} 0 0 1 ${pt(b.to)}`} stroke={b.color} className={styles.band}>
            <title>{b.name}</title>
          </path>
        ))}
        {ordered.map((m, k) => (
          <a key={m.monaCd} href={`/members/${m.monaCd}`}>
            <circle cx={seats[k].x} cy={seats[k].y} r={seats[k].r} className={styles[m.choice]} style={{ "--i": k } as React.CSSProperties}>
              <title>{`${m.name} · ${m.partyName} · ${CHOICE_LABEL[m.choice]}`}</title>
            </circle>
          </a>
        ))}
      </svg>
      <figcaption className={styles.legend}>
        {(["yea", "nay", "abstain", "absent"] as Choice[]).map((c) => (
          <span key={c}>
            <i className={styles[c]} aria-hidden />
            {CHOICE_LABEL[c]}
          </span>
        ))}
        <InfoTip title="배치도 읽는 법">바깥 띠는 정당이에요. 좌석에 마우스를 올리면 의원 이름이 보여요.</InfoTip>
      </figcaption>
    </figure>
  );
}
