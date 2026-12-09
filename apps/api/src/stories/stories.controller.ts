import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { found } from '../common/not-found.js';
import { MonaCdParam } from '../members/members.dto.js';
import {
  AgeAsOfQuery,
  AsOfQuery,
  DeviationMembersQuery,
  DeviationPartiesQuery,
  LimitAsOfQuery,
  RollCallRangeQuery,
} from './stories.dto.js';
import { StoriesService } from './stories.service.js';

/** 기획 글·브리핑 MDX 내장 컴포넌트가 읽는 데이터. 모두 기준일(asOf)까지의 표결만 센다. */
@ApiTags('stories')
@Controller('stories')
export class StoriesController {
  constructor(private readonly stories: StoriesService) {}

  @Get('roll-calls')
  @ApiOperation({ summary: '기간 표결 목록 (주간 브리핑)' })
  rollCallRange(@Query() q: RollCallRangeQuery) {
    return this.stories.rollCallRange(q);
  }

  @Get('roll-calls/:id')
  @ApiOperation({
    summary:
      '표결 한 건. 기준일 뒤 표결이면 status "after", 없으면 status "missing"',
  })
  rollCall(
    @Param('id', ParseIntPipe) id: number,
    @Query() { asOf }: AsOfQuery,
  ) {
    return this.stories.rollCall(id, asOf);
  }

  @Get('deviations/overview')
  @ApiOperation({ summary: '대수별 이탈 합계' })
  deviationOverview(@Query() { asOf }: AsOfQuery) {
    return this.stories.deviationOverview(asOf);
  }

  @Get('deviations/parties')
  @ApiOperation({ summary: '정당(표결 당시 소속)별 이탈률' })
  deviationByParty(@Query() q: DeviationPartiesQuery) {
    return this.stories.deviationByParty(q.age, q.asOf, q.minBase);
  }

  @Get('deviations/members')
  @ApiOperation({ summary: '이탈률 상위 의원' })
  deviationLeaders(@Query() q: DeviationMembersQuery) {
    return this.stories.deviationLeaders(q);
  }

  @Get('deviations/roll-calls')
  @ApiOperation({ summary: '이탈 표가 가장 많았던 표결' })
  mostDeviatedVotes(@Query() q: LimitAsOfQuery) {
    return this.stories.mostDeviatedVotes(q.age, q.asOf, q.limit);
  }

  @Get('boycotts/overview')
  @ApiOperation({ summary: '대수별 집단 불참 표결 수와 날짜 수' })
  boycottOverview(@Query() { asOf }: AsOfQuery) {
    return this.stories.boycottOverview(asOf);
  }

  @Get('boycotts/parties')
  @ApiOperation({ summary: '정당별 집단 불참' })
  boycottByParty(@Query() q: AgeAsOfQuery) {
    return this.stories.boycottByParty(q.age, q.asOf);
  }

  @Get('boycotts/days')
  @ApiOperation({ summary: '집단 불참 표결이 많았던 날' })
  boycottDays(@Query() q: LimitAsOfQuery) {
    return this.stories.boycottDays(q.age, q.asOf, q.limit);
  }

  @Get('boycotts/years')
  @ApiOperation({ summary: '해별 집단 불참 표결 수' })
  boycottByYear(@Query() { asOf }: AsOfQuery) {
    return this.stories.boycottByYear(asOf);
  }

  @Get('members/:monaCd')
  @ApiOperation({
    summary: '의원의 한 대수 표결 요약. 그 대수 표결 기록이 없으면 404',
  })
  async member(@Param() { monaCd }: MonaCdParam, @Query() q: AgeAsOfQuery) {
    return found(
      await this.stories.member(monaCd, q.age, q.asOf),
      '이 대수의 표결 기록이 없어요',
    );
  }
}
