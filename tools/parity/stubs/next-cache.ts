// Next 밖에서 기존 조회 함수를 돌리기 위한 가짜 next/cache. 캐시 없이 바로 실행된다.
export function cacheLife(_profile?: unknown): void {}
export function cacheTag(..._tags: string[]): void {}
