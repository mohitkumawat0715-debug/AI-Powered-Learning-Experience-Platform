import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Certificate,
  EnrollmentStatus,
  InteractionType,
} from '@prisma/client';
import { InteractionsService } from '../interactions/interactions.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateEnrollmentDto } from './dto/create-enrollment.dto';

export interface EnrollmentCheckResponse {
  isEnrolled: boolean;
  status: EnrollmentStatus | null;
  certificateUrl: string | null;
}

@Injectable()
export class EnrollmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly interactionsService: InteractionsService,
  ) {}

  async enroll(userId: string, dto: CreateEnrollmentDto) {
    const course = await this.prisma.course.findUnique({
      where: { id: dto.courseId },
      select: { id: true },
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
      data: {
        userId,
        courseId: dto.courseId,
        status: EnrollmentStatus.ACTIVE,
      },
      include: {
        course: {
          select: {
            id: true,
            title: true,
            slug: true,
            thumbnailUrl: true,
            level: true,
          },
        },
      },
    });

    this.interactionsService.trackSafely({
      userId,
      courseId: dto.courseId,
      type: InteractionType.ENROLL,
      metadata: { enrollmentId: enrollment.id },
    });

    return enrollment;
  }

  async getMyEnrollments(userId: string) {
    const enrollments = await this.prisma.enrollment.findMany({
      where: { userId },
      orderBy: { enrolledAt: 'desc' },
      include: {
        course: {
          include: {
            instructor: { select: { id: true, name: true, avatarUrl: true } },
            category: { select: { id: true, name: true, slug: true } },
            _count: { select: { lessons: true } },
          },
        },
        lessonProgress: {
          where: { isCompleted: true },
          select: { lessonId: true },
        },
      },
    });

    const certificates = await this.prisma.certificate.findMany({
      where: { userId },
    });
    const certByCourse = new Map(certificates.map((c) => [c.courseId, c]));

    return enrollments.map((enrollment) => {
      const totalLessons = enrollment.course._count.lessons;
      const completedLessons = enrollment.lessonProgress.length;
      const percent =
        totalLessons > 0
          ? Math.min(100, Math.round((completedLessons / totalLessons) * 100))
          : 0;
      const cert = certByCourse.get(enrollment.courseId) ?? null;

      return {
        id: enrollment.id,
        courseId: enrollment.courseId,
        status: enrollment.status,
        enrolledAt: enrollment.enrolledAt,
        totalLessons,
        completedLessons,
        percent,
        certificateUrl: cert?.certificateUrl ?? null,
        course: {
          id: enrollment.course.id,
          title: enrollment.course.title,
          slug: enrollment.course.slug,
          thumbnailUrl: enrollment.course.thumbnailUrl,
          level: enrollment.course.level,
          price: Number(enrollment.course.price.toString()),
          instructor: enrollment.course.instructor,
          category: enrollment.course.category,
        },
      };
    });
  }

  async checkEnrollment(
    userId: string,
    courseId: string,
  ): Promise<EnrollmentCheckResponse> {
    const [enrollment, certificate] = await Promise.all([
      this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId, courseId } },
        select: { status: true },
      }),
      this.prisma.certificate.findUnique({
        where: { userId_courseId: { userId, courseId } },
        select: { certificateUrl: true },
      }),
    ]);

    return {
      isEnrolled: Boolean(enrollment),
      status: enrollment?.status ?? null,
      certificateUrl: certificate?.certificateUrl ?? null,
    };
  }

  /**
   * When a student reaches 100% completion on a course:
   * 1. Auto-updates Enrollment status -> COMPLETED
   * 2. Creates (or retrieves) a verifiable Certificate record
   * 3. Fires a non-blocking COMPLETE Interaction
   */
  async markCourseCompletedIfReady(
    userId: string,
    courseId: string,
  ): Promise<Certificate | null> {
    const [totalLessons, completedLessons] = await Promise.all([
      this.prisma.lesson.count({ where: { courseId } }),
      this.prisma.lessonProgress.count({
        where: {
          userId,
          isCompleted: true,
          lesson: { courseId },
        },
      }),
    ]);

    if (totalLessons === 0 || completedLessons < totalLessons) {
      return null;
    }

    const enrollment = await this.prisma.enrollment.findUnique({
      where: { userId_courseId: { userId, courseId } },
      select: { id: true, status: true },
    });

    if (!enrollment) {
      return null;
    }

    const wasAlreadyCompleted = enrollment.status === EnrollmentStatus.COMPLETED;

    if (!wasAlreadyCompleted) {
      await this.prisma.enrollment.update({
        where: { id: enrollment.id },
        data: { status: EnrollmentStatus.COMPLETED },
      });
    }

    const certCode = `CERT-${courseId.slice(-6).toUpperCase()}-${userId.slice(-6).toUpperCase()}`;
    const certificate = await this.prisma.certificate.upsert({
      where: { userId_courseId: { userId, courseId } },
      update: {},
      create: {
        userId,
        courseId,
        certificateUrl: `/certificates/${certCode}.pdf`,
      },
    });

    if (!wasAlreadyCompleted) {
      this.interactionsService.trackSafely({
        userId,
        courseId,
        type: InteractionType.COMPLETE,
        metadata: {
          certificateId: certificate.id,
          certificateUrl: certificate.certificateUrl,
        },
      });
    }

    return certificate;
  }
}
