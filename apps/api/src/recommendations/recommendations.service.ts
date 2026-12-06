import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CourseLevel } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { COURSE_INDEX_INCLUDE } from '../search/interfaces/course-search.interface';

export interface RecommendedCourseDto {
  courseId: string;
  title: string;
  slug: string;
  thumbnailUrl?: string | null;
  category: string;
  level: CourseLevel;
  skills: string[];
  price: number;
  rating: number;
  enrollmentCount: number;
  score: number;
  reason: string;
}

export interface RecommendationsFeedResponse {
  userId?: string | null;
  anchorCourseId?: string | null;
  strategy: string;
  dataSource: string;
  total: number;
  items: RecommendedCourseDto[];
}

export interface SkillGapCourseDto extends RecommendedCourseDto {
  missingSkills: string[];
  matchedWeakSkills: string[];
}

export interface SkillGapFeedResponse {
  userId: string;
  currentSkills: Record<string, number>;
  missingPlatformSkills: string[];
  dataSource: string;
  total: number;
  items: SkillGapCourseDto[];
}

@Injectable()
export class RecommendationsService {
  private readonly logger = new Logger(RecommendationsService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  private getRecommenderBaseUrl(): string {
    return (
      this.configService.get<string>('RECOMMENDER_URL') ??
      this.configService.get<string>('RECOMMENDER_SERVICE_URL') ??
      'http://localhost:8000'
    ).replace(/\/+$/, '');
  }

  async getHomeRecommendations(
    userId: string | null,
    limit = 12,
  ): Promise<RecommendationsFeedResponse> {
    const baseUrl = this.getRecommenderBaseUrl();
    const targetUrl = userId
      ? `${baseUrl}/recommend/for-user/${encodeURIComponent(userId)}?limit=${limit}`
      : `${baseUrl}/recommend/trending?limit=${limit}`;

    try {
      const response = await fetch(targetUrl, {
        signal: AbortSignal.timeout(2000),
      });
      if (response.ok) {
        const data = (await response.json()) as RecommendationsFeedResponse;
        if (Array.isArray(data.items) && data.items.length > 0) {
          return data;
        }
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Recommender unreachable';
      this.logger.warn(
        `FastAPI home recommendations failed (${message}); falling back to DB trending.`,
      );
    }

    return this.getTrendingFallback(limit, userId);
  }

  async getSimilarRecommendations(
    courseId: string,
    limit = 8,
  ): Promise<RecommendationsFeedResponse> {
    const baseUrl = this.getRecommenderBaseUrl();
    try {
      const response = await fetch(
        `${baseUrl}/recommend/similar/${encodeURIComponent(courseId)}?limit=${limit}`,
        { signal: AbortSignal.timeout(2000) },
      );
      if (response.ok) {
        const data = (await response.json()) as RecommendationsFeedResponse;
        if (Array.isArray(data.items) && data.items.length > 0) {
          return data;
        }
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Recommender unreachable';
      this.logger.warn(
        `FastAPI similar recommendations failed (${message}); falling back to DB trending.`,
      );
    }

    return this.getTrendingFallback(limit, null, courseId);
  }

  async getSkillGapRecommendations(
    userId: string,
    limit = 8,
  ): Promise<SkillGapFeedResponse> {
    const baseUrl = this.getRecommenderBaseUrl();
    try {
      const response = await fetch(
        `${baseUrl}/recommend/skill-gap/${encodeURIComponent(userId)}?limit=${limit}`,
        { signal: AbortSignal.timeout(2000) },
      );
      if (response.ok) {
        const data = (await response.json()) as SkillGapFeedResponse;
        if (Array.isArray(data.items) && data.items.length > 0) {
          return data;
        }
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Recommender unreachable';
      this.logger.warn(
        `FastAPI skill-gap recommendations failed (${message}); falling back to DB skill-gap.`,
      );
    }

    return this.getSkillGapFallback(userId, limit);
  }

  async refreshRecommender(): Promise<{
    status: string;
    refreshedAt: string;
  }> {
    const baseUrl = this.getRecommenderBaseUrl();
    try {
      const response = await fetch(`${baseUrl}/recommend/refresh`, {
        method: 'POST',
        signal: AbortSignal.timeout(5000),
      });
      if (response.ok) {
        return {
          status: 'refreshed',
          refreshedAt: new Date().toISOString(),
        };
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Recommender unreachable';
      this.logger.warn(`FastAPI refresh failed: ${message}`);
    }

    return {
      status: 'fallback_ready',
      refreshedAt: new Date().toISOString(),
    };
  }

  async getTrendingFallback(
    limit = 12,
    userId: string | null = null,
    excludeCourseId?: string,
  ): Promise<RecommendationsFeedResponse> {
    const courses = await this.prisma.course.findMany({
      where: {
        isPublished: true,
        ...(excludeCourseId ? { id: { not: excludeCourseId } } : {}),
      },
      include: COURSE_INDEX_INCLUDE,
      orderBy: [{ enrollments: { _count: 'desc' } }, { createdAt: 'desc' }],
      take: limit,
    });

    const items: RecommendedCourseDto[] = courses.map((c, idx) => {
      const ratingCount = c.ratings.length;
      const avgRating =
        ratingCount > 0
          ? Number(
              (
                c.ratings.reduce((sum, r) => sum + r.rating, 0) / ratingCount
              ).toFixed(2),
            )
          : 0;

      return {
        courseId: c.id,
        title: c.title,
        slug: c.slug,
        thumbnailUrl: c.thumbnailUrl,
        category: c.category.name,
        level: c.level,
        skills: c.skills.map((cs) => cs.skill.name),
        price: Number(c.price.toString()),
        rating: avgRating,
        enrollmentCount: c._count.enrollments,
        score: Number(Math.max(0.5, 1 - idx * 0.05).toFixed(2)),
        reason: excludeCourseId
          ? 'Popular course learners also explore'
          : 'Trending & top-enrolled on the platform',
      };
    });

    return {
      userId,
      anchorCourseId: excludeCourseId ?? null,
      strategy: 'nestjs_trending_fallback',
      dataSource: 'postgres_fallback',
      total: items.length,
      items,
    };
  }

  private async getSkillGapFallback(
    userId: string,
    limit: number,
  ): Promise<SkillGapFeedResponse> {
    const [userSkillRows, allSkills, trending] = await Promise.all([
      this.prisma.userSkill.findMany({
        where: { userId },
        include: { skill: { select: { name: true } } },
      }),
      this.prisma.skill.findMany({ select: { name: true } }),
      this.getTrendingFallback(limit, userId),
    ]);

    const currentSkills: Record<string, number> = {};
    for (const row of userSkillRows) {
      currentSkills[row.skill.name] = row.level;
    }

    const missingPlatformSkills = allSkills
      .map((s) => s.name)
      .filter((name) => !(name in currentSkills));

    const items: SkillGapCourseDto[] = trending.items.map((item) => {
      const missingSkills = item.skills.filter((s) => !(s in currentSkills));
      const matchedWeakSkills = item.skills.filter(
        (s) => s in currentSkills && currentSkills[s] < 70,
      );
      return {
        ...item,
        reason:
          missingSkills.length > 0
            ? `Builds missing skills: ${missingSkills.join(', ')}`
            : item.reason,
        missingSkills,
        matchedWeakSkills,
      };
    });

    return {
      userId,
      currentSkills,
      missingPlatformSkills,
      dataSource: 'postgres_fallback',
      total: items.length,
      items,
    };
  }
}
