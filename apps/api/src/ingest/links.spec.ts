import { mergeLinks, parseLink } from './links.js';

describe('parseLink', () => {
  it('서비스를 알아보고 주소를 다듬는다', () => {
    expect(parseLink(' https://twitter.com/abc')).toEqual({
      kind: 'x',
      url: 'https://x.com/abc',
    });
    expect(parseLink('facebook.com/123')).toEqual({
      kind: 'facebook',
      url: 'https://www.facebook.com/123',
    });
    expect(parseLink('blog.naver.com/abc')).toEqual({
      kind: 'blog',
      url: 'https://blog.naver.com/abc',
    });
    expect(parseLink('https://linktr.ee/abc')?.kind).toBe('homepage');
  });

  it('쓸 수 없는 값은 버린다', () => {
    for (const v of [
      null,
      '',
      '없음',
      'javascript:alert(1)',
      'https://www.assembly.go.kr',
      'https://x.com/',
      'http://abc.blog.me',
    ]) {
      expect(parseLink(v)).toBeNull();
    }
  });
});

describe('mergeLinks', () => {
  it('종류마다 먼저 온 하나만, 정해진 순서로 남긴다', () => {
    expect(
      mergeLinks([
        'https://x.com/a',
        'https://blog.naver.com/a',
        'https://blog.naver.com/b',
        'https://a.kr',
      ]),
    ).toEqual([
      { kind: 'blog', url: 'https://blog.naver.com/a' },
      { kind: 'x', url: 'https://x.com/a' },
      { kind: 'homepage', url: 'https://a.kr/' },
    ]);
  });
});
