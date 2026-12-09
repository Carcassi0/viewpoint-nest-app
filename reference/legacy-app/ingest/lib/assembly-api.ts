/**
 * 열린국회정보 Open API 클라이언트
 * - 브라우저 User-Agent가 없으면 HTTP 400을 돌려준다(2026-12-02 확인).
 * - pSize 최대 1,000, 서비스당 일일 200,000회.
 */
import { Agent, fetch } from "undici";
import { requireEnv } from "./env";

const BASE = "https://open.assembly.go.kr/portal/openapi/";
export const UA = "Mozilla/5.0 (compatible; viewpoint-ingest)";
let minIntervalMs = 300;

/** 요청 사이 최소 간격(프로세스 전체). 여러 작업자가 연결을 나눠 쓸 때 조정한다. */
export function setMinInterval(ms: number) {
  minIntervalMs = ms;
}

// 서버 연결 수립이 20초 가까이 걸리는 때가 있어(2026-12-03) 기본 10초 연결 제한을 늘리고,
// keep-alive로 연결을 재사용해 첫 요청만 그 비용을 치르게 한다.
export const dispatcher = new Agent({ connect: { timeout: 60_000 }, keepAliveTimeout: 60_000, keepAliveMaxTimeout: 600_000 });

export type Row = Record<string, string | number | null>;

export class AssemblyApiError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(`${code}: ${message}`);
  }
}

let lastCall = 0;
async function throttle() {
  // 여러 작업자가 동시에 불러도 순서대로 간격이 벌어지도록 다음 호출 시각을 먼저 예약한다
  const at = Math.max(Date.now(), lastCall + minIntervalMs);
  lastCall = at;
  const wait = at - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
}

export async function callPage(
  service: string,
  params: Record<string, string | number>,
  pIndex = 1,
  pSize = 1000,
): Promise<{ total: number; rows: Row[]; raw: unknown }> {
  const key = requireEnv("ASSEMBLY_API_KEY");
  const qs = new URLSearchParams({
    KEY: key,
    Type: "json",
    pIndex: String(pIndex),
    pSize: String(pSize),
    ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])),
  });

  let lastErr: unknown;
  for (let attempt = 0; attempt < 4; attempt++) {
    await throttle();
    try {
      const res = await fetch(BASE + service + "?" + qs, { headers: { "User-Agent": UA }, dispatcher });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = (await res.json()) as Record<string, unknown>;
      const svc = body[service] as [{ head: [{ list_total_count: number }, { RESULT: { CODE: string } }] }, { row?: Row[] | Row }] | undefined;
      if (!svc) {
        const result = (body.RESULT ?? {}) as { CODE?: string; MESSAGE?: string };
        if (result.CODE === "INFO-200") return { total: 0, rows: [], raw: body };
        // 키·파라미터 오류는 재시도해도 같다
        throw new AssemblyApiError(result.CODE ?? "UNKNOWN", result.MESSAGE ?? JSON.stringify(body));
      }
      const total = svc[0].head[0].list_total_count;
      const row = svc[1]?.row ?? [];
      return { total, rows: Array.isArray(row) ? row : [row], raw: body };
    } catch (e) {
      if (e instanceof AssemblyApiError && e.code !== "ERROR-500" && e.code !== "ERROR-600") throw e;
      lastErr = e;
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
    }
  }
  throw lastErr;
}

export async function fetchAll(service: string, params: Record<string, string | number>): Promise<Row[]> {
  const first = await callPage(service, params, 1);
  const rows = [...first.rows];
  for (let p = 2; rows.length < first.total; p++) {
    const page = await callPage(service, params, p);
    if (!page.rows.length) break;
    rows.push(...page.rows);
  }
  return rows;
}

/** 대수 → 열린국회정보 대별코드 */
export const unitCd = (age: number) => `1000${age}`;
