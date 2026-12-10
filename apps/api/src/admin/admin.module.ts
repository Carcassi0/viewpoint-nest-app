import { Module } from '@nestjs/common';
import { AuthenticationModule } from '@nestjs/authentication';
import { AuthorizationModule } from '@nestjs/authorization';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import type { Env } from '../config/env.js';
import { AdminUser } from '../database/entities/index.js';
import {
  AdminAuthController,
  AdminMeController,
} from './admin-auth.controller.js';
import { AdminJobsController } from './admin-jobs.controller.js';
import { AdminJwtProvider } from './admin-jwt.provider.js';
import { AdminUsersService } from './admin-users.service.js';
import { AdminPolicy } from './admin.policy.js';

/**
 * 관리자 인증(@nestjs/authentication: 비밀번호 → JWT access token)과 권한(@nestjs/authorization: AdminPolicy).
 * 두 모듈의 전역 가드는 끈다. 관리자 컨트롤러만 @AdminRoute()로 가드를 붙인다.
 */
@Module({
  imports: [
    // 인증이 권한보다 먼저 (권한 가드가 request.user를 읽는다)
    AuthenticationModule.forRootAsync({
      globalGuard: false,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        accessToken: {
          key: config.get('JWT_SECRET', { infer: true }),
          issuer: 'viewpoint-api',
          audience: 'viewpoint-admin',
          ttl: '1h',
        },
        refreshToken: false,
      }),
    }),
    AuthorizationModule.forRoot({ globalGuard: false }),
    TypeOrmModule.forFeature([AdminUser]),
  ],
  controllers: [AdminAuthController, AdminMeController, AdminJobsController],
  providers: [AdminUsersService, AdminJwtProvider, AdminPolicy],
  exports: [AdminUsersService],
})
export class AdminModule {}
