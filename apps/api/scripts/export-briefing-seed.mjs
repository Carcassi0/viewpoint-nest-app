/**
 * 기존 앱 브리핑(content/briefings: {week}.mdx + {week}.data.json)을 DB 시드 파일로 옮긴다.
 *   node scripts/export-briefing-seed.mjs
 * 읽기: 저장소의 reference/legacy-app/content/briefings (기존 앱 사본, 읽기만)
 * 쓰기: seed/briefings/{week}.json = { week, from, to, data, meta, body }
 *   meta·body는 MDX가 있는 주만. body는 MDX에서 `export const meta = {...};`를 뺀 본문이다.
 * 결과는 커밋하고, SeedBriefings 마이그레이션이 이 파일들을 넣는다.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const SRC = resolve(import.meta.dirname, '../../../reference/legacy-app/content/briefings');
const OUT = resolve(import.meta.dirname, '../seed/briefings');
const META_RE = /^export const meta = (\{[\s\S]*?\n\});\n/;

for (const file of readdirSync(SRC).filter((f) => f.endsWith('.data.json')).sort()) {
  const week = file.replace('.data.json', '');
  const data = JSON.parse(readFileSync(resolve(SRC, file), 'utf8'));
  let meta = null;
  let body = null;
  try {
    const mdx = readFileSync(resolve(SRC, `${week}.mdx`), 'utf8');
    const m = META_RE.exec(mdx);
    if (!m) throw new Error(`${week}.mdx: meta를 찾지 못했어요`);
    // 이 저장소에 있는 기존 앱 사본의 객체 리터럴(신뢰하는 내용)을 값으로 읽는다
    meta = new Function(`return (${m[1]});`)();
    body = mdx.slice(m[0].length).replace(/^\n+/, '');
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  const out = { week, from: data.from, to: data.to, data, meta, body };
  writeFileSync(resolve(OUT, `${week}.json`), JSON.stringify(out, null, 2) + '\n');
  console.log(`${week}: data${meta ? ' + mdx' : ''}`);
}
