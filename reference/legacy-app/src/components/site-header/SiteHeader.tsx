import Image from 'next/image';
import Link from 'next/link';
import { Suspense } from 'react';
import { HeaderFog } from './HeaderFog';
import { MobileMenu, MobileMenuLinks } from './MobileMenu';
import { NavLinks, NavList } from './NavLinks';
import styles from './SiteHeader.module.scss';

export function SiteHeader() {
    return (
        <header className={styles.header}>
            <div className={styles.inner}>
                <Link
                    href="/"
                    className={styles.logo}
                    aria-label="ViewPoint 홈">
                    <Image
                        src="/logo.png"
                        alt="ViewPoint"
                        width={637}
                        height={62}
                        priority
                    />
                </Link>
                {/* 넓은 화면: Segmented Control / 모바일: ☰ 단추 + Side Panel. 어느 쪽을 보일지는 CSS가 정한다 */}
                <div className={styles.desktopNav}>
                    <Suspense fallback={<NavList />}>
                        <NavLinks />
                    </Suspense>
                </div>
                <div className={styles.mobileNav}>
                    <Suspense fallback={<MobileMenu />}>
                        <MobileMenuLinks />
                    </Suspense>
                </div>
            </div>
            <HeaderFog />
        </header>
    );
}
