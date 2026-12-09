import type { Metadata, Viewport } from 'next';
import '@seed-design/css/all.css';
import 'wanted-sans/fonts/webfonts/variable/split/WantedSansVariable.css';
import '@/styles/globals.scss';
import { SiteHeader } from '@/components/site-header/SiteHeader';
import { Amplitude } from '@/components/analytics/Amplitude';
import { SiteFooter } from '@/components/site-footer/SiteFooter';
import { SupportFab, SupportFabButton } from '@/components/support/SupportFab';
import { Suspense } from 'react';
import { SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from '@/lib/seo/site';

// 사파리 아래쪽 주소창 뒤로도 본문이 비쳐 보이게 화면 끝까지 쓴다 (viewport-fit=cover).
// 가려지면 안 되는 곳은 safe-area 값(--seed-safe-area-*)으로 비운다.
export const viewport: Viewport = {
    width: 'device-width',
    initialScale: 1,
    viewportFit: 'cover',
    themeColor: '#ffffff',
    colorScheme: 'light',
};

export const metadata: Metadata = {
    metadataBase: new URL(SITE_URL),
    title: {
        default: SITE_TITLE,
        template: '%s · ViewPoint',
    },
    description: SITE_DESCRIPTION,
    applicationName: SITE_NAME,
    keywords: ['국회', '국회의원', '본회의 표결', '표결 기록', '법안', '정당', '22대 국회'],
    category: 'politics',
    openGraph: {
        type: 'website',
        siteName: SITE_NAME,
        locale: 'ko_KR',
        title: SITE_TITLE,
        description: SITE_DESCRIPTION,
    },
    twitter: { card: 'summary_large_image' },
    robots: {
        index: true,
        follow: true,
        googleBot: { index: true, follow: true, 'max-snippet': -1, 'max-image-preview': 'large' },
    },
    // 서치 콘솔·네이버 서치어드바이저 소유 확인 값은 빌드할 때 환경 변수로 넣는다
    verification: {
        google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || undefined,
        other: {
            ...(process.env.NEXT_PUBLIC_NAVER_SITE_VERIFICATION
                ? { 'naver-site-verification': process.env.NEXT_PUBLIC_NAVER_SITE_VERIFICATION }
                : {}),
            ...(process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION
                ? { 'msvalidate.01': process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION }
                : {}),
        },
    },
};

export default function RootLayout({
    children,
}: Readonly<{ children: React.ReactNode }>) {
    return (
        <html
            lang="ko"
            data-seed=""
            data-seed-color-mode="light-only"
            data-seed-user-color-scheme="light">
            <body>
                <Amplitude />
                <SiteHeader />
                <main>{children}</main>
                <SiteFooter />
                {/* 후원 단추: 경로를 알기 전(정적 셸)에도 보이고, 후원 페이지에서만 숨긴다 */}
                <Suspense fallback={<SupportFabButton />}>
                    <SupportFab />
                </Suspense>
            </body>
        </html>
    );
}
