import { z } from 'zod';
import { NonRetryableJobError } from '../jobs/job-step.js';

/** 대수별 임기 (기존 ingest/steps/base.ts TERMS) */
export const TERMS: Record<number, { start: string; end: string }> = {
  20: { start: '2016-05-30', end: '2020-05-30' },
  21: { start: '2020-05-30', end: '2024-05-30' },
  22: { start: '2024-05-30', end: '2028-05-30' },
};
export const ALL_AGES = Object.keys(TERMS).map(Number);
export const CURRENT_AGE = Math.max(...ALL_AGES);

/**
 * 수집 단계 인자 (파이프라인 params 그대로).
 * ages를 주지 않으면 base는 모든 대수, 나머지는 지금 대수만(매일 갱신은 지금 대수만 바뀐다).
 * limit·force는 기존 CLI의 --limit·--force.
 */
export const ingestParams = z.object({
  ages: z
    .array(z.number().int())
    .refine((a) => a.every((x) => x in TERMS), '알 수 없는 대수')
    .optional(),
  limit: z.number().int().positive().optional(),
  force: z.boolean().optional(),
});
export type IngestParams = z.infer<typeof ingestParams>;

export function parseParams(payload: unknown): IngestParams {
  const r = ingestParams.safeParse(payload ?? {});
  if (!r.success)
    throw new NonRetryableJobError(
      `단계 인자가 잘못되었어요: ${z.prettifyError(r.error)}`,
    );
  return r.data;
}

/** API 행의 값 */
export type Scalar = string | number | null | undefined;

/** 빈 값은 null (API가 빈 값을 'None'·'null'·공백으로 주는 경우 포함) */
export const text = (v: Scalar): string | null => {
  if (v === null || v === undefined) return null;
  const t = String(v).trim();
  return t === '' || t === 'None' || t === 'null' ? null : t;
};
/** 빈 값만 null (다듬지 않음) */
export const str = (v: Scalar): string | null =>
  v === null || v === undefined || v === '' ? null : String(v);
export const num = (v: Scalar): number | null =>
  v === null || v === undefined || v === '' ? null : Number(v);
/** 'YYYY-MM-DD…' → 'YYYY-MM-DD', 아니면 null */
export const day = (v: Scalar): string | null => {
  const t = text(v);
  return t && /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : null;
};

export function chunks<T>(items: T[], size = 1000): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size)
    out.push(items.slice(i, i + size));
  return out;
}

/** 작업 목록을 일꾼 n개가 나눠 처리한다(기존 ingest의 work() 패턴) */
export async function pool<T>(
  items: T[],
  workers: number,
  fn: (item: T) => Promise<void>,
) {
  let next = 0;
  await Promise.all(
    Array.from({ length: workers }, async () => {
      while (next < items.length) await fn(items[next++]);
    }),
  );
}
