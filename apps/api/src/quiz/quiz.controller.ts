import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { QuizService } from './quiz.service.js';

@ApiTags('quiz')
@Controller('quiz')
export class QuizController {
  constructor(private readonly quiz: QuizService) {}

  @Get('data')
  @ApiOperation({
    summary:
      '성향 테스트 문항과 22대 현직 의원·정당의 문항별 선택 (계산은 브라우저에서)',
  })
  data() {
    return this.quiz.data();
  }
}
