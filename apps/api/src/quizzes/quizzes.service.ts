import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Certificate, Role } from '@prisma/client';
import { SafeUser } from '../common/types/authenticated-user.type';
import { PrismaService } from '../prisma/prisma.service';
import { ProgressService } from '../progress/progress.service';
import { CreateQuizDto } from './dto/create-quiz.dto';
import { SubmitQuizDto } from './dto/submit-quiz.dto';

export interface StudentQuizQuestion {
  id: string;
  questionText: string;
  options: string[];
}

export interface StudentQuizResponse {
  id: string;
  lessonId: string;
  title: string;
  questions: StudentQuizQuestion[];
}

export interface GradedQuestionResult {
  questionId: string;
  questionText: string;
  selectedOptionIndex: number;
  correctOptionIndex: number;
  isCorrect: boolean;
  explanation: string | null;
}

export interface QuizSubmissionResult {
  attemptId: string;
  score: number;
  totalQuestions: number;
  percentage: number;
  passed: boolean;
  correctAnswers: GradedQuestionResult[];
  certificate: Certificate | null;
}

@Injectable()
export class QuizzesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly progressService: ProgressService,
  ) {}

  async createForLesson(
    lessonId: string,
    dto: CreateQuizDto,
    actor: SafeUser,
  ) {
    const lesson = await this.prisma.lesson.findUnique({
      where: { id: lessonId },
      include: { course: { select: { id: true, instructorId: true } } },
    });

    if (!lesson) {
      throw new NotFoundException(`Lesson "${lessonId}" not found`);
    }

    if (actor.role !== Role.ADMIN && lesson.course.instructorId !== actor.id) {
      throw new ForbiddenException(
        'Only the course instructor can create quizzes for this lesson',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const existingQuiz = await tx.quiz.findUnique({
        where: { lessonId },
        select: { id: true },
      });

      if (existingQuiz) {
        await tx.quizQuestion.deleteMany({
          where: { quizId: existingQuiz.id },
        });
        return tx.quiz.update({
          where: { id: existingQuiz.id },
          data: {
            title: dto.title.trim(),
            questions: {
              create: dto.questions.map((q) => ({
                questionText: q.questionText.trim(),
                options: q.options,
                correctOptionIndex: q.correctOptionIndex,
                explanation: q.explanation?.trim() ?? null,
              })),
            },
          },
          include: { questions: true },
        });
      }

      return tx.quiz.create({
        data: {
          lessonId,
          title: dto.title.trim(),
          questions: {
            create: dto.questions.map((q) => ({
              questionText: q.questionText.trim(),
              options: q.options,
              correctOptionIndex: q.correctOptionIndex,
              explanation: q.explanation?.trim() ?? null,
            })),
          },
        },
        include: { questions: true },
      });
    });
  }

  /**
   * Returns quiz questions WITHOUT correctOptionIndex or explanation
   * so answers are NEVER leaked to the frontend prior to submission.
   */
  async getQuizForStudent(
    lessonId: string,
    user: SafeUser,
  ): Promise<StudentQuizResponse> {
    const lesson = await this.prisma.lesson.findUnique({
      where: { id: lessonId },
      include: {
        course: { select: { id: true, instructorId: true } },
        quiz: {
          include: {
            questions: {
              orderBy: { id: 'asc' },
              select: {
                id: true,
                questionText: true,
                options: true,
              },
            },
          },
        },
      },
    });

    if (!lesson) {
      throw new NotFoundException(`Lesson "${lessonId}" not found`);
    }

    await this.assertCourseAccess(
      user,
      lesson.course.id,
      lesson.course.instructorId,
      lesson.isPreview,
    );

    if (!lesson.quiz) {
      throw new NotFoundException(`No quiz found for lesson "${lessonId}"`);
    }

    return {
      id: lesson.quiz.id,
      lessonId: lesson.quiz.lessonId,
      title: lesson.quiz.title,
      questions: lesson.quiz.questions.map((q) => ({
        id: q.id,
        questionText: q.questionText,
        options: Array.isArray(q.options)
          ? q.options.map((opt) => String(opt))
          : [],
      })),
    };
  }

  async submitQuiz(
    quizId: string,
    dto: SubmitQuizDto,
    user: SafeUser,
  ): Promise<QuizSubmissionResult> {
    const quiz = await this.prisma.quiz.findUnique({
      where: { id: quizId },
      include: {
        lesson: {
          include: {
            course: { select: { id: true, instructorId: true } },
          },
        },
        questions: {
          orderBy: { id: 'asc' },
        },
      },
    });

    if (!quiz) {
      throw new NotFoundException(`Quiz "${quizId}" not found`);
    }

    await this.assertCourseAccess(
      user,
      quiz.lesson.course.id,
      quiz.lesson.course.instructorId,
      false,
    );

    const totalQuestions = quiz.questions.length;
    if (totalQuestions === 0) {
      throw new BadRequestException('This quiz has no questions');
    }

    if (dto.answers.length !== totalQuestions) {
      throw new BadRequestException(
        `Expected ${totalQuestions} answers, received ${dto.answers.length}`,
      );
    }

    let score = 0;
    const correctAnswers: GradedQuestionResult[] = quiz.questions.map(
      (q, index) => {
        const selectedOptionIndex = dto.answers[index];
        const isCorrect = selectedOptionIndex === q.correctOptionIndex;
        if (isCorrect) {
          score += 1;
        }
        return {
          questionId: q.id,
          questionText: q.questionText,
          selectedOptionIndex,
          correctOptionIndex: q.correctOptionIndex,
          isCorrect,
          explanation: q.explanation,
        };
      },
    );

    const percentage = Math.round((score / totalQuestions) * 100);
    const passed = percentage >= 70;

    const attempt = await this.prisma.quizAttempt.create({
      data: {
        userId: user.id,
        quizId: quiz.id,
        score,
        totalQuestions,
      },
    });

    let certificate: Certificate | null = null;
    if (passed) {
      certificate = await this.progressService.markLessonCompletedByQuiz(
        user.id,
        quiz.lessonId,
      );
    }

    return {
      attemptId: attempt.id,
      score,
      totalQuestions,
      percentage,
      passed,
      correctAnswers,
      certificate,
    };
  }

  private async assertCourseAccess(
    user: SafeUser,
    courseId: string,
    instructorId: string,
    isPreview: boolean,
  ): Promise<void> {
    if (isPreview || user.role === Role.ADMIN || instructorId === user.id) {
      return;
    }

    const enrollment = await this.prisma.enrollment.findUnique({
      where: { userId_courseId: { userId: user.id, courseId } },
      select: { id: true },
    });

    if (!enrollment) {
      throw new ForbiddenException(
        'You must be enrolled in this course to access this quiz',
      );
    }
  }
}
