import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { LessonContentType, Role } from '@prisma/client';
import { SafeUser } from '../common/types/authenticated-user.type';
import { PrismaService } from '../prisma/prisma.service';
import { CreateLessonDto } from './dto/create-lesson.dto';
import { UpdateLessonDto } from './dto/update-lesson.dto';

export interface LessonListItem {
  id: string;
  courseId: string;
  title: string;
  contentType: LessonContentType;
  videoUrl: string | null;
  content: string | null;
  duration: number;
  order: number;
  isPreview: boolean;
  isLocked: boolean;
  hasQuiz: boolean;
  isCompleted: boolean;
  watchedSeconds: number;
}

@Injectable()
export class LessonsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(courseId: string, dto: CreateLessonDto, actor: SafeUser) {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true, instructorId: true },
    });

    if (!course) {
      throw new NotFoundException(`Course "${courseId}" not found`);
    }

    if (actor.role !== Role.ADMIN && course.instructorId !== actor.id) {
      throw new ForbiddenException(
        'Only the course instructor or an admin can add lessons',
      );
    }

    const existingOrder = await this.prisma.lesson.findUnique({
      where: { courseId_order: { courseId, order: dto.order } },
      select: { id: true },
    });
    if (existingOrder) {
      throw new ConflictException(
        `A lesson with order ${dto.order} already exists in this course`,
      );
    }

    return this.prisma.lesson.create({
      data: {
        courseId,
        title: dto.title.trim(),
        contentType: dto.contentType,
        videoUrl: dto.videoUrl ?? null,
        content: dto.content ?? null,
        duration: dto.duration ?? 0,
        order: dto.order,
        isPreview: dto.isPreview ?? false,
      },
    });
  }

  async findByCourse(
    courseId: string,
    user: SafeUser | null,
  ): Promise<LessonListItem[]> {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true, instructorId: true },
    });

    if (!course) {
      throw new NotFoundException(`Course "${courseId}" not found`);
    }

    let isEnrolled = false;
    const progressMap = new Map<
      string,
      { isCompleted: boolean; watchedSeconds: number }
    >();

    if (user) {
      if (user.role === Role.ADMIN || course.instructorId === user.id) {
        isEnrolled = true;
      } else {
        const enrollment = await this.prisma.enrollment.findUnique({
          where: { userId_courseId: { userId: user.id, courseId } },
          select: { id: true },
        });
        isEnrolled = Boolean(enrollment);
      }

      const progressRows = await this.prisma.lessonProgress.findMany({
        where: { userId: user.id, lesson: { courseId } },
        select: { lessonId: true, isCompleted: true, watchedSeconds: true },
      });
      for (const row of progressRows) {
        progressMap.set(row.lessonId, {
          isCompleted: row.isCompleted,
          watchedSeconds: row.watchedSeconds,
        });
      }
    }

    const lessons = await this.prisma.lesson.findMany({
      where: { courseId },
      orderBy: { order: 'asc' },
      include: {
        quiz: { select: { id: true } },
      },
    });

    return lessons.map((lesson) => {
      const canAccess = isEnrolled || lesson.isPreview;
      const prog = progressMap.get(lesson.id);

      return {
        id: lesson.id,
        courseId: lesson.courseId,
        title: lesson.title,
        contentType: lesson.contentType,
        videoUrl: canAccess ? lesson.videoUrl : null,
        content: canAccess ? lesson.content : null,
        duration: lesson.duration,
        order: lesson.order,
        isPreview: lesson.isPreview,
        isLocked: !canAccess,
        hasQuiz: Boolean(lesson.quiz),
        isCompleted: prog?.isCompleted ?? false,
        watchedSeconds: prog?.watchedSeconds ?? 0,
      };
    });
  }

  async update(id: string, dto: UpdateLessonDto, actor: SafeUser) {
    const existing = await this.prisma.lesson.findUnique({
      where: { id },
      include: { course: { select: { instructorId: true } } },
    });

    if (!existing) {
      throw new NotFoundException(`Lesson "${id}" not found`);
    }

    if (actor.role !== Role.ADMIN && existing.course.instructorId !== actor.id) {
      throw new ForbiddenException(
        'Only the course instructor can update this lesson',
      );
    }

    return this.prisma.lesson.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.contentType !== undefined
          ? { contentType: dto.contentType }
          : {}),
        ...(dto.videoUrl !== undefined ? { videoUrl: dto.videoUrl } : {}),
        ...(dto.content !== undefined ? { content: dto.content } : {}),
        ...(dto.duration !== undefined ? { duration: dto.duration } : {}),
        ...(dto.order !== undefined ? { order: dto.order } : {}),
        ...(dto.isPreview !== undefined ? { isPreview: dto.isPreview } : {}),
      },
    });
  }

  async remove(id: string, actor: SafeUser): Promise<{ deleted: true; id: string }> {
    const existing = await this.prisma.lesson.findUnique({
      where: { id },
      include: { course: { select: { instructorId: true } } },
    });

    if (!existing) {
      throw new NotFoundException(`Lesson "${id}" not found`);
    }

    if (actor.role !== Role.ADMIN && existing.course.instructorId !== actor.id) {
      throw new ForbiddenException(
        'Only the course instructor can delete this lesson',
      );
    }

    await this.prisma.lesson.delete({ where: { id } });
    return { deleted: true, id };
  }
}
