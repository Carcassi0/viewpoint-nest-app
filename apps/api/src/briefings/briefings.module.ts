import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Briefing } from '../database/entities/index.js';
import { BriefingsController } from './briefings.controller.js';
import { BriefingsService } from './briefings.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Briefing])],
  controllers: [BriefingsController],
  providers: [BriefingsService],
})
export class BriefingsModule {}
