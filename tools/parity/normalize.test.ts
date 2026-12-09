import { normalize } from './normalize';

describe('normalize', () => {
  it('JSON 왕복: Date는 ISO 문자열, undefined 필드는 빠진다', () => {
    const d = new Date('2026-12-06T00:00:00Z');
    expect(normalize({ at: d, gone: undefined, n: 1 })).toEqual({ at: '2026-12-06T00:00:00.000Z', n: 1 });
  });

  it('undefined 결과는 null', () => {
    expect(normalize(undefined)).toBeNull();
  });

  it('지정한 경로의 배열만 정렬한다', () => {
    const v = { sidos: ['서울', '강원', '부산'], keep: ['b', 'a'] };
    expect(normalize(v, ['sidos'])).toEqual({ sidos: ['강원', '부산', '서울'], keep: ['b', 'a'] });
  });

  it('`*`는 배열의 모든 원소에 적용된다', () => {
    const v = { items: [{ parties: [{ id: 2 }, { id: 1 }] }, { parties: [{ id: 3 }, { id: 1 }] }] };
    expect(normalize(v, ['items.*.parties'])).toEqual({
      items: [{ parties: [{ id: 1 }, { id: 2 }] }, { parties: [{ id: 1 }, { id: 3 }] }],
    });
  });

  it('없는 경로는 무시한다', () => {
    expect(normalize({ a: 1 }, ['x.*.y', 'b'])).toEqual({ a: 1 });
    expect(normalize(null, ['a'])).toBeNull();
  });
});
