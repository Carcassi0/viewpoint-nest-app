import { NonRetryableJobError } from '../jobs/job-step.js';
import { day, num, parseParams, pool, str, text } from './ingest.util.js';
import { displayPartyName, readPartyHistory } from './party.js';
import { parseVoteDate } from './steps/votes.step.js';

describe('값 다듬기', () => {
  it('API의 빈 값', () => {
    expect([
      text(' a '),
      text('None'),
      text('null'),
      text(''),
      text(null),
    ]).toEqual(['a', null, null, null, null]);
    expect([str(''), str(' a '), str(0)]).toEqual([null, ' a ', '0']);
    expect([num(''), num('12'), num(null)]).toEqual([null, 12, null]);
    expect([day('2024-06-05 00:00:00'), day('20240605'), day('None')]).toEqual([
      '2024-06-05',
      null,
      null,
    ]);
  });

  it('표결 시각은 한국 시각', () => {
    expect(parseVoteDate('20191227 174902')).toBe('2019-12-27T17:49:02+09:00');
    expect(parseVoteDate('201912271749')).toBe('2019-12-27T17:49:00+09:00');
    expect(parseVoteDate(null)).toBeNull();
  });

  it('정당 키의 창당 연도를 뺀 이름', () => {
    expect(displayPartyName('국민의당2016')).toBe('국민의당');
    expect(displayPartyName('더불어민주당')).toBe('더불어민주당');
  });

  it('당적 이력 파일을 읽는다', () => {
    const h = readPartyHistory(22);
    expect(h.age).toBe(22);
    expect(h.members.length).toBeGreaterThan(300);
  });
});

describe('단계 인자', () => {
  it('기본값은 비어 있고, 잘못된 값은 다시 하지 않는 오류', () => {
    expect(parseParams(undefined)).toEqual({});
    expect(parseParams({ ages: [22], limit: 5, force: true })).toEqual({
      ages: [22],
      limit: 5,
      force: true,
    });
    expect(() => parseParams({ ages: [19] })).toThrow(NonRetryableJobError);
    expect(() => parseParams({ limit: 0 })).toThrow(NonRetryableJobError);
  });
});

describe('pool', () => {
  it('일꾼 수만큼만 동시에', async () => {
    let running = 0;
    let max = 0;
    const done: number[] = [];
    await pool([1, 2, 3, 4, 5, 6, 7], 3, async (n) => {
      running++;
      max = Math.max(max, running);
      await new Promise((r) => setTimeout(r, 5));
      done.push(n);
      running--;
    });
    expect(max).toBe(3);
    expect(done.sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
});
