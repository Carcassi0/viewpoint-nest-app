import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { OptionalBool, OptionalInt, PageQuery } from '../common/dto.js';

export class MemberFilter extends PageQuery {
  @ApiPropertyOptional({ description: '이름 또는 지역구 검색어' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  q?: string;

  @OptionalInt(1, 1_000_000, '정당 ID (그 대수 마지막 소속 정당)')
  party?: number;

  @ApiPropertyOptional({
    enum: ['participation', 'deviation'],
    description: '없으면 이름 순',
  })
  @IsOptional()
  @IsIn(['participation', 'deviation'])
  sort?: 'participation' | 'deviation';
}

export class MemberVotesQuery extends PageQuery {
  @OptionalBool('정당 다수와 다르게 투표한 표결만')
  deviations?: boolean;
}

/** 의원 코드(MONA_CD): 영문 대문자·숫자 8자 */
export const MONA_CD_RE = /^[0-9A-Z]{8}$/;

export class MonaCdParam {
  @Matches(MONA_CD_RE, { message: '의원 코드 형식이 잘못되었어요' })
  monaCd: string;
}
