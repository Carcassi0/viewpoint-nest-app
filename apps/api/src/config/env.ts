import { z } from 'zod';

/** '30s', '2m', '1h', '500ms' → 밀리초 */
export function parseDuration(text: string): number {
  const m = /^(\d+)(ms|s|m|h)$/.exec(text.trim());
  if (!m) throw new Error(`기간 형식이 잘못되었어요: ${text} (예: 30s, 2m)`);
  const unit = { ms: 1, s: 1_000, m: 60_000, h: 3_600_000 }[m[2] as 'ms'];
  return Number(m[1]) * unit;
}

const durations = z
  .string()
  .transform((s, ctx) => {
    try {
      return s.split(',').map(parseDuration);
    } catch (e) {
      ctx.addIssue({ code: 'custom', message: (e as Error).message });
      return z.NEVER;
    }
  })
  .refine(
    (a) => a.length > 0 && a.every((n) => n > 0),
    '한 개 이상, 0보다 커야 해요',
  );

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
  RABBITMQ_URL: z.url({ protocol: /^amqps?$/ }),
  /** 관리자 access token 서명 키 (HS256, 32바이트 이상). 생성: openssl rand -base64 32 */
  JWT_SECRET: z
    .string()
    .refine((s) => Buffer.byteLength(s) >= 32, '32바이트 이상이어야 해요'),
  /** 작업 재시도 지연. 개수가 재시도 횟수다(시도는 개수 + 1번). 큐 TTL이라 바꾸면 재시도 큐를 지우고 다시 만들어야 한다 */
  JOB_RETRY_DELAYS: durations.prefault('30s,2m,10m'),
  /** 열린국회정보 인증키. 수집(worker)에서만 필요하다(재생 모드에서는 필요 없음) */
  ASSEMBLY_API_KEY: z.string().optional(),
  /**
   * 열린국회정보 응답 녹화·재생 (수집 비교·테스트용). `record:<폴더>` 또는 `replay:<폴더>`. 비우면 실제 API만
   */
  ASSEMBLY_API_FIXTURES: z
    .string()
    .regex(/^(record|replay):.+/, 'record:<폴더> 또는 replay:<폴더>')
    .optional(),
  /** 수집 뒤 사진을 미리 받아 둘 api 주소 (worker → api). 비우면 미리 받지 않는다 */
  API_INTERNAL_URL: z.url({ protocol: /^https?$/ }).optional(),
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(`환경변수 확인 필요:\n${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}
