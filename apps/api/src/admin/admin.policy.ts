import { Policy, type PolicyBefore } from '@nestjs/authorization';
import type { AdminPrincipal } from './admin-principal.js';

const has = (
  user: AdminPrincipal | null,
  role: AdminPrincipal['roles'][number],
) => !!user?.roles.includes(role);

/**
 * 관리자 권한. admin은 전부(before), operator는 파이프라인·작업, editor는 브리핑.
 * 조회(view)는 역할이 하나라도 있으면 된다.
 */
@Policy()
export class AdminPolicy implements PolicyBefore<AdminPrincipal> {
  before(user: AdminPrincipal | null) {
    if (has(user, 'admin')) return true;
  }

  view(user: AdminPrincipal | null) {
    return !!user && user.roles.length > 0;
  }

  /** 파이프라인 실행, 작업 재시도, outbox 다시 보내기 */
  operate(user: AdminPrincipal | null) {
    return has(user, 'operator');
  }

  /** 브리핑 수정·공개 */
  editBriefings(user: AdminPrincipal | null) {
    return has(user, 'editor');
  }
}
