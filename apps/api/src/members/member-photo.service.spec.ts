import sharp from 'sharp';
import {
  MemberPhotoService,
  PhotoSourceError,
} from './member-photo.service.js';

const URL_ =
  'https://www.assembly.go.kr/static/portal/img/openassm/TEST0001.jpg';

/** 원본과 같은 크기(771×1080) JPEG */
const original = await sharp({
  create: { width: 771, height: 1080, channels: 3, background: '#4060a0' },
})
  .jpeg()
  .toBuffer();

function upstream(...statuses: number[]) {
  const calls: RequestInit[] = [];
  const fn = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
    calls.push(init!);
    const status = statuses.shift() ?? 200;
    return status === 200
      ? new Response(new Uint8Array(original), { status })
      : new Response('', { status });
  });
  return { fn: fn as unknown as typeof fetch, mock: fn, calls };
}

describe('MemberPhotoService', () => {
  beforeEach(() => vi.useRealTimers());

  it('원본을 폭 480px WebP로 줄이고 브라우저 User-Agent를 붙인다', async () => {
    const up = upstream(200);
    const photo = await new MemberPhotoService(up.fn).get(URL_);
    const meta = await sharp(photo.body).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.width).toBe(480);
    expect(photo.body.length).toBeLessThan(original.length);
    expect(photo.etag).toMatch(/^".+"$/);
    expect(
      (up.calls[0].headers as Record<string, string>)['User-Agent'],
    ).toMatch(/^Mozilla/);
  });

  it('한 번 받은 사진은 캐시에서, 동시 요청은 원본을 한 번만 받는다', async () => {
    const up = upstream(200);
    const svc = new MemberPhotoService(up.fn);
    const [a, b] = await Promise.all([svc.get(URL_), svc.get(URL_)]);
    const c = await svc.get(URL_);
    expect(up.mock).toHaveBeenCalledTimes(1);
    expect(a.etag).toBe(b.etag);
    expect(c).toBe(a);
  });

  it('5xx는 다시 시도한다', async () => {
    const up = upstream(503, 502, 200);
    const photo = await new MemberPhotoService(up.fn).get(URL_);
    expect(up.mock).toHaveBeenCalledTimes(3);
    expect(photo.body.length).toBeGreaterThan(0);
  }, 10_000);

  it('4xx는 바로 실패하고, 실패는 캐시하지 않는다', async () => {
    const up = upstream(404, 200);
    const svc = new MemberPhotoService(up.fn);
    await expect(svc.get(URL_)).rejects.toBeInstanceOf(PhotoSourceError);
    expect(up.mock).toHaveBeenCalledTimes(1);
    await expect(svc.get(URL_)).resolves.toBeDefined();
  });

  it.each([
    [URL_, true],
    ['http://www.assembly.go.kr/x.jpg', false],
    ['https://evil.example.com/x.jpg', false],
    ['not a url', false],
  ])('원본 주소 허용: %s → %s', (url, ok) => {
    expect(MemberPhotoService.isAllowed(url)).toBe(ok);
  });
});
