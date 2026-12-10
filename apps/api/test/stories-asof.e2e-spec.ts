/**
 * 기획 글 내장 데이터의 기준일(asOf) 규칙 (기존 앱 src/lib/story/data.test.ts의 DB 부분을 API 호출로 옮김).
 * - 기준일 이후 표결은 어떤 집계에도 들어가지 않는다.
 * - 기준일 이후 표결 한 건을 인용하면 "after"가 된다.
 * - 기준일 집계가 기존 지표(mv_member_stats)와 같은 정의다: 마지막 날을 기준일로 하면 숫자가 같다.
 */
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { createApp } from './app.e2e-helper.js';

const DATE = `coalesce((rc.voted_at at time zone 'Asia/Seoul')::date, rc.proc_date)`;

let app: INestApplication;
let ds: DataSource;

beforeAll(async () => {
  app = await createApp();
  ds = app.get(DataSource);
});

afterAll(async () => {
  await app?.close();
});

/* eslint-disable @typescript-eslint/no-explicit-any */
async function get(path: string): Promise<any> {
  const res = await request(app.getHttpServer()).get(path);
  expect(res.status, path).toBe(200);
  return res.body;
}

async function one<T>(query: string, params: unknown[] = []): Promise<T> {
  const [row] = (await ds.query(query, params)) as T[];
  return row;
}

function dayBefore(date: string) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

describe('기준일 규칙', () => {
  it("기준일 이후 표결은 'after', 기준일 당일 표결은 'ok'", async () => {
    const last = await one<{ id: number; date: string }>(
      `select rc.id, to_char(${DATE}, 'YYYY-MM-DD') date from roll_calls rc where rc.age = 22
       order by ${DATE} desc, rc.id desc limit 1`,
    );
    const before = dayBefore(last.date);
    expect(await get(`/stories/roll-calls/${last.id}?asOf=${before}`)).toEqual({
      status: 'after',
      id: last.id,
      date: last.date,
      asOf: before,
    });
    expect(
      (await get(`/stories/roll-calls/${last.id}?asOf=${last.date}`)).status,
    ).toBe('ok');
    expect(await get(`/stories/roll-calls/-1?asOf=${last.date}`)).toEqual({
      status: 'missing',
      id: -1,
    });
  });

  it('대수 시작 전날을 기준일로 하면 그 대수 집계는 비어 있다', async () => {
    const first = await one<{ date: string }>(
      `select to_char(min(${DATE}), 'YYYY-MM-DD') date from roll_calls rc where rc.age = 22`,
    );
    const asOf = dayBefore(first.date);
    const q = `age=22&asOf=${asOf}`;
    expect(
      (await get(`/stories/deviations/overview?asOf=${asOf}`)).some(
        (r: any) => r.age === 22,
      ),
    ).toBe(false);
    expect(
      (await get(`/stories/boycotts/overview?asOf=${asOf}`)).some(
        (r: any) => r.age === 22,
      ),
    ).toBe(false);
    expect(await get(`/stories/deviations/parties?${q}&minBase=1`)).toEqual([]);
    expect(await get(`/stories/deviations/members?${q}&minBase=1`)).toEqual([]);
    expect(await get(`/stories/deviations/roll-calls?${q}`)).toEqual([]);
    expect(await get(`/stories/boycotts/parties?${q}`)).toEqual([]);
    expect(await get(`/stories/boycotts/days?${q}`)).toEqual([]);
  });

  it('중간 기준일의 집계는 그날까지 표결만으로 직접 센 값과 같다', async () => {
    const asOf = '2025-06-30';
    const direct = await one<{ n: number; boy: number }>(
      `select count(*)::int n,
         count(*) filter (where exists (select 1 from mv_party_boycott b where b.roll_call_id = rc.id and b.is_boycott))::int boy
       from roll_calls rc where rc.age = 22 and ${DATE} <= $1`,
      [asOf],
    );
    const dev = (await get(`/stories/deviations/overview?asOf=${asOf}`)).find(
      (r: any) => r.age === 22,
    );
    const boy = (await get(`/stories/boycotts/overview?asOf=${asOf}`)).find(
      (r: any) => r.age === 22,
    );
    expect(dev.rollCalls).toBe(direct.n);
    expect(boy.rollCalls).toBe(direct.n);
    expect(boy.boycottRollCalls).toBe(direct.boy);

    const days = await get(
      `/stories/boycotts/days?age=22&asOf=${asOf}&limit=1000`,
    );
    expect(days.every((d: any) => d.date <= asOf)).toBe(true);
    expect(
      days.reduce((s: number, d: any) => s + d.boycottRollCalls, 0),
    ).toBe(direct.boy);

    const votes = await get(
      `/stories/deviations/roll-calls?age=22&asOf=${asOf}&limit=50`,
    );
    expect(votes.every((v: any) => v.date <= asOf)).toBe(true);

    const years = await get(`/stories/boycotts/years?asOf=${asOf}`);
    expect(Math.max(...years.map((y: any) => y.year))).toBe(2025);
  });

  it('마지막 표결일을 기준일로 하면 기존 지표(mv_member_stats)와 같다', async () => {
    const last = await one<{ date: string }>(
      `select to_char(max(${DATE}), 'YYYY-MM-DD') date from roll_calls rc`,
    );
    const mv = await one<{ dev: number; base: number }>(
      `select sum(deviations)::int dev, sum(deviation_base)::int base from mv_member_stats where age = 22`,
    );
    const dev = (
      await get(`/stories/deviations/overview?asOf=${last.date}`)
    ).find((r: any) => r.age === 22);
    expect(dev.deviations).toBe(mv.dev);
    expect(dev.base).toBe(mv.base);

    const [top] = await get(
      `/stories/deviations/members?age=22&asOf=${last.date}&minBase=100&limit=1`,
    );
    const s = await one<{ deviations: number; deviation_base: number }>(
      `select deviations, deviation_base from mv_member_stats where mona_cd = $1 and age = 22`,
      [top.monaCd],
    );
    expect(top.deviations).toBe(s.deviations);
    expect(top.base).toBe(s.deviation_base);

    const m = await get(
      `/stories/members/${top.monaCd}?age=22&asOf=${last.date}`,
    );
    expect(m.deviations).toBe(s.deviations);
    expect(m.deviationBase).toBe(s.deviation_base);
  });

  it('의원 요약도 기준일 뒤 표결을 세지 않는다', async () => {
    const [top] = await get(
      '/stories/deviations/members?age=22&asOf=2099-12-31&minBase=100&limit=1',
    );
    const res = await request(app.getHttpServer()).get(
      `/stories/members/${top.monaCd}?age=22&asOf=2024-12-31`,
    );
    const direct = await one<{ n: number }>(
      `select count(*)::int n from votes v join roll_calls rc on rc.id = v.roll_call_id
       where v.mona_cd = $1 and rc.age = 22 and ${DATE} <= '2024-12-31'`,
      [top.monaCd],
    );
    expect(res.status === 200 ? res.body.rollCalls : 0).toBe(direct.n);
  });
});
