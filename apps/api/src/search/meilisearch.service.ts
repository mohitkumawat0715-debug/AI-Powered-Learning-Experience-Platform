import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MeiliSearch } from 'meilisearch';
import { PrismaService } from '../prisma/prisma.service';
import {
  COURSE_INDEX_INCLUDE,
  CourseSearchDocument,
  CourseSearchHit,
  CourseSearchQuery,
  CourseSearchResponse,
  CourseWithSearchRelations,
  ReindexResult,
} from './interfaces/course-search.interface';

const COURSES_INDEX = 'courses';

const ALLOWED_SORT_MAP: Record<string, string> = {
  'rating:desc': 'rating:desc',
  'rating:asc': 'rating:asc',
  'price:asc': 'price:asc',
  'price:desc': 'price:desc',
  'createdAt:desc': 'createdAt:desc',
  'createdAt:asc': 'createdAt:asc',
  'enrollmentCount:desc': 'enrollmentCount:desc',
  'enrollmentCount:asc': 'enrollmentCount:asc',
  newest: 'createdAt:desc',
  popular: 'enrollmentCount:desc',
};

@Injectable()
export class MeilisearchService implements OnModuleInit {
  private readonly logger = new Logger(MeilisearchService.name);
  private readonly client: MeiliSearch;

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    const host =
      this.configService.get<string>('MEILISEARCH_HOST') ??
      'http://localhost:7700';
    const apiKey = this.configService.get<string>('MEILISEARCH_API_KEY');

    this.client = new MeiliSearch({
      host,
      apiKey,
    });
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.configureIndexSettings();
      this.logger.log(`Meilisearch index "${COURSES_INDEX}" configured`);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unknown Meilisearch error';
      this.logger.warn(
        `Meilisearch unavailable on startup (search will fallback to PostgreSQL): ${message}`,
      );
    }
  }

  async configureIndexSettings(): Promise<void> {
    const index = this.client.index<CourseSearchDocument>(COURSES_INDEX);
    await index.updateSettings({
      searchableAttributes: [
        'title',
        'description',
        'instructorName',
        'categoryName',
        'skills',
      ],
      filterableAttributes: [
        'level',
        'category',
        'skills',
        'price',
        'language',
        'isPublished',
      ],
      sortableAttributes: ['price', 'rating', 'createdAt', 'enrollmentCount'],
      typoTolerance: {
        enabled: true,
      },
    });
  }

  toSearchDocument(course: CourseWithSearchRelations): CourseSearchDocument {
    const ratingCount = course.ratings.length;
    const avgRating =
      ratingCount > 0
        ? Number(
            (
              course.ratings.reduce((sum, item) => sum + item.rating, 0) /
              ratingCount
            ).toFixed(2),
          )
        : 0;

    return {
      id: course.id,
      title: course.title,
      slug: course.slug,
      description: course.description,
      thumbnailUrl: course.thumbnailUrl,
      price: Number(course.price.toString()),
      level: course.level,
      language: course.language,
      category: course.category.name,
      categoryName: course.category.name,
      categorySlug: course.category.slug,
      skills: course.skills.map((cs) => cs.skill.name),
      instructorId: course.instructor.id,
      instructorName: course.instructor.name,
      rating: avgRating,
      enrollmentCount: course._count.enrollments,
      isPublished: course.isPublished,
      createdAt: course.createdAt.getTime(),
    };
  }

  async indexCourse(course: CourseWithSearchRelations): Promise<void> {
    if (!course.isPublished) {
      await this.deleteCourse(course.id);
      return;
    }

    try {
      const index = this.client.index<CourseSearchDocument>(COURSES_INDEX);
      const doc = this.toSearchDocument(course);
      await index.addDocuments([doc], { primaryKey: 'id' });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unknown indexing error';
      this.logger.warn(
        `Failed to index course "${course.id}" in Meilisearch: ${message}`,
      );
    }
  }

  async deleteCourse(courseId: string): Promise<void> {
    try {
      const index = this.client.index<CourseSearchDocument>(COURSES_INDEX);
      await index.deleteDocument(courseId);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unknown delete error';
      this.logger.warn(
        `Failed to delete course "${courseId}" from Meilisearch: ${message}`,
      );
    }
  }

  async syncAllCourses(): Promise<ReindexResult> {
    await this.configureIndexSettings();

    const publishedCourses = await this.prisma.course.findMany({
      where: { isPublished: true },
      include: COURSE_INDEX_INCLUDE,
    });

    const documents = publishedCourses.map((course) =>
      this.toSearchDocument(course),
    );

    const index = this.client.index<CourseSearchDocument>(COURSES_INDEX);
    await index.deleteAllDocuments();

    if (documents.length === 0) {
      return {
        indexedCount: 0,
        indexName: COURSES_INDEX,
        taskUid: null,
      };
    }

    const task = await index.addDocuments(documents, { primaryKey: 'id' });
    return {
      indexedCount: documents.length,
      indexName: COURSES_INDEX,
      taskUid: task.taskUid,
    };
  }

  async searchCourses(
    query: CourseSearchQuery,
  ): Promise<CourseSearchResponse> {
    const index = this.client.index<CourseSearchDocument>(COURSES_INDEX);
    const filter = this.buildFilters(query);
    const sort = this.resolveSort(query.sort);

    const result = await index.search(query.q ?? '', {
      filter,
      sort,
      page: query.page,
      hitsPerPage: query.limit,
      attributesToHighlight: [
        'title',
        'description',
        'instructorName',
        'categoryName',
        'skills',
      ],
      highlightPreTag: '<mark>',
      highlightPostTag: '</mark>',
    });

    const totalHits = result.totalHits ?? 0;
    const totalPages =
      result.totalPages ??
      (totalHits > 0 ? Math.ceil(totalHits / query.limit) : 0);

    const items: CourseSearchHit[] = result.hits.map((hit) => {
      const { _formatted, ...doc } = hit;
      const highlighted = _formatted
        ? {
            title:
              typeof _formatted.title === 'string'
                ? _formatted.title
                : undefined,
            description:
              typeof _formatted.description === 'string'
                ? _formatted.description
                : undefined,
            instructorName:
              typeof _formatted.instructorName === 'string'
                ? _formatted.instructorName
                : undefined,
            categoryName:
              typeof _formatted.categoryName === 'string'
                ? _formatted.categoryName
                : undefined,
            skills: Array.isArray(_formatted.skills)
              ? _formatted.skills.filter(
                  (s): s is string => typeof s === 'string',
                )
              : undefined,
          }
        : undefined;

      return {
        ...doc,
        highlighted,
      };
    });

    return {
      items,
      page: query.page,
      limit: query.limit,
      totalHits,
      totalPages,
      engine: 'meilisearch',
    };
  }

  private buildFilters(query: CourseSearchQuery): string[] {
    const filters: string[] = ['isPublished = true'];

    if (query.level) {
      filters.push(`level = "${this.escapeFilterValue(query.level)}"`);
    }

    if (query.category) {
      filters.push(`category = "${this.escapeFilterValue(query.category)}"`);
    }

    if (query.language) {
      filters.push(`language = "${this.escapeFilterValue(query.language)}"`);
    }

    if (query.skills && query.skills.length > 0) {
      const skillClauses = query.skills.map(
        (skill) => `skills = "${this.escapeFilterValue(skill)}"`,
      );
      filters.push(`(${skillClauses.join(' OR ')})`);
    }

    if (query.minPrice !== undefined) {
      filters.push(`price >= ${query.minPrice}`);
    }

    if (query.maxPrice !== undefined) {
      filters.push(`price <= ${query.maxPrice}`);
    }

    return filters;
  }

  private resolveSort(sortParam?: string): string[] | undefined {
    if (!sortParam) {
      return undefined;
    }
    const mapped = ALLOWED_SORT_MAP[sortParam.trim()];
    return mapped ? [mapped] : undefined;
  }

  private escapeFilterValue(value: string): string {
    return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  }
}
