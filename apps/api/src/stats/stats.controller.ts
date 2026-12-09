import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ArrayMaxSize, IsNumber, Max, Min } from 'class-validator';
import { AgeQuery, toList } from '../common/dto.js';
import { BOYCOTT_SENSITIVITY } from './methodology.js';
import { StatsService } from './stats.service.js';

export class MethodologyQuery {
  @ApiPropertyOptional({
    description: '정당 불참 비율 임계값 목록 (쉼표로 구분, 기본 0.7,0.8,0.9)',
  })
  @Transform((p) => (toList(p) as string[]).map(Number))
  @ArrayMaxSize(10)
  @IsNumber({}, { each: true })
  @Min(0, { each: true })
  @Max(1, { each: true })
  thresholds: number[] = [...BOYCOTT_SENSITIVITY];
}

@ApiTags('stats')
@Controller()
export class StatsController {
  constructor(private readonly stats: StatsService) {}

  @Get('overview')
  @ApiOperation({
    summary: '대수 요약: 표결 수, 의원 수, 정당 간 대립 표결 수, 마지막 표결일',
  })
  overview(@Query() { age }: AgeQuery) {
    return this.stats.overview(age);
  }

  @Get('methodology/stats')
  @ApiOperation({
    summary: '방법론 페이지 수치: 갈린 표결, 집단 불참, 임계값 민감도',
  })
  methodology(@Query() { thresholds }: MethodologyQuery) {
    return this.stats.methodology(thresholds);
  }
}
