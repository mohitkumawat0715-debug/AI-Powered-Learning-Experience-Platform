import { Injectable, Logger } from '@nestjs/common';
import { InteractionType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { TrackInteractionDto } from './dto/track-interaction.dto';
import {
  CourseInteractionStats,
  QueuedInteractionEvent,
  TrackedInteractionResponse,
} from './interfaces/interaction-event.interface';
import { InteractionsProcessor } from './interactions.processor';

export interface InternalTrackPayload {
  userId: string;
  courseId: string;
  lessonId?: string;
  type: InteractionType;
  metadata?: Record<string, unknown>;
}

@Injectable()
export class InteractionsService {
  private readonly logger = new Logger(InteractionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly processor: InteractionsProcessor,
  ) {}

  async track(
    userId: string,
    dto: TrackInteractionDto,
  ): Promise<TrackedInteractionResponse> {
    return this.enqueueOrPersist({
      userId,
      courseId: dto.courseId,
      lessonId: dto.lessonId,
      type: dto.type,
      metadata: dto.metadata,
    });
  }

  /**
   * Non-blocking, fault-tolerant tracking helper used by internal controllers
   * (GET /courses/:id, POST /enrollments, PATCH /progress, POST /ratings).
   * Never throws or delays the main request path.
   */
  trackSafely(payload: InternalTrackPayload): void {
    void this.enqueueOrPersist(payload).catch((error: unknown) => {
      const message =
        error instanceof Error ? error.message : 'Unknown tracking error';
      this.logger.warn(
        `Non-blocking auto-track (${payload.type}) failed for course "${payload.courseId}": ${message}`,
      );
    });
  }

  async getMyHistory(userId: string, limit: number) {
    return this.prisma.interaction.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: {
        id: true,
        courseId: true,
        lessonId: true,
        type: true,
        metadata: true,
        createdAt: true,
        course: {
          select: {
            id: true,
            title: true,
            slug: true,
          },
        },
      },
    });
  }

  async getCourseStats(courseId: string): Promise<CourseInteractionStats> {
    const [totalViews, totalEnrolls, totalCompletes, ratingAgg] =
      await Promise.all([
        this.prisma.interaction.count({
          where: { courseId, type: InteractionType.VIEW },
        }),
        this.prisma.interaction.count({
          where: { courseId, type: InteractionType.ENROLL },
        }),
        this.prisma.interaction.count({
          where: {
            courseId,
            type: {
              in: [InteractionType.COMPLETE, InteractionType.COMPLETE_LESSON],
            },
          },
        }),
        this.prisma.rating.aggregate({
          where: { courseId },
          _avg: { rating: true },
        }),
      ]);

    return {
      courseId,
      totalViews,
      totalEnrolls,
      totalCompletes,
      avgRating:
        ratingAgg._avg.rating !== null
          ? Number(ratingAgg._avg.rating.toFixed(2))
          : 0,
    };
  }

  private async enqueueOrPersist(
    payload: InternalTrackPayload,
  ): Promise<TrackedInteractionResponse> {
    const now = new Date();
    const event: QueuedInteractionEvent = {
      userId: payload.userId,
      courseId: payload.courseId,
      lessonId: payload.lessonId ?? null,
      type: payload.type,
      metadata: payload.metadata ?? null,
      createdAt: now.toISOString(),
    };

    const queued = await this.processor.enqueue(event);
    if (queued) {
      return {
        id: null,
        userId: event.userId,
        courseId: event.courseId,
        lessonId: event.lessonId,
        type: event.type,
        metadata: event.metadata,
        createdAt: now,
        delivery: 'redis_queue',
      };
    }

    // Fallback: direct PostgreSQL write when Redis is unavailable
    const saved = await this.prisma.interaction.create({
      data: {
        userId: event.userId,
        courseId: event.courseId,
        lessonId: event.lessonId,
        type: event.type,
        metadata: event.metadata
          ? (event.metadata as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        createdAt: now,
      },
    });

    return {
      id: saved.id,
      userId: saved.userId,
      courseId: saved.courseId ?? event.courseId,
      lessonId: saved.lessonId,
      type: saved.type,
      metadata: (saved.metadata as Record<string, unknown> | null) ?? null,
      createdAt: saved.createdAt,
      delivery: 'direct_db_fallback',
    };
  }
}
