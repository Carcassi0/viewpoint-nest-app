import { Controller, Get, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Matches } from 'class-validator';
import { found } from '../common/not-found.js';
import { BillsService } from './bills.service.js';

export class BillIdParam {
  @Matches(/^[A-Z]{3}_[0-9A-Z]{1,40}$/, {
    message: '의안 ID 형식이 잘못되었어요',
  })
  billId: string;
}

@ApiTags('bills')
@Controller('bills')
export class BillsController {
  constructor(private readonly bills: BillsService) {}

  @Get(':billId')
  @ApiOperation({ summary: '의안 상세: 경과, 위원회 처리 상태, 본회의 표결' })
  async detail(@Param() { billId }: BillIdParam) {
    return found(await this.bills.detail(billId), '의안이 없어요');
  }
}
