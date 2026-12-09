import { CacheModule } from '@nestjs/cache-manager';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { TerminusModule } from '@nestjs/terminus';
import { resolve } from 'node:path';
import { HttpCacheInterceptor } from './common/http-cache.interceptor.js';
import { HttpExceptionFilter } from './common/http-exception.filter.js';
import { validationPipe } from './common/validation.js';
import { validateEnv } from './config/env.js';
import { BriefingsModule } from './briefings/briefings.module.js';
import { BillsModule } from './bills/bills.module.js';
import { CommitteesModule } from './committees/committees.module.js';
import { DistrictsModule } from './districts/districts.module.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthController } from './health/health.controller.js';
import { MapModule } from './map/map.module.js';
import { MembersModule } from './members/members.module.js';
import { PartiesModule } from './parties/parties.module.js';
import { RollCallsModule } from './roll-calls/roll-calls.module.js';
import { StoriesModule } from './stories/stories.module.js';
import { QuizModule } from './quiz/quiz.module.js';
import { SeoModule } from './seo/seo.module.js';
import { StatsModule } from './stats/stats.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // 저장소 루트 .env (apps/api/dist 또는 apps/api/src 기준 세 단계 위)
      envFilePath: [resolve(import.meta.dirname, '../../../.env')],
      validate: validateEnv,
    }),
    CacheModule.register({ isGlobal: true, ttl: 3_600_000 }),
    DatabaseModule,
    TerminusModule,
    RollCallsModule,
    MembersModule,
    PartiesModule,
    StatsModule,
    MapModule,
    DistrictsModule,
    BillsModule,
    CommitteesModule,
    StoriesModule,
    QuizModule,
    SeoModule,
    BriefingsModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_PIPE, useFactory: validationPipe },
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
    { provide: APP_INTERCEPTOR, useClass: HttpCacheInterceptor },
  ],
})
export class AppModule {}
