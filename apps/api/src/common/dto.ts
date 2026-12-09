/**
 * 쿼리 문자열 DTO에서 같이 쓰는 데코레이터.
 * ValidationPipe({ transform: true })가 문자열을 숫자·불리언으로 바꾼 뒤 검사한다.
 */
import { applyDecorators } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';

export const DEFAULT_AGE = 22;

/** 쿼리 문자열의 'true'·'1'을 true로 */
export function toBool({ value }: { value: unknown }): unknown {
  if (value === undefined || value === '') return undefined;
  if (value === true || value === 'true' || value === '1') return true;
  if (value === false || value === 'false' || value === '0') return false;
  return value;
}

/** 쉼표로 나눈 목록 */
export function toList({ value }: { value: unknown }): unknown {
  if (value === undefined || value === '') return [];
  const parts: unknown[] = Array.isArray(value) ? value : [value];
  return parts
    .flatMap((v) => (typeof v === 'string' ? v.split(',') : []))
    .map((s) => s.trim())
    .filter(Boolean);
}

export function OptionalInt(min: number, max: number, description?: string) {
  return applyDecorators(
    ApiPropertyOptional({
      type: Number,
      minimum: min,
      maximum: max,
      description,
    }),
    IsOptional(),
    Type(() => Number),
    IsInt(),
    Min(min),
    Max(max),
  );
}

export function OptionalBool(description?: string) {
  return applyDecorators(
    ApiPropertyOptional({ type: Boolean, description }),
    IsOptional(),
    Transform(toBool),
    IsBoolean(),
  );
}

/** 대수. 0은 정당 메타데이터처럼 대수와 무관한 호출에 쓴다. */
export class AgeQuery {
  @OptionalInt(0, 99, '국회 대수 (기본 22)')
  age: number = DEFAULT_AGE;
}

export class PageQuery extends AgeQuery {
  @OptionalInt(1, 100_000, '1부터')
  page: number = 1;
}

/** 표결 지도 설정. 화면 URL과 같은 이름(dim=2, boycott=nay) */
export class MapOptionsQuery extends AgeQuery {
  @ApiPropertyOptional({ enum: [1, 2] })
  @IsOptional()
  @Type(() => Number)
  @IsIn([1, 2])
  dim: 1 | 2 = 1;

  @ApiPropertyOptional({
    enum: ['nay'],
    description: '집단 불참을 반대로 본 모형',
  })
  @IsOptional()
  @IsIn(['nay'])
  boycott?: 'nay';
}

export type MapOptions = { dims: 1 | 2; boycottNay: boolean };

export function mapOptions(q: MapOptionsQuery): MapOptions {
  return { dims: q.dim, boycottNay: q.boycott === 'nay' };
}

export function mapVariant(o: MapOptions): string {
  return `${o.boycottNay ? 'boycott_nay' : 'base'}${o.dims === 2 ? '_2d' : ''}`;
}
