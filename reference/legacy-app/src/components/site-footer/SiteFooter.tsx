import Link from 'next/link';
import styles from './SiteFooter.module.scss';

/** 출처·방법 링크. PC는 푸터에, 모바일은 ☰ 메뉴 맨 아래에 같은 내용을 둔다 */
export function FooterLinks() {
    return (
        <p>
            데이터 출처:{' '}
            <a
                href="https://open.assembly.go.kr"
                target="_blank"
                rel="noreferrer">
                열린국회정보
            </a>{' '}
            <Link href="/credits">정당 로고 등 자료 출처</Link> ·{' '}
            <Link href="/methodology">지표 계산 방법</Link>
        </p>
    );
}

/** PC 푸터. 모바일에서는 내용 없이 후원 단추 자리만 남긴다(출처는 ☰ 메뉴 맨 아래) */
export function SiteFooter() {
    return (
        <footer className={styles.footer}>
            <div className={styles.inner}>
                <FooterLinks />
            </div>
        </footer>
    );
}
