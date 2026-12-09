import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  PartyRollCallStat,
  RollCall,
  Vote,
} from '../database/entities/index.js';
import { MapModule } from '../map/map.module.js';
import { RollCallsController } from './roll-calls.controller.js';
import { RollCallsService } from './roll-calls.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([RollCall, Vote, PartyRollCallStat]),
    MapModule,
  ],
  controllers: [RollCallsController],
  providers: [RollCallsService],
})
export class RollCallsModule {}
