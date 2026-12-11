import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { RabbitMQContainer } from '@testcontainers/rabbitmq';
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { DataSource } from 'typeorm';
import { typeOrmOptions } from '../src/database/typeorm.options.js';

/**
 * 새 PostgreSQL·RabbitMQ 컨테이너를 띄우고 마이그레이션(src의 .ts 그대로)을 돌린다.
 * 앱 설정은 process.env로 넘긴다(ConfigModule은 이미 있는 환경변수를 .env보다 앞세운다).
 */
export async function startStack(env: Record<string, string> = {}) {
  const [pg, mq] = await Promise.all([
    new PostgreSqlContainer('postgres:17').start(),
    new RabbitMQContainer('rabbitmq:4-management').start(),
  ]);
  Object.assign(process.env, {
    DATABASE_URL: pg.getConnectionUri(),
    RABBITMQ_URL: mq.getAmqpUrl(),
    JOB_RETRY_DELAYS: '300ms,300ms,300ms',
    JWT_SECRET: 'e2e-secret-e2e-secret-e2e-secret-e2e-secret',
    ...env,
  });

  const dir = resolve(import.meta.dirname, '../src/database/migrations');
  const migrations = await Promise.all(
    readdirSync(dir)
      .filter((f) => f.endsWith('.ts'))
      .map(
        async (f) =>
          Object.values(await import(`${dir}/${f}`))[0] as new () => unknown,
      ),
  );
  const db = new DataSource({
    ...typeOrmOptions(pg.getConnectionUri()),
    migrations: migrations as never,
  });
  await db.initialize();
  await db.runMigrations();

  return {
    pg,
    mq,
    db,
    async stop() {
      await db.destroy().catch(() => {});
      await Promise.all([pg.stop(), mq.stop()]);
    },
  };
}

export async function waitFor<T>(
  fn: () => Promise<T | null | undefined | false>,
  ms = 20_000,
): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error('기다리다 시간이 지났어요');
    await new Promise((r) => setTimeout(r, 100));
  }
}
