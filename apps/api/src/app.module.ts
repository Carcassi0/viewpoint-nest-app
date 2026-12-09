import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TerminusModule } from '@nestjs/terminus';
import { resolve } from 'node:path';
import { validateEnv } from './config/env.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthController } from './health/health.controller.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // 저장소 루트 .env (apps/api/dist 또는 apps/api/src 기준 세 단계 위)
      envFilePath: [resolve(import.meta.dirname, '../../../.env')],
      validate: validateEnv,
    }),
    DatabaseModule,
    TerminusModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
