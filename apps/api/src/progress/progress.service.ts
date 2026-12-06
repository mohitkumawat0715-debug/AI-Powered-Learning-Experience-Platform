import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Certificate, InteractionType } from '@prisma/client';
import { EnrollmentsService } from '../enrollments/enrollments.service';
import { InteractionsService } from '../interactions/interactions.service';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateProgressDto } from './dto/update-progress.dto';

export interface CourseProgressSummary {
  courseId: string;
  totalLessons: number;
  completedLessons: number;
  percent: number;
  completedLessonIds: string[];
  nextLessonToContinue: {
    id: string;
    title: string;
    order: number;
  } | null;
  certificate: Certificate | null;
}

@Injectable()
export class ProgressService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly enrollmentsService: EnrollmentsService,
    private readonly interactionsService: InteractionsService,
  ) {}

  async updateProgress(userId: string, dto: UpdateProgressDto) {
    const lesson = await this.prisma.lesson.findUnique({
      where: { id: dto.lessonId },
      select: { id: true, courseId: true },
    });

    if (!lesson) {
      throw new NotFoundException(`Lesson "${dto.lessonId}" not found`);
    }

    const enrollment = await this.prisma.enrollment.findUnique({
      where: { userId_courseId: { userId, courseId: lesson.courseId } },
      select: { id: true },
    });

    if (!enrollment) {
      throw new ForbiddenException(
        'You must be enrolled in this course to track lesson progress',
      );
    }

    const existing = await this.prisma.lessonProgress.findUnique({
      where: { userId_lessonId: { userId, lessonId: lesson.id } },
      select: { isCompleted: true, completedAt: true },
    });

    const becomingCompleted =
      dto.isCompleted === true && !existing?.isCompleted;
    const completedAt =
      dto.isCompleted === true
        ? existing?.completedAt ?? new Date()
        : existing?.completedAt ?? null;

    const progress = await this.prisma.lessonProgress.upsert({
      where: { userId_lessonId: { userId, lessonId: lesson.id } },
      update: {
        ...(dto.watchedSeconds !== undefined
          ? { watchedSeconds: dto.watchedSeconds }
          : {}),
        ...(dto.isCompleted !== undefined
          ? { isCompleted: dto.isCompleted, completedAt }
          : {}),
      },
      create: {
        userId,
        lessonId: lesson.id,
        enrollmentId: enrollment.id,
        watchedSeconds: dto.watchedSeconds ?? 0,
        isCompleted: dto.isCompleted ?? false,
        completedAt,
      },
    });

    if (becomingCompleted) {
      this.interactionsService.trackSafely({
        userId,
        courseId: lesson.courseId,
        lessonId: lesson.id,
        type: InteractionType.COMPLETE_LESSON,
        metadata: { watchedSeconds: progress.watchedSeconds },
      });
    }

    const certificate =
      dto.isCompleted === true
        ? await this.enrollmentsService.markCourseCompletedIfReady(
            userId,
            lesson.courseId,
          )
        : null;

    const courseProgress = await this.getCourseProgress(userId, lesson.courseId);

    return {
      progress,
      courseProgress,
      certificate: certificate ?? courseProgress.certificate,
    };
  }

  async markLessonCompletedByQuiz(
    userId: string,
    lessonId: string,
  ): Promise<Certificate | null> {
    const result = await this.updateProgress(userId, {
      lessonId,
      isCompleted: true,
    });
    return result.certificate;
  }

  async getCourseProgress(
    userId: string,
    courseId: string,
  ): Promise<CourseProgressSummary> {
    const [lessons, progressRows, certificate] = await Promise.all([
      this.prisma.lesson.findMany({
        where: { courseId },
        orderBy: { order: 'asc' },
        select: { id: true, title: true, order: true },
      }),
      this.prisma.lessonProgress.findMany({
        where: {
          userId,
          isCompleted: true,
          lesson: { courseId },
        },
        select: { lessonId: true },
      }),
      this.prisma.certificate.findUnique({
        where: { userId_courseId: { userId, courseId } },
      }),
    ]);

    const completedSet = new Set(progressRows.map((p) => p.lessonId));
    const totalLessons = lessons.length;
    const completedLessons = completedSet.size;
    const percent =
      totalLessons > 0
        ? Math.min(100, Math.round((completedLessons / totalLessons) * 100))
        : 0;

    const nextLesson =
      lessons.find((l) => !completedSet.has(l.id)) ?? lessons[0] ?? null;

    return {
      courseId,
      totalLessons,
      completedLessons,
      percent,
      completedLessonIds: Array.from(completedSet),
      nextLessonToContinue: nextLesson,
      certificate,
    };
  }

  async getMyCoursesProgress(userId: string) {
    return this.enrollmentsService.getMyEnrollments(userId);
  }
}
