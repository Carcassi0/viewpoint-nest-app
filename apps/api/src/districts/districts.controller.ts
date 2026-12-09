import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { toList } from '../common/dto.js';
import { found } from '../common/not-found.js';
import { DistrictsService } from './districts.service.js';

export class PlaceOptionsQuery {
  @ApiPropertyOptional({ example: '강원' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  sido?: string;

  @ApiPropertyOptional({ example: '원주시' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  sigungu?: string;
}

export class PlaceQuery {
  @ApiProperty({ example: '강원' })
  @IsString()
  @MaxLength(30)
  sido: string;

  @ApiProperty({ example: '원주시' })
  @IsString()
  @MaxLength(30)
  sigungu: string;

  @ApiPropertyOptional({ description: '행정동 코드', example: '32020110' })
  @IsOptional()
  @Matches(/^\d{8,10}$/, { message: '행정동 코드 형식이 잘못되었어요' })
  dong?: string;
}

export class ExamplesQuery {
  @ApiProperty({
    description: '22대 선거구 키 목록 (쉼표로 구분)',
    example: '서울 종로구,서울 용산구',
  })
  @Transform(toList)
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(50, { each: true })
  keys: string[];
}

export class SearchQuery {
  @ApiProperty({
    description: '지역 이름 또는 22대 지역구 의원 이름 (띄어쓰기 무시)',
  })
  @IsString()
  @MaxLength(50)
  q: string;
}

@ApiTags('districts')
@Controller('districts')
export class DistrictsController {
  constructor(private readonly districts: DistrictsService) {}

  @Get()
  @ApiOperation({
    summary: '고른 곳(시군구 또는 읍면동)의 대수별 선거구와 의원',
  })
  async place(@Query() q: PlaceQuery) {
    return found(
      await this.districts.placeDistricts(q.sido, q.sigungu, q.dong),
      '그런 시군구가 없어요',
    );
  }

  @Get('places')
  @ApiOperation({ summary: '지역 선택지: 시도 → 시군구 → 읍면동' })
  places(@Query() q: PlaceOptionsQuery) {
    return this.districts.placeOptions(q.sido, q.sigungu);
  }

  @Get('examples')
  @ApiOperation({ summary: '예시 선거구 버튼의 이동 대상' })
  examples(@Query() { keys }: ExamplesQuery) {
    return this.districts.examples(keys);
  }

  @Get('search')
  @ApiOperation({ summary: '지역·의원 이름 검색' })
  search(@Query() { q }: SearchQuery) {
    return this.districts.search(q);
  }
}
