import type { LinkKind, MemberLink } from '../database/entities/index.js';

/** 의원이 공개한 외부 소통 경로. 열린국회정보 값은 형식이 제각각이라 수집할 때 다듬는다 (기존 src/lib/member/links.ts) */

/** 화면에 놓는 순서 */
const ORDER: LinkKind[] = [
  'blog',
  'x',
  'facebook',
  'instagram',
  'youtube',
  'homepage',
];

const HOSTS: [RegExp, LinkKind][] = [
  [/(^|\.)(x|twitter)\.com$/, 'x'],
  [/(^|\.)(facebook\.com|fb\.com)$/, 'facebook'],
  [/(^|\.)instagram\.com$/, 'instagram'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube'],
  [
    /^(m\.)?blog\.naver\.com$|(^|\.)tistory\.com$|(^|\.)brunch\.co\.kr$/,
    'blog',
  ],
];

export function parseLink(raw: string | null | undefined): MemberLink | null {
  const value = (raw ?? '').trim();
  if (!value || /\s/.test(value)) return null;
  let u: URL;
  try {
    u = new URL(/^[a-z][a-z\d+.-]*:/i.test(value) ? value : `https://${value}`);
  } catch {
    return null;
  }
  if (
    (u.protocol !== 'http:' && u.protocol !== 'https:') ||
    !u.hostname.includes('.')
  )
    return null;
  // 개인 페이지가 아닌 국회 대표 주소, 종료된 서비스(blog.me)
  if (/(^|\.)(assembly\.go\.kr|blog\.me)$/.test(u.hostname)) return null;

  const kind = HOSTS.find(([re]) => re.test(u.hostname))?.[1] ?? 'homepage';
  if (kind === 'homepage') return { kind, url: u.href };
  // 계정 없이 서비스 첫 화면만 적힌 값
  if (u.pathname === '/' && !u.search && !u.hostname.endsWith('tistory.com'))
    return null;
  u.protocol = 'https:';
  if (kind === 'x') u.hostname = 'x.com';
  if (kind === 'facebook') u.hostname = 'www.facebook.com';
  return { kind, url: u.href };
}

/** 앞에 온 값이 우선이고 종류마다 하나만 남긴다 */
export function mergeLinks(raws: (string | null | undefined)[]): MemberLink[] {
  const byKind = new Map<LinkKind, MemberLink>();
  for (const raw of raws) {
    const link = parseLink(raw);
    if (link && !byKind.has(link.kind)) byKind.set(link.kind, link);
  }
  return ORDER.flatMap((k) => byKind.get(k) ?? []);
}
