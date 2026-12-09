import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AgeQuery, MapOptionsQuery, mapOptions } from '../common/dto.js';
import { found } from '../common/not-found.js';
import { MapService } from '../map/map.service.js';
import { RollCallFilter } from './roll-calls.dto.js';
import { RollCallsService } from './roll-calls.service.js';

@ApiTags('roll-calls')
@Controller('roll-calls')
export class RollCallsController {
  constructor(
    private readonly rollCalls: RollCallsService,
    private readonly map: MapService,
  ) {}

  @Get()
  @ApiOperation({ summary: '표결 목록 (30건씩, 최근 표결부터)' })
  list(@Query() f: RollCallFilter) {
    return this.rollCalls.list(f);
  }

  @Get('kinds')
  @ApiOperation({ summary: '대수별 의안 종류와 표결 수' })
  kinds(@Query() { age }: AgeQuery) {
    return this.rollCalls.kinds(age);
  }

  @Get(':id')
  @ApiOperation({ summary: '표결 상세: 의안 경과, 정당별 집계, 의원별 표' })
  async detail(@Param('id', ParseIntPipe) id: number) {
    return found(await this.rollCalls.detail(id), '표결이 없어요');
  }

  @Get(':id/cutline')
  @ApiOperation({
    summary: '표결 지도의 분할점(선). 모형에서 빠진 표결이면 404',
  })
  async cutline(
    @Param('id', ParseIntPipe) id: number,
    @Query() q: MapOptionsQuery,
  ) {
    return found(
      await this.map.cutline(id, q.age, mapOptions(q)),
      '이 표결은 모형에 없어요',
    );
  }
}
