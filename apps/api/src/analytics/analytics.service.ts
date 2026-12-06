import { Injectable } from '@nestjs/common';
import { EnrollmentStatus, InteractionType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface AdminAnalyticsResponse {
  kpis: {
    totalUsers: number;
    totalCourses: number;
    totalEnrollments: number;
    completionRatePercent: number;
    avgRating: number;
    activeUsersLast7Days: number;
  };
  charts: {
    enrollmentsPerDay: Array<{ date: string; count: number }>;
    top5CoursesByEnrolls: Array<{
      courseId: string;
      title: string;
      enrollments: number;
    }>;
    categoryDistribution: Array<{ category: string; count: number }>;
    recommendationCtr: {
      views: number;
      clicks: number;
      ctrPercent: number;
    };
  };
  recentInteractions: Array<{
    id: string;
    type: InteractionType;
    userName: string;
    userEmail: string;
    courseTitle: string | null;
    createdAt: string;
  }>;
}

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async getAdminAnalytics(): Promise<AdminAnalyticsResponse> {
    const now = new Date();
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const [
      totalUsers,
      totalCourses,
      totalEnrollments,
      completedEnrollments,
      ratingAgg,
      activeUserRows,
      recentEnrollmentRows,
      topCourses,
      categories,
      recViews,
      recClicks,
      recentInteractionRows,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.course.count(),
      this.prisma.enrollment.count(),
      this.prisma.enrollment.count({
        where: { status: EnrollmentStatus.COMPLETED },
      }),
      this.prisma.rating.aggregate({ _avg: { rating: true } }),
      this.prisma.interaction.findMany({
        where: { createdAt: { gte: sevenDaysAgo } },
        distinct: ['userId'],
        select: { userId: true },
      }),
      this.prisma.enrollment.findMany({
        where: { enrolledAt: { gte: thirtyDaysAgo } },
        select: { enrolledAt: true },
      }),
      this.prisma.course.findMany({
        orderBy: { enrollments: { _count: 'desc' } },
        take: 5,
        select: {
          id: true,
          title: true,
          _count: { select: { enrollments: true } },
        },
      }),
      this.prisma.category.findMany({
        select: {
          name: true,
          _count: { select: { courses: true } },
        },
      }),
      this.prisma.interaction.count({
        where: { type: InteractionType.VIEW },
      }),
      this.prisma.interaction.count({
        where: { type: InteractionType.CLICK },
      }),
      this.prisma.interaction.findMany({
        orderBy: { createdAt: 'desc' },
        take: 20,
        include: {
          user: { select: { name: true, email: true } },
          course: { select: { title: true } },
        },
      }),
    ]);

    const completionRatePercent =
      totalEnrollments > 0
        ? Number(((completedEnrollments / totalEnrollments) * 100).toFixed(1))
        : 0;
    const avgRating =
      ratingAgg._avg.rating !== null
        ? Number(ratingAgg._avg.rating.toFixed(2))
        : 0;

    // Build continuous 30-day enrollment timeline
    const dayCounts = new Map<string, number>();
    for (let i = 29; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      dayCounts.set(d.toISOString().slice(0, 10), 0);
    }
    for (const row of recentEnrollmentRows) {
      const key = row.enrolledAt.toISOString().slice(0, 10);
      if (dayCounts.has(key)) {
        dayCounts.set(key, (dayCounts.get(key) ?? 0) + 1);
      }
    }

    const enrollmentsPerDay = Array.from(dayCounts.entries()).map(
      ([date, count]) => ({ date, count }),
    );

    const ctrPercent =
      recViews > 0 ? Number(((recClicks / recViews) * 100).toFixed(2)) : 0;

    return {
      kpis: {
        totalUsers,
        totalCourses,
        totalEnrollments,
        completionRatePercent,
        avgRating,
        activeUsersLast7Days: activeUserRows.length,
      },
      charts: {
        enrollmentsPerDay,
        top5CoursesByEnrolls: topCourses.map((c) => ({
          courseId: c.id,
          title: c.title,
          enrollments: c._count.enrollments,
        })),
        categoryDistribution: categories.map((cat) => ({
          category: cat.name,
          count: cat._count.courses,
        })),
        recommendationCtr: {
          views: recViews,
          clicks: recClicks,
          ctrPercent,
        },
      },
      recentInteractions: recentInteractionRows.map((row) => ({
        id: row.id,
        type: row.type,
        userName: row.user.name,
        userEmail: row.user.email,
        courseTitle: row.course?.title ?? null,
        createdAt: row.createdAt.toISOString(),
      })),
    };
  }
}
