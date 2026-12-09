import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  MemberTerm,
  Party,
  PartyRollCallStat,
  RollCall,
} from '../database/entities/index.js';
import { QuizController } from './quiz.controller.js';
import { QuizService } from './quiz.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([RollCall, PartyRollCallStat, Party, MemberTerm]),
  ],
  controllers: [QuizController],
  providers: [QuizService],
})
export class QuizModule {}
