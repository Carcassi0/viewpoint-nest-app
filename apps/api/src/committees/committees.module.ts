import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  Committee,
  CommitteeBill,
  CommitteeMember,
} from '../database/entities/index.js';
import { CommitteesController } from './committees.controller.js';
import { CommitteesService } from './committees.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Committee, CommitteeMember, CommitteeBill]),
  ],
  controllers: [CommitteesController],
  providers: [CommitteesService],
})
export class CommitteesModule {}
