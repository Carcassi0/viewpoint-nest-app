/** 전역 검증 파이프·예외 필터·응답 캐시의 동작 */
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createApp } from './app.e2e-helper.js';

describe('HTTP 공통 동작 (e2e)', () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await createApp();
  });
  afterAll(async () => {
    await app?.close();
  });

  it('쿼리 문자열을 숫자·불리언으로 바꿔 받는다', async () => {
    const res = await request(app.getHttpServer())
      .get('/roll-calls?age=22&split=true&page=2')
      .expect(200);
    expect(res.body.rows).toHaveLength(30);
    expect(
      res.body.rows.every((r: { partySplit: boolean }) => r.partySplit),
    ).toBe(true);
  });

  it.each([
    ['/roll-calls?age=abc', 'age'],
    ['/roll-calls?page=0', 'page'],
    ['/roll-calls?result=보류', 'result'],
    ['/members?sort=random', 'sort'],
    ['/map?dim=3', 'dim'],
    ['/roll-calls?unknown=1', 'unknown'],
  ])('%s → 400 (%s)', async (url, field) => {
    const res = await request(app.getHttpServer())
      .get(encodeURI(url))
      .expect(400);
    expect(res.body).toMatchObject({ statusCode: 400, error: 'BadRequest' });
    expect(res.body.message).toContain(field);
  });

  it('기준일 오류 메시지는 기존 앱과 같다', async () => {
    const res = await request(app.getHttpServer())
      .get('/stories/boycotts/overview?asOf=2026-02-30')
      .expect(400);
    expect(res.body.message).toBe(
      '기준일 형식이 잘못되었습니다: 2026-02-30 (YYYY-MM-DD)',
    );
  });

  it('없는 자원은 404와 한국어 메시지', async () => {
    const res = await request(app.getHttpServer())
      .get('/roll-calls/999999')
      .expect(404);
    expect(res.body).toEqual({
      statusCode: 404,
      error: 'NotFound',
      message: '표결이 없어요',
      path: '/roll-calls/999999',
    });
  });

  it('의원 코드 형식이 틀리면 400', async () => {
    await request(app.getHttpServer()).get('/members/abc').expect(400);
  });
});
