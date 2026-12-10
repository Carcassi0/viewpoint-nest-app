import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Briefing, Member, RollCall } from '../database/entities/index.js';
import { BriefingsAdminController } from './briefings-admin.controller.js';
import { BriefingsAdminService } from './briefings-admin.service.js';
import { BriefingsController } from './briefings.controller.js';
import { BriefingsService } from './briefings.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Briefing, RollCall, Member])],
  controllers: [BriefingsController, BriefingsAdminController],
  providers: [BriefingsService, BriefingsAdminService],
})
export class BriefingsModule {}
