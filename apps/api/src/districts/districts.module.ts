import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  District,
  Dong,
  DongDistrict,
  MemberTerm,
} from '../database/entities/index.js';
import { DistrictsController } from './districts.controller.js';
import { DistrictsService } from './districts.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Dong, DongDistrict, District, MemberTerm]),
  ],
  controllers: [DistrictsController],
  providers: [DistrictsService],
})
export class DistrictsModule {}
