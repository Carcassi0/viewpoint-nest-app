import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  Member,
  MemberTerm,
  PartyMembership,
  Vote,
} from '../database/entities/index.js';
import { MemberPhotoService } from './member-photo.service.js';
import { MembersController } from './members.controller.js';
import { MembersService } from './members.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Member, MemberTerm, PartyMembership, Vote]),
  ],
  controllers: [MembersController],
  providers: [MembersService, MemberPhotoService],
})
export class MembersModule {}
