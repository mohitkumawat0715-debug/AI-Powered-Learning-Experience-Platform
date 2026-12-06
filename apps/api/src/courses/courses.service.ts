import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { CourseLevel, Prisma, Role } from '@prisma/client';
import { SafeUser } from '../common/types/authenticated-user.type';
import { PrismaService } from '../prisma/prisma.service';
import {
  COURSE_INDEX_INCLUDE,
  CourseSearchDocument,
  CourseSearchResponse,
  CourseWithSearchRelations,
} from '../search/interfaces/course-search.interface';
import { MeilisearchService } from '../search/meilisearch.service';
import { CreateCourseDto } from './dto/create-course.dto';
import { ListCoursesDto } from './dto/list-courses.dto';
import { SearchCoursesDto } from './dto/search-courses.dto';
import { UpdateCourseDto } from './dto/update-course.dto';

export interface CourseResponse {
  id: string;
  title: string;
  slug: string;
  description: string;
  thumbnailUrl: string | null;
  price: number;
  level: CourseLevel;
  language: string;
  isPublished: boolean;
  instructor: {
    id: string;
    name: string;
    avatarUrl: string | null;
  };
  category: {
    id: string;
    name: string;
    slug: string;
  };
  skills: Array<{
    id: string;
    name: string;
    slug: string;
  }>;
  rating: number;
  ratingCount: number;
  enrollmentCount: number;
  lessonCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface PaginatedCoursesResponse {
  items: CourseResponse[];
  page: number;
  limit: number;
  totalHits: number;
  totalPages: number;
}

@Injectable()
export class CoursesService {
  private readonly logger = new Logger(CoursesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly meilisearchService: MeilisearchService,
  ) {}

  async create(
    dto: CreateCourseDto,
    instructorId: string,
  ): Promise<CourseResponse> {
    const category = await this.prisma.category.findUnique({
      where: { id: dto.categoryId },
      select: { id: true },
    });
    if (!category) {
      throw new BadRequestException('Invalid categoryId: category not found');
    }

    const uniqueSkillIds = dto.skillIds ? [...new Set(dto.skillIds)] : [];
    if (uniqueSkillIds.length > 0) {
      const foundSkills = await this.prisma.skill.count({
        where: { id: { in: uniqueSkillIds } },
      });
      if (foundSkills !== uniqueSkillIds.length) {
        throw new BadRequestException('One or more skillIds are invalid');
      }
    }

    const slug = dto.slug ? this.slugify(dto.slug) : this.slugify(dto.title);
    const existingSlug = await this.prisma.course.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (existingSlug) {
      throw new ConflictException(`Course with slug "${slug}" already exists`);
    }

    const course = await this.prisma.course.create({
      data: {
        title: dto.title.trim(),
        slug,
        description: dto.description.trim(),
        thumbnailUrl: dto.thumbnailUrl ?? null,
        price: new Prisma.Decimal(dto.price.toFixed(2)),
        level: dto.level ?? CourseLevel.BEGINNER,
        language: dto.language?.trim() ?? 'en',
        instructorId,
        categoryId: dto.categoryId,
        isPublished: dto.isPublished ?? false,
        skills:
          uniqueSkillIds.length > 0
            ? {
                create: uniqueSkillIds.map((skillId) => ({ skillId })),
              }
            : undefined,
      },
      include: COURSE_INDEX_INCLUDE,
    });

    await this.meilisearchService.indexCourse(course);
    return this.toCourseResponse(course);
  }

  async findAll(dto: ListCoursesDto): Promise<PaginatedCoursesResponse> {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 12;
    const skip = (page - 1) * limit;

    const where: Prisma.CourseWhereInput = {
      isPublished: true,
      ...(dto.level ? { level: dto.level } : {}),
      ...(dto.category
        ? {
            category: {
              OR: [
                { name: { equals: dto.category, mode: 'insensitive' } },
                { slug: { equals: dto.category, mode: 'insensitive' } },
              ],
            },
          }
        : {}),
    };

    const [courses, totalHits] = await Promise.all([
      this.prisma.course.findMany({
        where,
        include: COURSE_INDEX_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.course.count({ where }),
    ]);

    return {
      items: courses.map((course) => this.toCourseResponse(course)),
      page,
      limit,
      totalHits,
      totalPages: totalHits > 0 ? Math.ceil(totalHits / limit) : 0,
    };
  }

  async findOne(idOrSlug: string): Promise<CourseResponse> {
    const course = await this.prisma.course.findFirst({
      where: {
        OR: [{ id: idOrSlug }, { slug: idOrSlug }],
      },
      include: COURSE_INDEX_INCLUDE,
    });

    if (!course) {
      throw new NotFoundException(`Course "${idOrSlug}" not found`);
    }

    return this.toCourseResponse(course);
  }

  async update(
    id: string,
    dto: UpdateCourseDto,
    actor: SafeUser,
  ): Promise<CourseResponse> {
    const existing = await this.prisma.course.findUnique({
      where: { id },
      select: { id: true, instructorId: true, slug: true },
    });

    if (!existing) {
      throw new NotFoundException(`Course "${id}" not found`);
    }

    if (actor.role !== Role.ADMIN && existing.instructorId !== actor.id) {
      throw new ForbiddenException(
        'Only the course instructor or an admin can update this course',
      );
    }

    if (dto.categoryId) {
      const category = await this.prisma.category.findUnique({
        where: { id: dto.categoryId },
        select: { id: true },
      });
      if (!category) {
        throw new BadRequestException('Invalid categoryId: category not found');
      }
    }

    let normalizedSlug: string | undefined;
    if (dto.slug) {
      normalizedSlug = this.slugify(dto.slug);
      if (normalizedSlug !== existing.slug) {
        const slugOwner = await this.prisma.course.findUnique({
          where: { slug: normalizedSlug },
          select: { id: true },
        });
        if (slugOwner) {
          throw new ConflictException(
            `Course with slug "${normalizedSlug}" already exists`,
          );
        }
      }
    }

    const uniqueSkillIds =
      dto.skillIds !== undefined ? [...new Set(dto.skillIds)] : undefined;
    if (uniqueSkillIds && uniqueSkillIds.length > 0) {
      const foundSkills = await this.prisma.skill.count({
        where: { id: { in: uniqueSkillIds } },
      });
      if (foundSkills !== uniqueSkillIds.length) {
        throw new BadRequestException('One or more skillIds are invalid');
      }
    }

    const updated = await this.prisma.course.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(normalizedSlug !== undefined ? { slug: normalizedSlug } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description.trim() }
          : {}),
        ...(dto.thumbnailUrl !== undefined
          ? { thumbnailUrl: dto.thumbnailUrl }
          : {}),
        ...(dto.price !== undefined
          ? { price: new Prisma.Decimal(dto.price.toFixed(2)) }
          : {}),
        ...(dto.level !== undefined ? { level: dto.level } : {}),
        ...(dto.language !== undefined ? { language: dto.language.trim() } : {}),
        ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId } : {}),
        ...(dto.isPublished !== undefined
          ? { isPublished: dto.isPublished }
          : {}),
        ...(uniqueSkillIds !== undefined
          ? {
              skills: {
                deleteMany: {},
                create: uniqueSkillIds.map((skillId) => ({ skillId })),
              },
            }
          : {}),
      },
      include: COURSE_INDEX_INCLUDE,
    });

    await this.meilisearchService.indexCourse(updated);
    return this.toCourseResponse(updated);
  }

  async remove(id: string): Promise<{ deleted: true; id: string }> {
    const existing = await this.prisma.course.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException(`Course "${id}" not found`);
    }

    await this.prisma.course.delete({ where: { id } });
    await this.meilisearchService.deleteCourse(id);

    return { deleted: true, id };
  }

  async search(dto: SearchCoursesDto): Promise<CourseSearchResponse> {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 12;

    try {
      return await this.meilisearchService.searchCourses({
        q: dto.q,
        level: dto.level,
        category: dto.category,
        skills: dto.skills,
        language: dto.language,
        minPrice: dto.minPrice,
        maxPrice: dto.maxPrice,
        sort: dto.sort,
        page,
        limit,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unknown search error';
      this.logger.warn(
        `Meilisearch query failed, falling back to PostgreSQL ILIKE search: ${message}`,
      );
      return this.searchCoursesPrismaFallback(dto, page, limit);
    }
  }

  private async searchCoursesPrismaFallback(
    dto: SearchCoursesDto,
    page: number,
    limit: number,
  ): Promise<CourseSearchResponse> {
    const andConditions: Prisma.CourseWhereInput[] = [{ isPublished: true }];

    if (dto.q && dto.q.trim().length > 0) {
      const term = dto.q.trim();
      andConditions.push({
        OR: [
          { title: { contains: term, mode: 'insensitive' } },
          { description: { contains: term, mode: 'insensitive' } },
          { instructor: { name: { contains: term, mode: 'insensitive' } } },
          { category: { name: { contains: term, mode: 'insensitive' } } },
          {
            skills: {
              some: {
                skill: { name: { contains: term, mode: 'insensitive' } },
              },
            },
          },
        ],
      });
    }

    if (dto.level) {
      andConditions.push({ level: dto.level });
    }

    if (dto.category) {
      andConditions.push({
        category: {
          OR: [
            { name: { equals: dto.category, mode: 'insensitive' } },
            { slug: { equals: dto.category, mode: 'insensitive' } },
          ],
        },
      });
    }

    if (dto.language) {
      andConditions.push({
        language: { equals: dto.language, mode: 'insensitive' },
      });
    }

    if (dto.skills && dto.skills.length > 0) {
      andConditions.push({
        skills: {
          some: {
            skill: {
              OR: dto.skills.map((skill) => ({
                name: { equals: skill, mode: 'insensitive' as const },
              })),
            },
          },
        },
      });
    }

    if (dto.minPrice !== undefined || dto.maxPrice !== undefined) {
      andConditions.push({
        price: {
          ...(dto.minPrice !== undefined
            ? { gte: new Prisma.Decimal(dto.minPrice.toFixed(2)) }
            : {}),
          ...(dto.maxPrice !== undefined
            ? { lte: new Prisma.Decimal(dto.maxPrice.toFixed(2)) }
            : {}),
        },
      });
    }

    const where: Prisma.CourseWhereInput = { AND: andConditions };
    const matchedCourses = await this.prisma.course.findMany({
      where,
      include: COURSE_INDEX_INCLUDE,
    });

    const documents = matchedCourses.map((course) =>
      this.meilisearchService.toSearchDocument(course),
    );

    const sortedDocuments = this.sortDocumentsInMemory(documents, dto.sort);
    const totalHits = sortedDocuments.length;
    const totalPages = totalHits > 0 ? Math.ceil(totalHits / limit) : 0;
    const offset = (page - 1) * limit;
    const pagedItems = sortedDocuments.slice(offset, offset + limit);

    return {
      items: pagedItems,
      page,
      limit,
      totalHits,
      totalPages,
      engine: 'prisma_fallback',
    };
  }

  private sortDocumentsInMemory(
    docs: CourseSearchDocument[],
    sort?: string,
  ): CourseSearchDocument[] {
    const copy = [...docs];
    switch (sort) {
      case 'price:asc':
        return copy.sort((a, b) => a.price - b.price);
      case 'price:desc':
        return copy.sort((a, b) => b.price - a.price);
      case 'rating:asc':
        return copy.sort((a, b) => a.rating - b.rating);
      case 'rating:desc':
        return copy.sort((a, b) => b.rating - a.rating);
      case 'enrollmentCount:asc':
        return copy.sort((a, b) => a.enrollmentCount - b.enrollmentCount);
      case 'enrollmentCount:desc':
      case 'popular':
        return copy.sort((a, b) => b.enrollmentCount - a.enrollmentCount);
      case 'createdAt:asc':
        return copy.sort((a, b) => a.createdAt - b.createdAt);
      case 'createdAt:desc':
      case 'newest':
      default:
        return copy.sort((a, b) => b.createdAt - a.createdAt);
    }
  }

  private toCourseResponse(course: CourseWithSearchRelations): CourseResponse {
    const ratingCount = course.ratings.length;
    const avgRating =
      ratingCount > 0
        ? Number(
            (
              course.ratings.reduce((sum, r) => sum + r.rating, 0) / ratingCount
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
      isPublished: course.isPublished,
      instructor: course.instructor,
      category: course.category,
      skills: course.skills.map((cs) => cs.skill),
      rating: avgRating,
      ratingCount: course._count.ratings,
      enrollmentCount: course._count.enrollments,
      lessonCount: course._count.lessons,
      createdAt: course.createdAt,
      updatedAt: course.updatedAt,
    };
  }

  private slugify(input: string): string {
    return input
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }
}
