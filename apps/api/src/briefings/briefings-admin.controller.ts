import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { Can } from '@nestjs/authorization';
import { ApiOperation } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { AdminPolicy } from '../admin/admin.policy.js';
import { AdminRoute } from '../admin/admin-route.js';
import { WeekParam } from './briefings.controller.js';
import { BriefingsAdminService } from './briefings-admin.service.js';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

class Correction {
  @Matches(DAY, { message: '정정 날짜는 YYYY-MM-DD' })
  date: string;

  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  text: string;
}

export class UpdateBriefingRequest {
  @IsOptional() @IsString() @MaxLength(200) title?: string;
  @IsOptional() @IsString() @MaxLength(1000) summary?: string;
  @IsOptional() @IsString() @MaxLength(200_000) body?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  authors?: string[];

  @IsOptional() @IsString() @MaxLength(200) draftedBy?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Correction)
  corrections?: Correction[];

  @IsOptional()
  @Matches(DAY, { message: '게시일은 YYYY-MM-DD' })
  publishedOn?: string;

  @IsOptional()
  @IsIn(['draft', 'published'])
  status?: 'draft' | 'published';
}

@AdminRoute()
@Controller('admin/briefings')
export class BriefingsAdminController {
  constructor(private readonly briefings: BriefingsAdminService) {}

  @Get()
  @Can(AdminPolicy, 'view')
  @ApiOperation({ summary: '모든 브리핑 (상태 무관, 최신 주부터)' })
  list() {
    return this.briefings.list();
  }

  @Get(':week')
  @Can(AdminPolicy, 'view')
  @ApiOperation({
    summary: '브리핑 한 주 전체 (data·본문·초안 작성 방법 포함)',
  })
  get(@Param() { week }: WeekParam) {
    return this.briefings.get(week);
  }

  @Post(':week/check')
  @HttpCode(200)
  @Can(AdminPolicy, 'editBriefings')
  @ApiOperation({
    summary: '공개 검사만 (본문 숫자·링크·필수 값). 보낸 값이 있으면 그것으로',
  })
  check(@Param() { week }: WeekParam, @Body() body: UpdateBriefingRequest) {
    return this.briefings.check(week, body);
  }

  @Patch(':week')
  @Can(AdminPolicy, 'editBriefings')
  @ApiOperation({
    summary: '수정·공개·공개 취소. 공개하려면 검사를 통과해야 한다(422)',
  })
  update(@Param() { week }: WeekParam, @Body() body: UpdateBriefingRequest) {
    return this.briefings.update(week, body);
  }
}
