import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { Agent, fetch } from 'undici';
import type { Env } from '../config/env.js';
import { NonRetryableJobError } from '../jobs/job-step.js';

/**
 * 열린국회정보 Open API (기존 ingest/lib/assembly-api.ts를 옮김)
 * - 브라우저 User-Agent가 없으면 HTTP 400을 돌려준다.
 * - pSize 최대 1,000, 서비스당 일일 200,000회.
 * - 서버 연결 수립이 20초 가까이 걸리는 때가 있어 연결 제한을 늘리고 keep-alive로 연결을 다시 쓴다.
 */
export const BASE_URL = 'https://open.assembly.go.kr/portal/openapi/';
export const UA = 'Mozilla/5.0 (compatible; viewpoint-ingest)';

export type Row = Record<string, string | number | null>;
/** 요청 인자 (인증키 제외). 녹화 파일 이름은 이 값으로 정한다 */
export type Params = Record<string, string>;

export class AssemblyApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(`${code}: ${message}`);
  }
}

/** 응답 본문을 가져오는 방법: 실제 API, 녹화하며 실제 API, 녹화 재생 */
export interface AssemblyTransport {
  get(service: string, params: Params, minIntervalMs: number): Promise<unknown>;
}

export const ASSEMBLY_TRANSPORT = Symbol('ASSEMBLY_TRANSPORT');

/** 녹화 파일 경로: <서비스>/<인자(키 정렬) 해시>.json. 기존 ingest 재생(tools/ingest-parity)도 같은 규칙을 쓴다 */
export function fixturePath(
  dir: string,
  service: string,
  params: Params,
): string {
  const sorted = Object.fromEntries(
    Object.entries(params).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );
  const hash = createHash('sha256')
    .update(JSON.stringify(sorted))
    .digest('hex')
    .slice(0, 24);
  return join(dir, service, `${hash}.json`);
}

export class LiveTransport implements AssemblyTransport {
  private readonly dispatcher = new Agent({
    connect: { timeout: 60_000 },
    keepAliveTimeout: 60_000,
    keepAliveMaxTimeout: 600_000,
  });
  private lastCall = 0;

  constructor(private readonly key: string | undefined) {}

  /** 여러 작업이 동시에 불러도 순서대로 간격이 벌어지도록 다음 호출 시각을 먼저 예약한다 */
  private async throttle(minIntervalMs: number) {
    const at = Math.max(Date.now(), this.lastCall + minIntervalMs);
    this.lastCall = at;
    const wait = at - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  }

  async get(service: string, params: Params, minIntervalMs: number) {
    if (!this.key) throw new NonRetryableJobError('ASSEMBLY_API_KEY가 없어요');
    await this.throttle(minIntervalMs);
    const qs = new URLSearchParams({ KEY: this.key, ...params });
    const res = await fetch(`${BASE_URL}${service}?${qs}`, {
      headers: { 'User-Agent': UA },
      dispatcher: this.dispatcher,
      signal: AbortSignal.timeout(120_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }
}

export class RecordingTransport implements AssemblyTransport {
  constructor(
    private readonly inner: AssemblyTransport,
    private readonly dir: string,
  ) {}

  async get(service: string, params: Params, minIntervalMs: number) {
    const body = await this.inner.get(service, params, minIntervalMs);
    const file = fixturePath(this.dir, service, params);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify({ service, params, body }));
    return body;
  }
}

export class ReplayTransport implements AssemblyTransport {
  constructor(private readonly dir: string) {}

  async get(service: string, params: Params) {
    const file = fixturePath(this.dir, service, params);
    try {
      return (JSON.parse(await readFile(file, 'utf8')) as { body: unknown })
        .body;
    } catch {
      throw new NonRetryableJobError(
        `녹화된 응답이 없어요: ${service} ${JSON.stringify(params)}`,
      );
    }
  }
}

export function transportFromConfig(
  config: ConfigService<Env, true>,
): AssemblyTransport {
  const live = new LiveTransport(
    config.get('ASSEMBLY_API_KEY', { infer: true }),
  );
  const fixtures = config.get('ASSEMBLY_API_FIXTURES', { infer: true });
  if (!fixtures) return live;
  const [mode, ...rest] = fixtures.split(':');
  const dir = resolve(rest.join(':'));
  return mode === 'record'
    ? new RecordingTransport(live, dir)
    : new ReplayTransport(dir);
}

type ServiceBody = [
  { head: [{ list_total_count: number }, { RESULT: { CODE: string } }] },
  { row?: Row[] | Row },
];

export type CallOptions = {
  pIndex?: number;
  pSize?: number;
  minIntervalMs?: number;
};

@Injectable()
export class AssemblyApi {
  private readonly logger = new Logger(AssemblyApi.name);

  constructor(
    @Inject(ASSEMBLY_TRANSPORT) private readonly transport: AssemblyTransport,
  ) {}

  async callPage(
    service: string,
    params: Record<string, string | number>,
    { pIndex = 1, pSize = 1000, minIntervalMs = 300 }: CallOptions = {},
  ): Promise<{ total: number; rows: Row[] }> {
    const query: Params = {
      Type: 'json',
      pIndex: String(pIndex),
      pSize: String(pSize),
      ...Object.fromEntries(
        Object.entries(params).map(([k, v]) => [k, String(v)]),
      ),
    };
    let lastErr: unknown;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const body = (await this.transport.get(
          service,
          query,
          minIntervalMs,
        )) as Record<string, unknown>;
        const svc = body[service] as ServiceBody | undefined;
        if (!svc) {
          const result = (body.RESULT ?? {}) as {
            CODE?: string;
            MESSAGE?: string;
          };
          if (result.CODE === 'INFO-200') return { total: 0, rows: [] };
          // 키·인자 오류는 다시 해도 같다
          throw new AssemblyApiError(
            result.CODE ?? 'UNKNOWN',
            result.MESSAGE ?? JSON.stringify(body),
          );
        }
        const total = svc[0].head[0].list_total_count;
        const row = svc[1]?.row ?? [];
        return { total, rows: Array.isArray(row) ? row : [row] };
      } catch (e) {
        if (e instanceof NonRetryableJobError) throw e;
        if (
          e instanceof AssemblyApiError &&
          e.code !== 'ERROR-500' &&
          e.code !== 'ERROR-600'
        )
          throw e;
        lastErr = e;
        this.logger.warn(
          `${service} 재시도 ${attempt + 1}: ${(e as Error).message}`,
        );
        await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
      }
    }
    throw lastErr;
  }

  async fetchAll(
    service: string,
    params: Record<string, string | number>,
  ): Promise<Row[]> {
    const first = await this.callPage(service, params);
    const rows = [...first.rows];
    for (let p = 2; rows.length < first.total; p++) {
      const page = await this.callPage(service, params, { pIndex: p });
      if (!page.rows.length) break;
      rows.push(...page.rows);
    }
    return rows;
  }
}

/** 대수 → 열린국회정보 대별코드 */
export const unitCd = (age: number) => `1000${age}`;
