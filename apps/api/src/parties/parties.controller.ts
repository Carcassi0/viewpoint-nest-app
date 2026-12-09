import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AgeQuery } from '../common/dto.js';
import { found } from '../common/not-found.js';
import { PartiesService } from './parties.service.js';

@ApiTags('parties')
@Controller('parties')
export class PartiesController {
  constructor(private readonly parties: PartiesService) {}

  @Get()
  @ApiOperation({ summary: '대수별 정당 요약 (소속 의원 수, 결집도)' })
  list(@Query() { age }: AgeQuery) {
    return this.parties.list(age);
  }

  @Get('options')
  @ApiOperation({ summary: '의원 목록 필터용 정당 선택지' })
  options(@Query() { age }: AgeQuery) {
    return this.parties.options(age);
  }

  @Get(':id')
  @ApiOperation({
    summary:
      '정당 상세: 대수별 지표, 정당 간 일치율, 이탈 의원, 소속 의원, 월별 결집도',
  })
  async detail(
    @Param('id', ParseIntPipe) id: number,
    @Query() { age }: AgeQuery,
  ) {
    return found(await this.parties.detail(id, age), '정당이 없어요');
  }
}
