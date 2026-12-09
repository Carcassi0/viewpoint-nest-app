import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { OptionalBool, PageQuery } from '../common/dto.js';

export type Choice = 'yea' | 'nay' | 'abstain' | 'absent';

export class RollCallFilter extends PageQuery {
  @ApiPropertyOptional({ description: '안건 이름 검색어' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ enum: ['가결', '부결'] })
  @IsOptional()
  @IsIn(['가결', '부결'])
  result?: '가결' | '부결';

  @ApiPropertyOptional({ description: '의안 종류 (법률안 등)' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  kind?: string;

  @OptionalBool('정당 간 대립 표결만')
  split?: boolean;

  @OptionalBool('정당 집단 불참이 있는 표결만')
  boycott?: boolean;
}
