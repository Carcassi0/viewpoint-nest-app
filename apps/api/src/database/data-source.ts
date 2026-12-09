/**
 * TypeORM CLI 전용 데이터소스 (컴파일된 dist에서 쓴다: `npm run typeorm -- <명령>`).
 * DATABASE_URL은 환경변수 또는 저장소 루트 .env에서 읽는다.
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { DataSource } from 'typeorm';
import { typeOrmOptions } from './typeorm.options.js';

const rootEnv = resolve(import.meta.dirname, '../../../../.env');
if (!process.env.DATABASE_URL && existsSync(rootEnv))
  process.loadEnvFile(rootEnv);

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL이 없어요 (저장소 루트 .env 확인)');

export default new DataSource(
  typeOrmOptions(url, process.env.DB_LOGGING === 'true'),
);
