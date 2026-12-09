import Image from "next/image";
import Link from "next/link";
import { PartyMark } from "@/components/party/PartyMark";
import styles from "./MemberCard.module.scss";

// 겹친 사진도 같은 크기를 써서 이미지 요청이 한 번만 나가게 한다
const SIZES = "(min-width: 1440px) 220px, (min-width: 1280px) 18vw, (min-width: 768px) 24vw, (min-width: 480px) 32vw, 48vw";

export type MemberCardData = {
  monaCd: string;
  name: string;
  district: string | null;
  partyName: string;
  color: string;
  partyLogo: string | null;
  photo: string | null;
};

/** 의원 사진 카드. 사진 아래쪽이 안개처럼 흐려지며 글자와 이어진다(상자 없음). */
export function MemberCard({ m, href, priority }: { m: MemberCardData; href: string; priority?: boolean }) {
  return (
    <Link href={href} className={styles.card}>
      <div className={styles.media}>
        <div className={styles.photo}>
          {m.photo ? (
            <Image
              src={m.photo}
              alt=""
              fill
              sizes={SIZES}
              priority={priority}
            />
          ) : (
            <span className={styles.noPhoto} aria-hidden>
              {m.name.slice(0, 1)}
            </span>
          )}
        </div>
        {m.photo && (
          <>
            <div className={styles.fog} aria-hidden>
              <Image src={m.photo} alt="" fill sizes={SIZES} />
            </div>
            <div className={styles.fog} aria-hidden>
              <Image src={m.photo} alt="" fill sizes={SIZES} />
            </div>
          </>
        )}
        <div className={styles.tint} aria-hidden />
      </div>
      <div className={styles.text}>
        <div className={styles.party}>
          <PartyMark name={m.partyName} logo={m.partyLogo} color={m.color} />
        </div>
        <strong className={styles.name}>{m.name}</strong>
        <span className={styles.district}>{m.district ?? "–"}</span>
      </div>
    </Link>
  );
}

export function MemberGrid({ children }: { children: React.ReactNode }) {
  return <div className={styles.grid}>{children}</div>;
}
