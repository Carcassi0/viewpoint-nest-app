import { NotFoundException } from '@nestjs/common';

/** 조회 결과가 없으면 404. 기존 앱의 null 반환(화면에서 notFound())에 해당한다. */
export function found<T>(value: T | null | undefined, message: string): T {
  if (value === null || value === undefined)
    throw new NotFoundException(message);
  return value;
}
