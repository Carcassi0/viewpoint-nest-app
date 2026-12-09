import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  Committee,
  MemberTerm,
  PartyRollCallStat,
  RollCall,
} from '../database/entities/index.js';
import { SeoController } from './seo.controller.js';
import { SeoService } from './seo.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      RollCall,
      MemberTerm,
      PartyRollCallStat,
      Committee,
    ]),
  ],
  controllers: [SeoController],
  providers: [SeoService],
})
export class SeoModule {}
