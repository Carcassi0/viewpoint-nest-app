import { parseDuration, validateEnv } from './env.js';

describe('validateEnv', () => {
  const base = {
    DATABASE_URL: 'postgres://u:p@localhost:5434/viewpoint',
    RABBITMQ_URL: 'amqp://u:p@localhost:5673',
    JWT_SECRET: 'x'.repeat(32),
  };

  it('기본값을 채운다', () => {
    expect(validateEnv(base)).toEqual({
      ...base,
      NODE_ENV: 'development',
      PORT: 4000,
      DB_LOGGING: false,
      JOB_RETRY_DELAYS: [30_000, 120_000, 600_000],
    });
  });

  it('문자열 PORT·DB_LOGGING·재시도 지연을 변환한다', () => {
    const env = validateEnv({
      ...base,
      PORT: '4100',
      DB_LOGGING: 'true',
      JOB_RETRY_DELAYS: '200ms,1s',
    });
    expect(env.PORT).toBe(4100);
    expect(env.DB_LOGGING).toBe(true);
    expect(env.JOB_RETRY_DELAYS).toEqual([200, 1000]);
  });

  it('DATABASE_URL이 없거나 postgres 주소가 아니면 멈춘다', () => {
    expect(() => validateEnv({ ...base, DATABASE_URL: undefined })).toThrow(
      /DATABASE_URL/,
    );
    expect(() =>
      validateEnv({ ...base, DATABASE_URL: 'mysql://localhost/x' }),
    ).toThrow(/DATABASE_URL/);
  });

  it('RabbitMQ 주소, 짧은 JWT 비밀값, 잘못된 지연은 멈춘다', () => {
    expect(() => validateEnv({ ...base, RABBITMQ_URL: 'http://x' })).toThrow(
      /RABBITMQ_URL/,
    );
    expect(() => validateEnv({ ...base, JWT_SECRET: 'short' })).toThrow(
      /JWT_SECRET/,
    );
    expect(() => validateEnv({ ...base, JOB_RETRY_DELAYS: '30x' })).toThrow(
      /JOB_RETRY_DELAYS/,
    );
  });

  it('parseDuration', () => {
    expect(parseDuration('500ms')).toBe(500);
    expect(parseDuration('2m')).toBe(120_000);
    expect(() => parseDuration('2d')).toThrow();
  });
});
