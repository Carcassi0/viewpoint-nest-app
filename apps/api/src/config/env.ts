import { z } from 'zod';

/** 앱이 읽는 환경변수. 잘못되면 시작할 때 멈춘다. */
export const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  /** TypeORM SQL 로그 (개발용) */
  DB_LOGGING: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(`환경변수 확인 필요:\n${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}
