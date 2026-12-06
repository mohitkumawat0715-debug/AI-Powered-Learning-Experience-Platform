import { CourseLevel, Prisma } from '@prisma/client';

export const COURSE_INDEX_INCLUDE = {
  instructor: {
    select: {
      id: true,
      name: true,
      avatarUrl: true,
    },
  },
  category: {
    select: {
      id: true,
      name: true,
      slug: true,
    },
  },
  skills: {
    include: {
      skill: {
        select: {
          id: true,
          name: true,
          slug: true,
        },
      },
    },
  },
  ratings: {
    select: {
      rating: true,
    },
  },
  _count: {
    select: {
      enrollments: true,
      lessons: true,
      ratings: true,
    },
  },
} as const;

export type CourseWithSearchRelations = Prisma.CourseGetPayload<{
  include: typeof COURSE_INDEX_INCLUDE;
}>;

export interface CourseSearchDocument {
  id: string;
  title: string;
  slug: string;
  description: string;
  thumbnailUrl: string | null;
  price: number;
  level: CourseLevel;
  language: string;
  category: string;
  categoryName: string;
  categorySlug: string;
  skills: string[];
  instructorId: string;
  instructorName: string;
  rating: number;
  enrollmentCount: number;
  isPublished: boolean;
  createdAt: number; // Epoch ms for numeric sorting in Meilisearch
}

export interface CourseSearchHit extends CourseSearchDocument {
  highlighted?: {
    title?: string;
    description?: string;
    instructorName?: string;
    categoryName?: string;
    skills?: string[];
  };
}

export interface CourseSearchQuery {
  q?: string;
  level?: CourseLevel;
  category?: string;
  skills?: string[];
  language?: string;
  minPrice?: number;
  maxPrice?: number;
  sort?: string;
  page: number;
  limit: number;
}

export interface CourseSearchResponse {
  items: CourseSearchHit[];
  page: number;
  limit: number;
  totalHits: number;
  totalPages: number;
  engine: 'meilisearch' | 'prisma_fallback';
}

export interface ReindexResult {
  indexedCount: number;
  indexName: string;
  taskUid: number | null;
}
