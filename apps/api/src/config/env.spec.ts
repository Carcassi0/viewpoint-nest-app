import { validateEnv } from './env.js';

describe('validateEnv', () => {
  const base = { DATABASE_URL: 'postgres://u:p@localhost:5434/viewpoint' };

  it('기본값을 채운다', () => {
    expect(validateEnv(base)).toEqual({
      NODE_ENV: 'development',
      PORT: 4000,
      DATABASE_URL: base.DATABASE_URL,
      DB_LOGGING: false,
    });
  });

  it('문자열 PORT·DB_LOGGING을 변환한다', () => {
    const env = validateEnv({ ...base, PORT: '4100', DB_LOGGING: 'true' });
    expect(env.PORT).toBe(4100);
    expect(env.DB_LOGGING).toBe(true);
  });

  it('DATABASE_URL이 없거나 postgres 주소가 아니면 멈춘다', () => {
    expect(() => validateEnv({})).toThrow(/DATABASE_URL/);
    expect(() => validateEnv({ DATABASE_URL: 'mysql://localhost/x' })).toThrow(
      /DATABASE_URL/,
    );
  });
});
