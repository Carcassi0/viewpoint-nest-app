import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { CurrentUser, TokenService } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsEmail, IsString, MaxLength } from 'class-validator';
import { NoCache } from '../common/http-cache.interceptor.js';
import type { AdminPrincipal } from './admin-principal.js';
import { AdminRoute } from './admin-route.js';
import { AdminUsersService } from './admin-users.service.js';
import { AdminPolicy } from './admin.policy.js';

export class TokenRequest {
  @IsEmail()
  email: string;

  @IsString()
  @MaxLength(256)
  password: string;
}

@ApiTags('admin')
@NoCache()
@Controller('admin/auth')
export class AdminAuthController {
  constructor(
    private readonly users: AdminUsersService,
    private readonly tokens: TokenService,
  ) {}

  @Post('token')
  @HttpCode(200)
  @ApiOperation({ summary: '관리자 로그인: access token(1시간) 발급' })
  async token(@Body() body: TokenRequest) {
    const user = await this.users.verify(body.email, body.password);
    if (!user)
      throw new UnauthorizedException('이메일 또는 비밀번호가 맞지 않아요');
    const issued = await this.tokens.issue(user.id, {
      method: 'password',
      claims: { amr: ['pwd'] },
    });
    return { ...issued, roles: user.roles };
  }
}

@AdminRoute()
@Controller('admin')
export class AdminMeController {
  @Get('me')
  @Can(AdminPolicy, 'view')
  @ApiOperation({ summary: '로그인한 관리자' })
  me(@CurrentUser() user: AdminPrincipal) {
    return user;
  }
}
