import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { resolve } from 'node:path';

/** 저장소 루트 .env(DATABASE_URL)로 AppModule 전체를 띄운다. 전역 파이프·필터·인터셉터도 같이 붙는다. */
export async function createApp(): Promise<INestApplication> {
  if (!process.env.DATABASE_URL)
    process.loadEnvFile(resolve(import.meta.dirname, '../../../.env'));
  const { AppModule } = await import('../src/app.module.js');
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = moduleRef.createNestApplication({ logger: ['error'] });
  await app.init();
  return app;
}
