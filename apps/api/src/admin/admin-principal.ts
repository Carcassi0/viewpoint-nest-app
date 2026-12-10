import type { AdminRole } from '../database/entities/index.js';

/** 로그인한 관리자. 비밀번호 해시는 담지 않는다 */
export type AdminPrincipal = { id: string; email: string; roles: AdminRole[] };

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: AdminPrincipal;
    // 짧은 access token만 쓴다(만료되면 다시 로그인). refresh token 저장소가 없다
    refreshTokens: false;
  }
}
