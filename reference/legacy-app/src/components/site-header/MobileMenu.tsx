'use client';

import {
    IconHorizline3VerticalLine,
    IconXmarkLine,
} from '@karrotmarket/react-monochrome-icon';
import { Divider, Icon, List, Portal, SidePanel } from '@seed-design/react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Fragment, useState } from 'react';
import { FooterLinks } from '@/components/site-footer/SiteFooter';
import { NAV, sectionOf } from './NavLinks';
import styles from './SiteHeader.module.scss';

/**
 * 모바일 주 메뉴: ☰ 단추를 누르면 오른쪽에서 SEED Side Panel이 화면 전체를 덮으며 열리고, 메뉴를 SEED List로 세로로 보여 준다.
 * 화면을 다 덮으니 뒤를 어둡게 하는 Backdrop은 두지 않는다.
 * 지금 있는 메뉴는 List의 highlighted로 표시한다. 메뉴를 고르면 패널을 닫는다.
 */
export function MobileMenu({ pathname }: { pathname?: string }) {
    const [open, setOpen] = useState(false);
    const current = sectionOf(pathname);
    const groups = [...new Set(NAV.map((n) => n.group))];

    return (
        <SidePanel.Root
            open={open}
            onOpenChange={(o) => setOpen(o)}
            direction="right"
            lazyMount
            unmountOnExit>
            <SidePanel.Trigger
                className={styles.menuButton}
                aria-label="메뉴 열기">
                <Icon svg={<IconHorizline3VerticalLine />} />
            </SidePanel.Trigger>
            {/* 헤더(sticky) 안에 두면 헤더의 쌓임 순서에 갇혀 후원 단추가 위로 올라온다. body로 옮기고 층을 올린다 */}
            <Portal>
                <SidePanel.Positioner
                    style={{ '--layer-index': 100 } as React.CSSProperties}>
                    <SidePanel.Content className={styles.menuPanel}>
                        <SidePanel.Header>
                            <SidePanel.Title></SidePanel.Title>
                        </SidePanel.Header>
                        <SidePanel.Body paddingX="spacingX.none">
                            <nav aria-label="주 메뉴">
                                {groups.map((g, i) => (
                                    <Fragment key={g}>
                                        {i > 0 && (
                                            <Divider
                                                className={styles.menuDivider}
                                            />
                                        )}
                                        <List.Root>
                                            {NAV.filter(
                                                (n) => n.group === g,
                                            ).map((item) => {
                                                const here =
                                                    item.href === current;
                                                return (
                                                    <List.Item
                                                        key={item.href}
                                                        highlighted={here}>
                                                        <List.Content asChild>
                                                            <Link
                                                                href={item.href}
                                                                aria-current={
                                                                    here
                                                                        ? 'page'
                                                                        : undefined
                                                                }
                                                                onClick={() =>
                                                                    setOpen(
                                                                        false,
                                                                    )
                                                                }>
                                                                <List.Title
                                                                    className={
                                                                        here
                                                                            ? styles.menuHere
                                                                            : undefined
                                                                    }>
                                                                    {item.label}
                                                                </List.Title>
                                                            </Link>
                                                        </List.Content>
                                                    </List.Item>
                                                );
                                            })}
                                        </List.Root>
                                    </Fragment>
                                ))}
                            </nav>
                            {/* 모바일에는 푸터가 없어서 출처·방법 링크를 메뉴 맨 아래에 작게 둔다. 링크를 누르면 메뉴를 닫는다 */}
                            <div
                                className={styles.menuFoot}
                                onClick={(e) =>
                                    (e.target as Element).closest('a') &&
                                    setOpen(false)
                                }>
                                <FooterLinks />
                            </div>
                        </SidePanel.Body>
                        <SidePanel.CloseButton aria-label="닫기">
                            <Icon svg={<IconXmarkLine />} />
                        </SidePanel.CloseButton>
                    </SidePanel.Content>
                </SidePanel.Positioner>
            </Portal>
        </SidePanel.Root>
    );
}

export function MobileMenuLinks() {
    return <MobileMenu pathname={usePathname()} />;
}
