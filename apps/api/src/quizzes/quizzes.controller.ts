import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { SafeUser } from '../common/types/authenticated-user.type';
import { CreateQuizDto } from './dto/create-quiz.dto';
import { SubmitQuizDto } from './dto/submit-quiz.dto';
import {
  QuizSubmissionResult,
  QuizzesService,
  StudentQuizResponse,
} from './quizzes.service';

@Controller()
export class QuizzesController {
  constructor(private readonly quizzesService: QuizzesService) {}

  @Post('lessons/:lessonId/quizzes')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.INSTRUCTOR)
  @HttpCode(HttpStatus.CREATED)
  createForLesson(
    @Param('lessonId') lessonId: string,
    @Body() dto: CreateQuizDto,
    @CurrentUser() user: SafeUser,
  ) {
    return this.quizzesService.createForLesson(lessonId, dto, user);
  }

  @Get('quizzes/lesson/:lessonId')
  @UseGuards(JwtAuthGuard)
  getQuizForStudent(
    @Param('lessonId') lessonId: string,
    @CurrentUser() user: SafeUser,
  ): Promise<StudentQuizResponse> {
    return this.quizzesService.getQuizForStudent(lessonId, user);
  }

  @Post('quizzes/:quizId/submit')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  submitQuiz(
    @Param('quizId') quizId: string,
    @Body() dto: SubmitQuizDto,
    @CurrentUser() user: SafeUser,
  ): Promise<QuizSubmissionResult> {
    return this.quizzesService.submitQuiz(quizId, dto, user);
  }
}
