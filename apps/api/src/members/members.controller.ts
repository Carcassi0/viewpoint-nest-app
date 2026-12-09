import {
  BadGatewayException,
  Controller,
  Get,
  Headers,
  Param,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { NoCache } from '../common/http-cache.interceptor.js';
import { found } from '../common/not-found.js';
import { MemberFilter, MemberVotesQuery, MonaCdParam } from './members.dto.js';
import {
  MemberPhotoService,
  PhotoSourceError,
} from './member-photo.service.js';
import { MembersService } from './members.service.js';

@ApiTags('members')
@Controller('members')
export class MembersController {
  constructor(
    private readonly members: MembersService,
    private readonly photos: MemberPhotoService,
  ) {}

  @Get()
  @ApiOperation({ summary: '대수별 의원 목록 (30명씩)' })
  list(@Query() f: MemberFilter) {
    return this.members.list(f);
  }

  @Get(':monaCd')
  @ApiOperation({ summary: '의원 상세: 대수별 지표와 당적' })
  async profile(@Param() { monaCd }: MonaCdParam) {
    return found(await this.members.profile(monaCd), '의원이 없어요');
  }

  @Get(':monaCd/votes')
  @ApiOperation({ summary: '의원의 대수별 표결 기록 (30건씩)' })
  votes(@Param() { monaCd }: MonaCdParam, @Query() q: MemberVotesQuery) {
    return this.members.votesOf(monaCd, q);
  }

  @Get(':monaCd/photo')
  @NoCache()
  @ApiProduces('image/webp')
  @ApiOperation({
    summary: '의원 사진 (열린국회정보 원본을 폭 480px WebP로 줄여 중개)',
  })
  async photo(
    @Param() { monaCd }: MonaCdParam,
    @Headers('if-none-match') ifNoneMatch: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile | undefined> {
    const url = found(await this.members.photoUrl(monaCd), '사진이 없어요');
    if (!MemberPhotoService.isAllowed(url)) found(null, '사진이 없어요');
    let photo;
    try {
      photo = await this.photos.get(url);
    } catch (e) {
      if (e instanceof PhotoSourceError && e.status === 404)
        found(null, '사진이 없어요');
      throw new BadGatewayException('사진 원본을 받지 못했어요');
    }
    res.setHeader('ETag', photo.etag);
    res.setHeader(
      'Cache-Control',
      'public, max-age=86400, stale-while-revalidate=604800',
    );
    if (ifNoneMatch === photo.etag) {
      res.status(304);
      return undefined;
    }
    return new StreamableFile(photo.body, {
      type: 'image/webp',
      length: photo.body.length,
    });
  }
}
