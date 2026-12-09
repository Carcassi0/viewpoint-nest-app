import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  Bill,
  BillDetail,
  Committee,
  CommitteeBill,
  RollCall,
} from '../database/entities/index.js';
import { BillsController } from './bills.controller.js';
import { BillsService } from './bills.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Bill,
      CommitteeBill,
      BillDetail,
      RollCall,
      Committee,
    ]),
  ],
  controllers: [BillsController],
  providers: [BillsService],
})
export class BillsModule {}
