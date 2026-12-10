import { ApiProperty } from '@nestjs/swagger';
import {
  ValidationArguments,
  ValidationOptions,
  registerDecorator,
} from 'class-validator';
import { OptionalBool, OptionalInt } from '../common/dto.js';

export const ASOF_RE = /^\d{4}-\d{2}-\d{2}$/;

/** 실제로 있는 날짜인지 (2026-02-30 같은 값은 거부) */
function isDay(value: unknown): boolean {
  if (typeof value !== 'string' || !ASOF_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** 'YYYY-MM-DD' 날짜. 메시지는 기존 앱 assertAsOf와 같다(글 렌더링 오류 문구). */
export function IsDay(options?: ValidationOptions) {
  return (object: object, propertyName: string) =>
    registerDecorator({
      name: 'isDay',
      target: object.constructor,
      propertyName,
      options: {
        message: (a: ValidationArguments) =>
          `기준일 형식이 잘못되었습니다: ${String(a.value)} (YYYY-MM-DD)`,
        ...options,
      },
      validator: { validate: isDay },
    });
}

/**
 * 기획 글·브리핑의 기준일. 모든 조회는 그날까지의 표결만 센다.
 * 나중에 수집이 진행돼도 본문 문장과 숫자가 어긋나지 않게 하기 위해서다.
 */
export class AsOfQuery {
  @ApiProperty({
    example: '2026-11-20',
    description: '기준일 (이날까지의 표결만)',
  })
  @IsDay()
  asOf: string;
}

export class AgeAsOfQuery extends AsOfQuery {
  @OptionalInt(0, 99, '국회 대수 (기본 22)')
  age: number = 22;
}

export class LimitAsOfQuery extends AgeAsOfQuery {
  @OptionalInt(1, 10_000, '최대 건수 (기본 10)')
  limit: number = 10;
}

export class DeviationPartiesQuery extends AgeAsOfQuery {
  @OptionalInt(0, 10_000_000, '찬반 표가 이보다 적은 정당은 뺀다 (기본 1000)')
  minBase: number = 1000;
}

export class DeviationMembersQuery extends LimitAsOfQuery {
  @OptionalInt(0, 1_000_000, '찬반 표가 이보다 적은 의원은 뺀다 (기본 100)')
  minBase: number = 100;

  @OptionalInt(1, 1_000_000, '표결 당시 이 정당 소속 표만')
  partyId?: number;
}

export class RollCallRangeQuery extends AsOfQuery {
  @ApiProperty({ example: '2026-09-14' })
  @IsDay()
  from: string;

  @ApiProperty({
    example: '2026-09-20',
    description: '기준일보다 늦으면 기준일까지만',
  })
  @IsDay()
  to: string;

  @OptionalBool('갈린 표결만')
  contestedOnly?: boolean;
}
