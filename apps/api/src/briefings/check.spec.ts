import { describe, expect, it } from 'vitest';
import { checkBriefing, collectNumbers, prose } from './check.js';

const data = {
  week: '2026-W47',
  from: '2026-11-16',
  to: '2026-11-22',
  summary: {
    rollCalls: 5,
    passed: 5,
    contested: 1,
    passedPct: 100,
    deviations: 1918,
  },
  votes: [
    { id: 7779, billName: '2026년도 예산안', date: '2026-11-19', yea: 161 },
  ],
};

const ok = `export const meta = {
  title: "11월 셋째 주",
  date: "2026-11-23",
};

이번 주(2026년 11월 16일~22일) 본회의 표결은 5건이고 모두 가결됐어요(100%).
[2026년도 예산안](/votes/7779)에는 161명이 찬성했어요. 다르게 투표한 표는 1,918개예요.

<VoteBar rollCall={7779} minMembers={3} />
<MemberCard mona="JQA21112" age={22} />
`;

describe('브리핑 숫자 검증', () => {
  it('data.json에 있는 숫자만 쓰면 통과', () => {
    const r = checkBriefing(ok, data);
    expect(r.unknown).toEqual([]);
    expect(r.voteIds).toEqual([7779]);
    expect(r.monaCds).toEqual(['JQA21112']);
  });

  it('일부러 틀린 숫자를 잡는다', () => {
    const wrong = ok
      .replace('161명이 찬성', '162명이 찬성')
      .replace('5건이고', '6건이고');
    const r = checkBriefing(wrong, data);
    expect(r.unknown.map((u) => u.value)).toEqual(['6', '162']);
    expect(r.unknown[1].context).toContain('162명이 찬성');
  });

  it('초안이 직접 계산한 비율도 잡는다', () => {
    const r = checkBriefing(ok.replace('(100%)', '(20.0%)'), data);
    expect(r.unknown.map((u) => u.value)).toEqual(['20.0']);
  });

  it('쉼표·소수 표기는 같은 숫자로 본다', () => {
    expect(collectNumbers({ a: 1918, b: 12.5 }).has('1918')).toBe(true);
    expect(
      checkBriefing('1,918개와 12.50%', { a: 1918, b: 12.5 }).unknown,
    ).toEqual([]);
  });

  it('태그 속성, meta, 링크 주소의 숫자는 문장이 아니라 무시한다', () => {
    const t = prose(ok);
    expect(t).not.toContain('minMembers');
    expect(t).not.toContain('/votes/7779');
    expect(t).not.toContain('2026-11-23');
  });
});
