import { UseGuards, applyDecorators } from '@nestjs/common';
import { AuthenticationGuard } from '@nestjs/authentication';
import { AuthorizationGuard } from '@nestjs/authorization';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { NoCache } from '../common/http-cache.interceptor.js';

/**
 * 관리자 컨트롤러에 붙인다: 로그인(AuthenticationGuard) 다음 권한(AuthorizationGuard, 핸들러의 @Can) 순서.
 * 두 모듈은 전역 가드를 끄고 여기서만 쓴다(공개 조회 API는 그대로 열려 있다).
 * 응답 캐시에서도 뺀다.
 */
export const AdminRoute = () =>
  applyDecorators(
    UseGuards(AuthenticationGuard, AuthorizationGuard),
    NoCache(),
    ApiBearerAuth(),
    ApiTags('admin'),
  );
