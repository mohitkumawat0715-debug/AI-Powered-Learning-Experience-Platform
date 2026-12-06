import { InteractionType } from '@prisma/client';
import {
  IsIn,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
} from 'class-validator';

export const TRACKABLE_INTERACTION_TYPES = [
  InteractionType.VIEW,
  InteractionType.CLICK,
  InteractionType.WISHLIST,
  InteractionType.ENROLL,
  InteractionType.START_LESSON,
  InteractionType.COMPLETE_LESSON,
  InteractionType.RATE,
  InteractionType.DISLIKE,
] as const;

export type TrackableInteractionType =
  (typeof TRACKABLE_INTERACTION_TYPES)[number];

export class TrackInteractionDto {
  @IsString()
  @IsNotEmpty()
  courseId: string;

  @IsOptional()
  @IsString()
  lessonId?: string;

  @IsIn(TRACKABLE_INTERACTION_TYPES, {
    message:
      'type must be one of VIEW, CLICK, WISHLIST, ENROLL, START_LESSON, COMPLETE_LESSON, RATE, DISLIKE',
  })
  type: TrackableInteractionType;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}
