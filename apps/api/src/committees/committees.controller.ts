import { Controller, Get, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Matches } from 'class-validator';
import { found } from '../common/not-found.js';
import { CommitteesService } from './committees.service.js';

export class CommitteeIdParam {
  @Matches(/^\d{7}$/, { message: '위원회 코드 형식이 잘못되었어요' })
  id: string;
}

@ApiTags('committees')
@Controller('committees')
export class CommitteesController {
  constructor(private readonly committees: CommitteesService) {}

  @Get()
  @ApiOperation({
    summary: '상임위원회 목록: 위원장, 위원 수, 계류·처리 의안 수',
  })
  list() {
    return this.committees.list();
  }

  @Get(':id')
  @ApiOperation({ summary: '상임위원회 상세: 위원 명단과 최근 계류·처리 의안' })
  async detail(@Param() { id }: CommitteeIdParam) {
    return found(await this.committees.detail(id), '위원회가 없어요');
  }
}
