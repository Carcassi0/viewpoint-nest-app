/**
 * 브리핑 조회가 기존 앱의 MDX 파일과 같은 meta·본문을 내는지 확인한다.
 * 기준: reference/legacy-app/content/briefings/{week}.mdx (기존 앱 사본)
 * DB에는 SeedBriefings 마이그레이션이 넣은 시드가 있어야 한다(npm run migration:run).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createApp } from './app.e2e-helper.js';

const LEGACY = resolve(
  import.meta.dirname,
  '../../../reference/legacy-app/content/briefings',
);
const META_RE = /^export const meta = (\{[\s\S]*?\n\});\n/;

function legacy(week: string) {
  const mdx = readFileSync(resolve(LEGACY, `${week}.mdx`), 'utf8');
  const m = META_RE.exec(mdx)!;
  // 저장소 안 기존 앱 사본의 객체 리터럴(신뢰하는 내용)을 값으로 읽는다
  // oxlint-disable-next-line no-implied-eval
  const meta = new Function(`return (${m[1]});`)() as Record<string, unknown>;
  return { meta, body: mdx.slice(m[0].length).replace(/^\n+/, '') };
}

const weeks = readdirSync(LEGACY)
  .filter((f) => f.endsWith('.mdx'))
  .map((f) => f.replace('.mdx', ''))
  .sort()
  .reverse();

describe('briefings (e2e)', () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await createApp();
  });
  afterAll(async () => {
    await app?.close();
  });

  it('목록은 공개된 브리핑만, 최신 주부터', async () => {
    const res = await request(app.getHttpServer())
      .get('/briefings')
      .expect(200);
    expect(res.body.map((b: { week: string }) => b.week)).toEqual(weeks);
  });

  it.each(weeks)('%s: meta와 본문이 기존 MDX와 같다', async (week) => {
    const res = await request(app.getHttpServer())
      .get(`/briefings/${week}`)
      .expect(200);
    const { meta, body } = legacy(week);
    const { draftedBy, ...publicMeta } = meta;
    expect(draftedBy).toBeTruthy(); // 내부 기록용이라 응답에서 뺀다
    expect(res.body.meta).toEqual(publicMeta);
    expect(res.body.body).toBe(body);
    expect(res.body).not.toHaveProperty('meta.draftedBy');
  });

  it('데이터만 모은 주(공개 전)는 404', async () => {
    const res = await request(app.getHttpServer())
      .get('/briefings/2026-W39')
      .expect(404);
    expect(res.body.message).toBe('브리핑이 없어요');
  });

  it('주 형식이 틀리면 400', async () => {
    const res = await request(app.getHttpServer())
      .get('/briefings/2026-47')
      .expect(400);
    expect(res.body.message).toContain('주 형식');
  });

  it('주 목록은 기존 weeks.json과 같다', async () => {
    const expected = JSON.parse(
      readFileSync(resolve(LEGACY, 'weeks.json'), 'utf8'),
    ) as unknown;
    const res = await request(app.getHttpServer())
      .get('/briefings/weeks')
      .expect(200);
    expect(res.body).toEqual(expected);
  });
});
