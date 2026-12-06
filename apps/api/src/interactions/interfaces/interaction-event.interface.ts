import { InteractionType } from '@prisma/client';

export interface QueuedInteractionEvent {
  userId: string;
  courseId: string;
  lessonId: string | null;
  type: InteractionType;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface TrackedInteractionResponse {
  id: string | null;
  userId: string;
  courseId: string;
  lessonId: string | null;
  type: InteractionType;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
  delivery: 'redis_queue' | 'direct_db_fallback';
}

export interface CourseInteractionStats {
  courseId: string;
  totalViews: number;
  totalEnrolls: number;
  totalCompletes: number;
  avgRating: number;
}
