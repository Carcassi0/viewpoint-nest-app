import type { DataSourceOptions } from 'typeorm';
import { ENTITIES } from './entities/index.js';
import { SnakeNamingStrategy } from './snake-naming.strategy.js';

/** 앱(DatabaseModule)과 CLI(data-source.ts)가 같이 쓰는 설정 */
export function typeOrmOptions(
  url: string,
  logging = false,
): DataSourceOptions {
  return {
    type: 'postgres',
    url,
    entities: ENTITIES,
    migrations: [`${import.meta.dirname}/migrations/*.js`],
    migrationsTableName: 'typeorm_migrations',
    namingStrategy: new SnakeNamingStrategy(),
    // 스키마는 마이그레이션으로만 바꾼다
    synchronize: false,
    migrationsRun: false,
    // uuid 기본값은 PostgreSQL 내장 gen_random_uuid()(pgcrypto 방식). 확장을 자동으로 만들지 않는다
    uuidExtension: 'pgcrypto',
    installExtensions: false,
    logging,
    extra: { max: 10 },
  };
}
