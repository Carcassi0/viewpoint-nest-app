import { createRequire } from 'node:module';
import { NonRetryableJobError } from '../jobs/job-step.js';
import {
  AssemblyApi,
  AssemblyApiError,
  type AssemblyTransport,
  ReplayTransport,
  fixturePath,
} from './assembly-api.js';

const require = createRequire(import.meta.url);
const tools = require('../../../../tools/ingest-parity/fixture-path.cjs') as {
  fixturePath: typeof fixturePath;
};

const ok = (service: string, rows: object[], total = rows.length) => ({
  [service]: [
    { head: [{ list_total_count: total }, { RESULT: { CODE: 'INFO-000' } }] },
    { row: rows },
  ],
});

function fake(bodies: unknown[]) {
  const calls: Record<string, string>[] = [];
  const get = vi.fn((_service: string, params: Record<string, string>) => {
    calls.push(params);
    const next = bodies.shift();
    return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
  });
  const transport: AssemblyTransport = { get };
  return { api: new AssemblyApi(transport), calls, get };
}

describe('AssemblyApi', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 1000 });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('페이지를 끝까지 받는다', async () => {
    const { api, calls } = fake([
      ok('S', [{ a: 1 }, { a: 2 }], 3),
      ok('S', [{ a: 3 }], 3),
    ]);
    expect(await api.fetchAll('S', { AGE: 22 })).toEqual([
      { a: 1 },
      { a: 2 },
      { a: 3 },
    ]);
    expect(calls).toEqual([
      { Type: 'json', pIndex: '1', pSize: '1000', AGE: '22' },
      { Type: 'json', pIndex: '2', pSize: '1000', AGE: '22' },
    ]);
  });

  it('행이 하나면 배열로, 데이터 없음(INFO-200)은 빈 배열로', async () => {
    const { api } = fake([
      { S: [{ head: [{ list_total_count: 1 }, {}] }, { row: { a: 1 } }] },
      { RESULT: { CODE: 'INFO-200', MESSAGE: '해당하는 데이터가 없습니다.' } },
    ]);
    expect((await api.callPage('S', {})).rows).toEqual([{ a: 1 }]);
    expect((await api.callPage('S', {})).rows).toEqual([]);
  });

  it('서버 오류(ERROR-500)와 연결 오류는 다시 하고, 인자 오류는 바로 실패한다', async () => {
    const { api, get } = fake([
      { RESULT: { CODE: 'ERROR-500', MESSAGE: '서버 오류' } },
      new Error('HTTP 502'),
      ok('S', [{ a: 1 }]),
    ]);
    expect((await api.callPage('S', {})).rows).toEqual([{ a: 1 }]);
    expect(get).toHaveBeenCalledTimes(3);

    const bad = fake([
      { RESULT: { CODE: 'ERROR-300', MESSAGE: '필수 값 누락' } },
    ]);
    await expect(bad.api.callPage('S', {})).rejects.toBeInstanceOf(
      AssemblyApiError,
    );
    expect(bad.get).toHaveBeenCalledTimes(1);
  });

  it('녹화가 없으면 다시 하지 않는 오류', async () => {
    const api = new AssemblyApi(new ReplayTransport('/nonexistent'));
    await expect(api.callPage('S', {})).rejects.toBeInstanceOf(
      NonRetryableJobError,
    );
  });
});

describe('fixturePath', () => {
  it('인자 순서와 상관없고, 기존 ingest 재생(tools/ingest-parity)과 같은 경로', () => {
    const a = fixturePath('/d', 'S', { pIndex: '1', AGE: '22', Type: 'json' });
    expect(a).toBe(
      fixturePath('/d', 'S', { Type: 'json', AGE: '22', pIndex: '1' }),
    );
    expect(a).toBe(
      tools.fixturePath('/d', 'S', { AGE: '22', Type: 'json', pIndex: '1' }),
    );
    expect(a).toMatch(/^\/d\/S\/[0-9a-f]{24}\.json$/);
  });
});
