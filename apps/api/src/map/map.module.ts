import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  IdealPoint,
  RollCallCutline,
  VoteMapModel,
} from '../database/entities/index.js';
import { MapController } from './map.controller.js';
import { MapService } from './map.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([VoteMapModel, IdealPoint, RollCallCutline]),
  ],
  controllers: [MapController],
  providers: [MapService],
  exports: [MapService],
})
export class MapModule {}
