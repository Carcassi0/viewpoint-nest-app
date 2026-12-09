import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PartyBoycott, RollCall } from '../database/entities/index.js';
import { StatsController } from './stats.controller.js';
import { StatsService } from './stats.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([RollCall, PartyBoycott])],
  controllers: [StatsController],
  providers: [StatsService],
})
export class StatsModule {}
