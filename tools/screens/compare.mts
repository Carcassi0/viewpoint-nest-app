/**
 * 화면 비교: 기존 앱(legacy-ref, 3200)과 새 web(3100)의 같은 주소를 받아 상태 코드와 화면 글자를 비교한다.
 *
 *   node tools/screens/compare.mts                 # 상세 페이지는 종류마다 25개씩
 *   PER_GROUP=0 node tools/screens/compare.mts     # sitemap의 모든 주소
 *   ONLY=/votes,/members node tools/screens/compare.mts
 *
 * 주소: 기존 앱 sitemap.xml + 필터·쿼리가 붙은 주소와 없는 주소(EXTRA).
 * 비교: 상태 코드, <title>, meta description, 화면 글자(script·style·주석·태그를 지우고 공백을 하나로).
 * HTML 구조·클래스·빌드 해시는 비교하지 않는다. 예외는 ALLOWED에 이유와 함께 적는다.
 *
 * 글자가 다르지만 낱말 묶음(중복 포함)이 같으면 "순서만 다름"으로 따로 센다. 실패로 보지 않는 까닭:
 * - 스트리밍: Suspense 조각은 끝난 순서대로 HTML 뒤에 붙는다. 그래서 같은 화면도 요청마다 글자 순서가 달라진다.
 * - 같은 순위: 의석수가 같은 정당처럼 기존 쿼리가 순서를 정하지 않은 행(tools/parity/README.md "같은 순위").
 * 데이터 순서 자체는 조회 비교(npm run parity:check)가 같은 순위 규칙으로 검사한다.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const LEGACY = process.env.LEGACY_URL ?? 'http://localhost:3200';
const NEXT = process.env.WEB_URL ?? 'http://localhost:3100';
const PER_GROUP = Number(process.env.PER_GROUP ?? 25);
const ONLY = process.env.ONLY?.split(',').filter(Boolean);
const CONCURRENCY = Number(process.env.CONCURRENCY ?? 4);
const OUT = resolve(import.meta.dirname, '../../.screens');

/** 필터·쿼리 문자열이 붙은 화면과 없는 주소. sitemap에는 쿼리 없는 주소만 있다. */
const EXTRA = [
  '/votes?q=예산',
  '/votes?result=부결',
  '/votes?split=1',
  '/votes?boycott=1',
  '/votes?age=21&page=3',
  '/members?q=김',
  '/members?sort=deviation',
  '/members?age=20&page=2',
  '/parties?age=21',
  '/map?dim=2',
  '/map?boycott=nay',
  '/map?age=21',
  '/district?sido=서울특별시&sigungu=종로구',
  '/district?sido=경기도&sigungu=수원시',
  '/votes/99999999',
  '/members/ZZZZZZZZ',
  '/bills/NOPE',
  '/committees/9999999',
  '/briefings/2026-W39',
  '/briefings/2026-W01',
  '/api/district/search?q=종로',
];

/**
 * 같지 않아도 되는 차이. 기존 앱과 새 web이 일부러 다르게 만든 곳만 적는다.
 * key: 주소 정규식, value: 이유
 */
const ALLOWED: [RegExp, string][] = [];

type Page = { status: number; title: string; description: string; text: string; type: string };

function decode(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
}

function textOf(html: string): string {
  return decode(
    html
      .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim();
}

async function load(base: string, path: string): Promise<Page> {
  const res = await fetch(base + encodeURI(path), { redirect: 'manual', signal: AbortSignal.timeout(120_000) });
  const type = res.headers.get('content-type') ?? '';
  const body = await res.text();
  if (!type.includes('text/html')) return { status: res.status, title: '', description: '', text: body, type };
  const title = decode(/<title>([\s\S]*?)<\/title>/.exec(body)?.[1] ?? '');
  const description = decode(/<meta name="description" content="([^"]*)"/.exec(body)?.[1] ?? '');
  return { status: res.status, title, description, text: textOf(body), type };
}

function firstDiff(a: string, b: string): string {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const from = Math.max(0, i - 60);
  return `@${i}\n  legacy: …${a.slice(from, i + 80)}…\n  web:    …${b.slice(from, i + 80)}…`;
}

async function urls(): Promise<string[]> {
  const xml = await (await fetch(`${LEGACY}/sitemap.xml`)).text();
  const all = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(decode(m[1])).pathname);
  const groups = new Map<string, string[]>();
  for (const p of all) {
    const seg = p.split('/').filter(Boolean);
    const key = seg.length >= 2 ? `/${seg[0]}/*` : p;
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  const picked: string[] = [];
  for (const [key, list] of groups) {
    if (!key.endsWith('/*') || !PER_GROUP || list.length <= PER_GROUP) picked.push(...list);
    else {
      // 고르게 흩어 뽑는다(앞뒤·중간이 모두 들어가도록, 매번 같은 주소)
      const step = (list.length - 1) / (PER_GROUP - 1);
      picked.push(...Array.from({ length: PER_GROUP }, (_, i) => list[Math.round(i * step)]));
    }
  }
  return [...new Set([...picked, ...EXTRA])].filter((p) => !ONLY || ONLY.some((o) => p.startsWith(o)));
}

type Result = { path: string; ok: boolean; reordered?: boolean; allowed?: string; diff?: string };

function sameWords(a: string, b: string): boolean {
  const words = (t: string) => t.split(' ').sort().join(' ');
  return words(a) === words(b);
}

async function compare(path: string): Promise<Result> {
  const [a, b] = await Promise.all([load(LEGACY, path), load(NEXT, path)]);
  const diffs: string[] = [];
  if (a.status !== b.status) diffs.push(`상태 ${a.status} ≠ ${b.status}`);
  if (a.title !== b.title) diffs.push(`title\n  legacy: ${a.title}\n  web:    ${b.title}`);
  if (a.description !== b.description) diffs.push(`description\n  legacy: ${a.description}\n  web:    ${b.description}`);
  const reordered = a.text !== b.text && sameWords(a.text, b.text);
  if (a.text !== b.text && !reordered) diffs.push(`본문 ${firstDiff(a.text, b.text)}`);
  if (!diffs.length) return { path, ok: true, reordered };
  const allowed = ALLOWED.find(([re]) => re.test(path))?.[1];
  return { path, ok: false, allowed, diff: diffs.join('\n') };
}

const list = await urls();
const results: Result[] = [];
let next = 0;
const started = Date.now();
await Promise.all(
  Array.from({ length: CONCURRENCY }, async () => {
    while (next < list.length) {
      const path = list[next++];
      try {
        results.push(await compare(path));
      } catch (e) {
        results.push({ path, ok: false, diff: `요청 실패: ${(e as Error).message}` });
      }
    }
  }),
);

results.sort((x, y) => x.path.localeCompare(y.path));
const failed = results.filter((r) => !r.ok && !r.allowed);
const allowed = results.filter((r) => r.allowed);
mkdirSync(OUT, { recursive: true });
writeFileSync(resolve(OUT, 'report.json'), JSON.stringify({ legacy: LEGACY, web: NEXT, results }, null, 2));
for (const r of failed) console.log(`✗ ${r.path}\n${r.diff}\n`);
for (const r of allowed) console.log(`~ ${r.path} (예외: ${r.allowed})`);
const reordered = results.filter((r) => r.reordered);
if (reordered.length) console.log(`순서만 다름: ${reordered.map((r) => r.path).join(', ')}`);
console.log(
  `\n주소 ${results.length}개: 같음 ${results.length - failed.length - allowed.length - reordered.length}, ` +
    `순서만 다름 ${reordered.length}, 예외 ${allowed.length}, 다름 ${failed.length}` +
    ` (${((Date.now() - started) / 1000).toFixed(0)}초, 자세히: .screens/report.json)`,
);
process.exit(failed.length ? 1 : 0);
