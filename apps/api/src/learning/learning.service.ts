import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InteractionType } from '@prisma/client';
import { InteractionsService } from '../interactions/interactions.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateEnrollmentDto } from './dto/create-enrollment.dto';
import { CreateRatingDto } from './dto/create-rating.dto';
import { UpdateProgressDto } from './dto/update-progress.dto';

@Injectable()
export class LearningService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly interactionsService: InteractionsService,
  ) {}

  async enroll(userId: string, dto: CreateEnrollmentDto) {
    const course = await this.prisma.course.findUnique({
      where: { id: dto.courseId },
      select: { id: true, isPublished: true },
    });
    if (!course) {
      throw new NotFoundException(`Course "${dto.courseId}" not found`);
    }

    const existing = await this.prisma.enrollment.findUnique({
      where: { userId_courseId: { userId, courseId: dto.courseId } },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('You are already enrolled in this course');
    }

    const enrollment = await this.prisma.enrollment.create({
      data: { userId, courseId: dto.courseId },
    });

    this.interactionsService.trackSafely({
      userId,
      courseId: dto.courseId,
      type: InteractionType.ENROLL,
      metadata: { enrollmentId: enrollment.id },
    });

    return enrollment;
  }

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
        'You must be enrolled in this course to update lesson progress',
      );
    }

    const completedAt = dto.isCompleted ? new Date() : undefined;
    const progress = await this.prisma.lessonProgress.upsert({
      where: { userId_lessonId: { userId, lessonId: lesson.id } },
      update: {
        ...(dto.isCompleted !== undefined
          ? { isCompleted: dto.isCompleted, completedAt }
          : {}),
        ...(dto.watchedSeconds !== undefined
          ? { watchedSeconds: dto.watchedSeconds }
          : {}),
      },
      create: {
        userId,
        lessonId: lesson.id,
        enrollmentId: enrollment.id,
        isCompleted: dto.isCompleted ?? false,
        watchedSeconds: dto.watchedSeconds ?? 0,
        completedAt: completedAt ?? null,
      },
    });

    if (dto.isCompleted === true) {
      this.interactionsService.trackSafely({
        userId,
        courseId: lesson.courseId,
        lessonId: lesson.id,
        type: InteractionType.COMPLETE_LESSON,
        metadata: { watchedSeconds: progress.watchedSeconds },
      });
    }

    return progress;
  }

  async rateCourse(userId: string, dto: CreateRatingDto) {
    const course = await this.prisma.course.findUnique({
      where: { id: dto.courseId },
      select: { id: true },
    });
    if (!course) {
      throw new NotFoundException(`Course "${dto.courseId}" not found`);
    }

    const rating = await this.prisma.rating.upsert({
      where: { userId_courseId: { userId, courseId: dto.courseId } },
      update: {
        rating: dto.rating,
        reviewText: dto.reviewText?.trim() ?? null,
      },
      create: {
        userId,
        courseId: dto.courseId,
        rating: dto.rating,
        reviewText: dto.reviewText?.trim() ?? null,
      },
    });

    this.interactionsService.trackSafely({
      userId,
      courseId: dto.courseId,
      type: InteractionType.RATE,
      metadata: { rating: dto.rating },
    });

    return rating;
  }
}
