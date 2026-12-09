import type { ReactNode } from 'react';
import { InfoTip } from '@/components/help/InfoTip';
import styles from './Page.module.scss';

export function Page({ children }: { children: ReactNode }) {
    return <div className={styles.page}>{children}</div>;
}

/**
 * 페이지 제목. 제목 위에 붙는 작은 라벨(eyebrow·kicker: "기획", "22대 국회의원" 등)은 두지 않는다 (AGENTS.md 화면 구성 규칙).
 * description은 늘 보여야 하는 정보(글 요약, 안건 정보 등)에만 쓰고, 페이지 설명용 부제목·툴팁은 두지 않는다.
 */
export function PageHeader({
    title,
    description,
}: {
    title: ReactNode;
    description?: ReactNode;
}) {
    return (
        <header className={styles.header}>
            <h1>{title}</h1>
            {description && <p>{description}</p>}
        </header>
    );
}

/** help: 이 섹션 데이터의 설명·읽는 법. 제목 옆 ⓘ 툴팁으로 보인다 */
export function Section({
    title,
    children,
    aside,
    help,
}: {
    title: ReactNode;
    children: ReactNode;
    aside?: ReactNode;
    help?: ReactNode;
}) {
    return (
        <section className={styles.section}>
            <div className={styles.sectionHead}>
                <h2>
                    {title}
                    {help && (
                        <InfoTip
                            title={typeof title === 'string' ? title : '설명'}>
                            {help}
                        </InfoTip>
                    )}
                </h2>
                {aside}
            </div>
            {children}
        </section>
    );
}

export function ResultCount({
    total,
    unit = '건',
}: {
    total: number;
    unit?: string;
}) {
    return (
        <p className={styles.count}>
            총{' '}
            <strong className="tabular-nums">
                {total.toLocaleString('ko-KR')}
            </strong>
            {unit}
        </p>
    );
}

/** hint: 늘 보이는 보조 숫자(건수 등). help: 지표 정의·읽는 법, 라벨 옆 ⓘ 툴팁 */
export function Stat({
    label,
    value,
    hint,
    help,
}: {
    label: ReactNode;
    value: ReactNode;
    hint?: ReactNode;
    help?: ReactNode;
}) {
    return (
        <div className={styles.stat}>
            <div className={styles.statLabel}>
                {label}
                {help && (
                    <InfoTip title={typeof label === 'string' ? label : '설명'}>
                        {help}
                    </InfoTip>
                )}
            </div>
            <div className={`${styles.statValue} tabular-nums`}>{value}</div>
            {hint && <div className={styles.statHint}>{hint}</div>}
        </div>
    );
}

export function StatGrid({ children }: { children: ReactNode }) {
    return <div className={styles.statGrid}>{children}</div>;
}
