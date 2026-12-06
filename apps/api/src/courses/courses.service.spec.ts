import { Test, TestingModule } from '@nestjs/testing';
import { CourseLevel, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CourseSearchResponse } from '../search/interfaces/course-search.interface';
import { MeilisearchService } from '../search/meilisearch.service';
import { CoursesService } from './courses.service';

describe('CoursesService.search', () => {
  let service: CoursesService;
  let prismaMock: { course: { findMany: jest.Mock } };
  let meiliMock: {
    searchCourses: jest.Mock;
    toSearchDocument: jest.Mock;
    indexCourse: jest.Mock;
    deleteCourse: jest.Mock;
  };

  beforeEach(async () => {
    prismaMock = {
      course: {
        findMany: jest.fn(),
      },
    };

    meiliMock = {
      searchCourses: jest.fn(),
      toSearchDocument: jest.fn(),
      indexCourse: jest.fn(),
      deleteCourse: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CoursesService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: MeilisearchService, useValue: meiliMock },
      ],
    }).compile();

    service = module.get<CoursesService>(CoursesService);
  });

  it('returns Meilisearch hits when Meilisearch is healthy', async () => {
    const mockResponse: CourseSearchResponse = {
      items: [
        {
          id: 'c-1',
          title: 'Python Foundations',
          slug: 'python-foundations',
          description: 'Learn Python',
          thumbnailUrl: null,
          price: 0,
          level: CourseLevel.BEGINNER,
          language: 'en',
          category: 'Data Science',
          categoryName: 'Data Science',
          categorySlug: 'data-science',
          skills: ['Python'],
          instructorId: 'inst-1',
          instructorName: 'Dr. Chen',
          rating: 4.8,
          enrollmentCount: 200,
          isPublished: true,
          createdAt: Date.now(),
        },
      ],
      page: 1,
      limit: 12,
      totalHits: 1,
      totalPages: 1,
      engine: 'meilisearch',
    };

    meiliMock.searchCourses.mockResolvedValue(mockResponse);

    const result = await service.search({ q: 'python', page: 1, limit: 12 });
    expect(result.engine).toBe('meilisearch');
    expect(result.totalHits).toBe(1);
    expect(prismaMock.course.findMany).not.toHaveBeenCalled();
  });

  it('falls back to Prisma ILIKE search when Meilisearch is down', async () => {
    meiliMock.searchCourses.mockRejectedValue(new Error('Meilisearch down'));

    const createdAt = new Date();
    prismaMock.course.findMany.mockResolvedValue([
      {
        id: 'c-2',
        title: 'Python Backend with FastAPI',
        slug: 'python-fastapi',
        description: 'Async Python APIs',
        thumbnailUrl: null,
        price: new Prisma.Decimal('49.99'),
        level: CourseLevel.INTERMEDIATE,
        language: 'en',
        isPublished: true,
        createdAt,
        updatedAt: createdAt,
        instructor: { id: 'inst-1', name: 'Dr. Chen', avatarUrl: null },
        category: { id: 'cat-1', name: 'Data Science', slug: 'data-science' },
        skills: [{ skill: { id: 's-1', name: 'Python', slug: 'python' } }],
        ratings: [{ rating: 5 }],
        _count: { enrollments: 45, lessons: 8, ratings: 1 },
      },
    ]);

    meiliMock.toSearchDocument.mockReturnValue({
      id: 'c-2',
      title: 'Python Backend with FastAPI',
      slug: 'python-fastapi',
      description: 'Async Python APIs',
      thumbnailUrl: null,
      price: 49.99,
      level: CourseLevel.INTERMEDIATE,
      language: 'en',
      category: 'Data Science',
      categoryName: 'Data Science',
      categorySlug: 'data-science',
      skills: ['Python'],
      instructorId: 'inst-1',
      instructorName: 'Dr. Chen',
      rating: 5,
      enrollmentCount: 45,
      isPublished: true,
      createdAt: createdAt.getTime(),
    });

    const result = await service.search({ q: 'python', page: 1, limit: 12 });
    expect(result.engine).toBe('prisma_fallback');
    expect(result.items).toHaveLength(1);
    expect(result.items[0].title).toContain('Python');
  });
});
