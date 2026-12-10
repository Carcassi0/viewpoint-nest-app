import { Controller, Get, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Matches } from 'class-validator';
import { found } from '../common/not-found.js';
import { BriefingsService } from './briefings.service.js';

export class WeekParam {
  @Matches(/^\d{4}-W\d{2}$/, {
    message: '주 형식이 잘못되었어요 (예: 2026-W47)',
  })
  week: string;
}

@ApiTags('briefings')
@Controller('briefings')
export class BriefingsController {
  constructor(private readonly briefings: BriefingsService) {}

  @Get()
  @ApiOperation({ summary: '공개된 주간 브리핑 목록 (최신 주부터)' })
  list() {
    return this.briefings.list();
  }

  @Get('weeks')
  @ApiOperation({
    summary:
      '데이터를 모은 주 목록과 표결 수 (브리핑이 없는 주 포함, 최신 주부터)',
  })
  weeks() {
    return this.briefings.weeks();
  }

  @Get(':week')
  @ApiOperation({
    summary: '주간 브리핑 한 편: meta와 MDX 본문. 공개 전이면 404',
  })
  async get(@Param() { week }: WeekParam) {
    return found(await this.briefings.get(week), '브리핑이 없어요');
  }
}
