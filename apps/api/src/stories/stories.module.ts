import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  PartyBoycott,
  PartyRollCallStat,
  RollCall,
  Vote,
} from '../database/entities/index.js';
import { StoriesController } from './stories.controller.js';
import { StoriesService } from './stories.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([RollCall, Vote, PartyRollCallStat, PartyBoycott]),
  ],
  controllers: [StoriesController],
  providers: [StoriesService],
})
export class StoriesModule {}
