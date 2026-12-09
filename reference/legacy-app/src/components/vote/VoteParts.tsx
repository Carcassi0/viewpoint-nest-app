import type { Choice } from "@/lib/queries";
import { CHOICE_LABEL, num } from "@/lib/format";
import { PartyMark } from "@/components/party/PartyMark";
import { Scroller } from "@/components/scroll/Scroller";
import styles from "./VoteParts.module.scss";

const CHOICES: Choice[] = ["yea", "nay", "abstain", "absent"];

type Tally = { yea: number; nay: number; abstain: number; absent: number };

/** 찬성·반대·기권·불참 인원을 한 줄 글로. 선택지마다 글자 색을 달리한다 */
export function VoteTally({ compact, ...t }: Tally & { compact?: boolean }) {
  return (
    <span className={compact ? `${styles.tally} ${styles.compact}` : styles.tally}>
      {CHOICES.map((c) => (
        <span key={c} className={styles[`fg_${c}`]} data-zero={t[c] === 0 || undefined}>
          {CHOICE_LABEL[c]} <b className="tabular-nums">{num(t[c])}</b>
        </span>
      ))}
    </span>
  );
}

export function VoteCounts(t: Tally) {
  return (
    <dl className={styles.counts}>
      {CHOICES.map((c) => (
        <div key={c} className={styles[`fg_${c}`]}>
          <dt>{CHOICE_LABEL[c]}</dt>
          <dd className="tabular-nums">{num(t[c])}</dd>
        </div>
      ))}
    </dl>
  );
}

export type PartyTallyRow = Tally & {
  key: string | number;
  /** 없으면 label을 글자로 */
  party?: { name: string; color: string; logo: string | null };
  label?: string;
  boycott?: boolean;
};

/** 정당별 찬성·반대·기권·불참 인원 표 */
export function PartyVoteTable({ rows }: { rows: PartyTallyRow[] }) {
  return (
    <Scroller axis="x">
      <table className={styles.partyTable}>
        <thead>
          <tr>
            <th scope="col">정당</th>
            <th scope="col">인원</th>
            {CHOICES.map((c) => (
              <th key={c} scope="col" className={styles[`fg_${c}`]}>
                {CHOICE_LABEL[c]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <th scope="row">
                <span className={styles.partyCell}>
                  {r.party ? <PartyMark name={r.party.name} logo={r.party.logo} color={r.party.color} size="sm" /> : r.label}
                  {r.boycott && <BoycottTag />}
                </span>
              </th>
              <td className="tabular-nums">{num(r.yea + r.nay + r.abstain + r.absent)}</td>
              {CHOICES.map((c) => (
                <td key={c} className={`${styles[`fg_${c}`]} tabular-nums`} data-zero={r[c] === 0 || undefined}>
                  {num(r[c])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Scroller>
  );
}

export function ChoiceTag({ choice }: { choice: Choice }) {
  return <span className={`${styles.tag} ${styles[`tag_${choice}`]}`}>{CHOICE_LABEL[choice]}</span>;
}

/** 정당 집단 불참 표시. 동기(항의·일정 등)는 판단하지 않는다 → /methodology#boycott */
export function BoycottTag({ label = "집단 불참", link = true }: { label?: string; link?: boolean }) {
  // 링크 안에 들어갈 때는(목록의 안건명 등) a를 중첩하지 않도록 span으로
  if (!link) return <span className={styles.boycott}>{label}</span>;
  return (
    <a
      href="/methodology#boycott"
      className={styles.boycott}
      title="소속 정당 의원 대부분이 함께 불참한 표결이에요. 누르면 판정 기준이 나와요."
    >
      {label}
    </a>
  );
}

export function ResultTag({ result }: { result: string | null }) {
  if (!result) return null;
  // 가결·부결 말고 다른 결과(대안반영폐기, 철회, 계류 중 등)는 중립 색으로 보여 준다
  const tone = result.endsWith("가결") ? styles.passed : result === "부결" ? styles.rejected : styles.neutral;
  return <span className={`${styles.result} ${tone}`}>{result}</span>;
}
