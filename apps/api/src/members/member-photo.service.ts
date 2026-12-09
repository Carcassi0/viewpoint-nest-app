import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { LRUCache } from 'lru-cache';
import sharp from 'sharp';

export type Photo = { body: Buffer; etag: string };

/** 국회 이미지 서버는 브라우저 User-Agent가 없으면 400을 준다 */
const UA = 'Mozilla/5.0 (compatible; viewpoint-api)';
const WIDTH = 480;
/** 테스트에서 원본 서버 대신 쓸 fetch를 넣는 토큰 */
export const PHOTO_FETCH = Symbol('PHOTO_FETCH');

const ALLOWED_HOSTS = new Set(['www.assembly.go.kr', 'assembly.go.kr']);

/**
 * 의원 사진 중개: 열린국회정보 원본(771×1080 JPEG 약 250KB)을 받아 폭 480px WebP로 줄여 메모리에 둔다.
 * - 같은 사진을 동시에 여러 번 요청하면 원본은 한 번만 받는다.
 * - 원본 서버는 연결에 20초 가까이 걸릴 때가 있어 시간 제한을 넉넉히 두고, 5xx는 두 번 더 시도한다.
 */
@Injectable()
export class MemberPhotoService {
  private readonly logger = new Logger(MemberPhotoService.name);
  private readonly cache = new LRUCache<string, Photo>({
    maxSize: 64 * 1024 * 1024,
    sizeCalculation: (p) => p.body.length,
    ttl: 24 * 3600_000,
  });
  private readonly inflight = new Map<string, Promise<Photo>>();

  private readonly fetchFn: typeof fetch;

  constructor(@Optional() @Inject(PHOTO_FETCH) fetchFn?: typeof fetch) {
    this.fetchFn = fetchFn ?? fetch;
  }

  /** 원본 주소가 국회 서버인지 (DB 값이 바뀌어도 다른 곳으로 요청을 보내지 않게) */
  static isAllowed(url: string): boolean {
    try {
      const u = new URL(url);
      return u.protocol === 'https:' && ALLOWED_HOSTS.has(u.hostname);
    } catch {
      return false;
    }
  }

  async get(sourceUrl: string): Promise<Photo> {
    const hit = this.cache.get(sourceUrl);
    if (hit) return hit;
    let p = this.inflight.get(sourceUrl);
    if (!p) {
      p = this.load(sourceUrl).finally(() => this.inflight.delete(sourceUrl));
      this.inflight.set(sourceUrl, p);
    }
    return p;
  }

  private async load(url: string): Promise<Photo> {
    const original = await this.download(url);
    const body = await sharp(original)
      .resize({ width: WIDTH, withoutEnlargement: true })
      .webp({ quality: 78 })
      .toBuffer();
    const etag = `"${createHash('sha1').update(body).digest('base64url')}"`;
    const photo = { body, etag };
    this.cache.set(url, photo);
    return photo;
  }

  private async download(url: string): Promise<Buffer> {
    for (let attempt = 0; ; attempt++) {
      const res = await this.fetchFn(url, {
        headers: { 'User-Agent': UA },
        signal: AbortSignal.timeout(45_000),
      });
      if (res.ok) return Buffer.from(await res.arrayBuffer());
      if (res.status < 500 || attempt >= 2) {
        this.logger.warn(`사진 원본 HTTP ${res.status}: ${url}`);
        throw new PhotoSourceError(res.status);
      }
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
    }
  }
}

export class PhotoSourceError extends Error {
  constructor(readonly status: number) {
    super(`사진 원본을 받지 못했어요 (HTTP ${status})`);
  }
}
