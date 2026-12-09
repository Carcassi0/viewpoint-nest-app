import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { MapOptionsQuery, OptionalInt, mapOptions } from '../common/dto.js';
import { found } from '../common/not-found.js';
import { MapService } from './map.service.js';

export class DividingVotesQuery extends MapOptionsQuery {
  @OptionalInt(1, 100, '방향별 최대 건수 (기본 10)')
  limit: number = 10;
}

@ApiTags('map')
@Controller('map')
export class MapController {
  constructor(private readonly map: MapService) {}

  @Get()
  @ApiOperation({
    summary: '표결 지도: 모형 요약과 의원 좌표. 모형이 없으면 404',
  })
  async voteMap(@Query() q: MapOptionsQuery) {
    return found(
      await this.map.voteMap(q.age, mapOptions(q)),
      '이 대수의 표결 지도가 없어요',
    );
  }

  @Get('dividing-votes')
  @ApiOperation({ summary: '의원을 가장 잘 가르는 표결' })
  dividingVotes(@Query() q: DividingVotesQuery) {
    return this.map.dividingVotes(q.age, mapOptions(q), q.limit);
  }

  @Get('fits')
  @ApiOperation({ summary: '모형 적합도와 민감도 (방법론)' })
  fits() {
    return this.map.fits();
  }
}
