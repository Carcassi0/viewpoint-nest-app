import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  Party,
  PartyMembership,
  PartyRollCallStat,
  Vote,
} from '../database/entities/index.js';
import { PartiesController } from './parties.controller.js';
import { PartiesService } from './parties.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Party, PartyMembership, PartyRollCallStat, Vote]),
  ],
  controllers: [PartiesController],
  providers: [PartiesService],
})
export class PartiesModule {}
