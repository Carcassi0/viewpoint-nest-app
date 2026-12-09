import { CacheInterceptor } from '@nestjs/cache-manager';
import { ExecutionContext, Injectable, SetMetadata } from '@nestjs/common';

const NO_CACHE = 'viewpoint:no-cache';

/** 응답 캐시에서 뺄 핸들러 (이진 응답, 직접 캐시하는 응답 등) */
export const NoCache = () => SetMetadata(NO_CACHE, true);

/**
 * GET 응답을 URL 단위로 메모리에 캐시한다(데이터는 하루 한 번 바뀜).
 * 수집이 끝나면 pipeline.completed 이벤트로 비운다(8단계).
 */
@Injectable()
export class HttpCacheInterceptor extends CacheInterceptor {
  protected trackBy(context: ExecutionContext) {
    const skip = this.reflector.getAllAndOverride<boolean>(NO_CACHE, [
      context.getHandler(),
      context.getClass(),
    ]);
    return skip ? undefined : super.trackBy(context);
  }
}
