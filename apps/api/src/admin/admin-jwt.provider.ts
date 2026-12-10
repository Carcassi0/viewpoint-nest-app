import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  JwtBearerProvider,
  type JwtClaims,
} from '@nestjs/authentication';
import type { AdminPrincipal } from './admin-principal.js';
import { AdminUsersService } from './admin-users.service.js';

/**
 * `Authorization: Bearer <access token>`를 확인한다. 서명·만료·발급자·대상은 모듈의 accessToken 옵션으로 검사하고,
 * 통과하면 관리자 행을 다시 읽는다(지운·비활성화한 계정의 토큰은 바로 거부).
 */
@Injectable()
export class AdminJwtProvider extends JwtBearerProvider<AdminPrincipal> {
  constructor(
    private readonly users: AdminUsersService,
    registry: AuthenticationRegistry,
  ) {
    super({ realm: 'viewpoint-admin' });
    registry.registerProvider(this);
  }

  protected validate({ sub }: JwtClaims) {
    return sub ? this.users.findActive(sub) : null;
  }
}
