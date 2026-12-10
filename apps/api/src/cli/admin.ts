/**
 * 관리자 계정 만들기·비밀번호 바꾸기. 비밀번호는 명령줄(셸 기록)이 아니라 ADMIN_PASSWORD 환경변수로 받는다.
 *
 *   ADMIN_PASSWORD='…' npm run admin -- create ops@example.com operator,editor
 *   ADMIN_PASSWORD='…' npm run admin -- password ops@example.com [admin]
 */
import { Module } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { ConfigModule } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { resolve } from 'node:path';
import { AdminUsersService } from '../admin/admin-users.service.js';
import { validateEnv } from '../config/env.js';
import { DatabaseModule } from '../database/database.module.js';
import {
  ADMIN_ROLES,
  AdminUser,
  type AdminRole,
} from '../database/entities/index.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [resolve(import.meta.dirname, '../../../../.env')],
      validate: validateEnv,
    }),
    DatabaseModule,
    TypeOrmModule.forFeature([AdminUser]),
  ],
  providers: [
    AdminUsersService,
    { provide: PasswordHasher, useValue: new PasswordHasher() },
  ],
})
class AdminCliModule {}

function roles(arg: string | undefined): AdminRole[] | undefined {
  if (!arg) return undefined;
  const list = arg.split(',').map((r) => r.trim());
  const bad = list.filter(
    (r) => !(ADMIN_ROLES as readonly string[]).includes(r),
  );
  if (bad.length)
    throw new Error(
      `없는 역할이에요: ${bad.join(', ')} (${ADMIN_ROLES.join(', ')})`,
    );
  return list as AdminRole[];
}

async function main() {
  const [cmd, email, roleArg] = process.argv.slice(2);
  const password = process.env.ADMIN_PASSWORD ?? '';
  if (!['create', 'password'].includes(cmd) || !email) {
    throw new Error(
      '사용법: npm run admin -- create <email> <역할,…> | password <email> [역할,…]',
    );
  }
  if (password.length < 12)
    throw new Error('ADMIN_PASSWORD는 12자 이상이어야 해요');

  const app = await NestFactory.createApplicationContext(AdminCliModule, {
    logger: ['error'],
  });
  try {
    const users = app.get(AdminUsersService);
    if (cmd === 'create') {
      const r = roles(roleArg);
      if (!r?.length) throw new Error('역할을 하나 이상 주세요');
      const user = await users.create(email, password, r);
      console.log(`만들었어요: ${user.email} (${user.roles.join(', ')})`);
    } else {
      await users.setPassword(email, password, roles(roleArg));
      console.log(`바꿨어요: ${email}`);
    }
  } finally {
    await app.close();
  }
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
