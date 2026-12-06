import {
  CourseCardItem,
  CourseDetailResponse,
  LessonItem,
  SkillGapResponse,
} from './types';

/**
 * Fallback data ONLY used when the NestJS API or FastAPI Recommender is offline.
 * Primary lists always fetch live data from the APIs first.
 */
export const FALLBACK_COURSES: CourseCardItem[] = [
  {
    id: '1',
    title: 'Modern TypeScript for Production Systems',
    slug: 'modern-typescript-production-systems',
    description:
      'Master strict TypeScript patterns, generics, discriminated unions, and full-stack architecture.',
    thumbnailUrl: 'https://placehold.co/800x450/0f172a/38bdf8?text=TypeScript+Production',
    price: 49.99,
    level: 'BEGINNER',
    category: 'Web Development',
    instructorName: 'Dr. Marcus Chen',
    skills: ['TypeScript', 'Node.js'],
    rating: 4.8,
    enrollmentCount: 420,
    reason: 'Fallback catalog item (API offline)',
  },
  {
    id: '2',
    title: 'Next.js App Router & Full-Stack Architecture',
    slug: 'nextjs-app-router-fullstack-architecture',
    description:
      'Build SEO-optimized web apps with React Server Components, Tailwind CSS, and NestJS APIs.',
    thumbnailUrl: 'https://placehold.co/800x450/1e1b4b/a855f7?text=Next.js+App+Router',
    price: 79.99,
    level: 'INTERMEDIATE',
    category: 'Web Development',
    instructorName: 'Dr. Marcus Chen',
    skills: ['TypeScript', 'Next.js', 'React'],
    rating: 4.9,
    enrollmentCount: 510,
    reason: 'Fallback catalog item (API offline)',
  },
  {
    id: '3',
    title: 'Python Foundations for Data & Backend Engineers',
    slug: 'python-foundations-data-backend',
    description:
      'Learn idiomatic Python 3, async FastAPI services, Pydantic validation, and NumPy.',
    thumbnailUrl: 'https://placehold.co/800x450/052e16/22c55e?text=Python+Foundations',
    price: 0,
    level: 'BEGINNER',
    category: 'Data Science & AI',
    instructorName: 'Dr. Marcus Chen',
    skills: ['Python', 'FastAPI'],
    rating: 4.7,
    enrollmentCount: 680,
    reason: 'Fallback catalog item (API offline)',
  },
  {
    id: '4',
    title: 'Hybrid Recommender Systems with FastAPI & scikit-learn',
    slug: 'hybrid-recommender-systems-fastapi',
    description:
      'Design and deploy TF-IDF content-based and collaborative filtering engines with skill-gap ranking.',
    thumbnailUrl: 'https://placehold.co/800x450/451a03/f59e0b?text=Hybrid+Recommenders',
    price: 99,
    level: 'ADVANCED',
    category: 'Data Science & AI',
    instructorName: 'Dr. Marcus Chen',
    skills: ['Python', 'Machine Learning', 'FastAPI'],
    rating: 4.95,
    enrollmentCount: 310,
    reason: 'Fallback catalog item (API offline)',
  },
  {
    id: '5',
    title: 'Docker & Multi-Service Orchestration Mastery',
    slug: 'docker-multi-service-orchestration',
    description:
      'Containerize Next.js, NestJS, FastAPI, PostgreSQL, Redis, and Meilisearch cleanly.',
    thumbnailUrl: 'https://placehold.co/800x450/083344/06b6d4?text=Docker+Mastery',
    price: 59.5,
    level: 'INTERMEDIATE',
    category: 'Cloud & DevOps',
    instructorName: 'Dr. Marcus Chen',
    skills: ['Docker', 'DevOps'],
    rating: 4.6,
    enrollmentCount: 390,
    reason: 'Fallback catalog item (API offline)',
  },
  {
    id: '6',
    title: 'PostgreSQL Performance Tuning & Prisma Design',
    slug: 'postgresql-performance-prisma-design',
    description:
      'Design normalized relational schemas, composite indexes, and high-throughput transactions.',
    thumbnailUrl: 'https://placehold.co/800x450/172554/60a5fa?text=PostgreSQL+Prisma',
    price: 69,
    level: 'INTERMEDIATE',
    category: 'Databases',
    instructorName: 'Dr. Marcus Chen',
    skills: ['PostgreSQL', 'Prisma', 'TypeScript'],
    rating: 4.85,
    enrollmentCount: 275,
    reason: 'Fallback catalog item (API offline)',
  },
];

export function buildFallbackCourseDetail(slugOrId: string): CourseDetailResponse {
  const match =
    FALLBACK_COURSES.find((c) => c.slug === slugOrId || c.id === slugOrId) ??
    FALLBACK_COURSES[0];

  return {
    id: match.id,
    title: match.title,
    slug: match.slug,
    description:
      match.description ??
      'Comprehensive hands-on course designed for modern full-stack engineers.',
    thumbnailUrl: match.thumbnailUrl ?? null,
    price: match.price,
    level: match.level,
    language: 'en',
    isPublished: true,
    instructor: {
      id: 'inst-1',
      name: match.instructorName ?? 'Dr. Marcus Chen',
      avatarUrl: null,
    },
    category: {
      id: 'cat-1',
      name: match.category,
      slug: match.category.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    },
    skills: match.skills.map((name, idx) => ({
      id: `skill-${idx}`,
      name,
      slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    })),
    rating: match.rating,
    ratingCount: 48,
    enrollmentCount: match.enrollmentCount,
    lessonCount: 4,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export function getCourseCurriculum(courseTitle: string): LessonItem[] {
  return [
    {
      id: 'lesson-1',
      title: `Introduction & Architecture Overview — ${courseTitle}`,
      contentType: 'VIDEO',
      videoUrl: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
      duration: 540,
      order: 1,
      isPreview: true,
    },
    {
      id: 'lesson-2',
      title: 'Core Patterns, Best Practices & Reference Notes',
      contentType: 'TEXT',
      content:
        '### Key Takeaways\n\n1. Structure modules around clear domain boundaries.\n2. Enforce strict runtime validation at every API boundary.\n3. Cache read-heavy workloads and run heavy analytics asynchronously.\n\nUse the **Mark Lesson Complete** button once you finish reviewing these notes.',
      duration: 360,
      order: 2,
      isPreview: true,
    },
    {
      id: 'lesson-3',
      title: 'Architecture Blueprint & Cheat Sheet (PDF)',
      contentType: 'PDF',
      content: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
      duration: 420,
      order: 3,
      isPreview: false,
    },
    {
      id: 'lesson-4',
      title: 'Module Checkpoint Quiz (MCQ)',
      contentType: 'QUIZ',
      duration: 300,
      order: 4,
      isPreview: false,
      quizQuestions: [
        {
          id: 'q-1',
          questionText:
            'Why do we decouple the Python ML Recommender from the NestJS LMS API?',
          options: [
            'Independent scaling, polyglot ML ecosystem, and fault isolation',
            'Because Next.js cannot call NestJS directly',
            'To avoid using PostgreSQL',
            'To disable authentication',
          ],
          correctOptionIndex: 0,
          explanation:
            'Decoupling keeps CPU/RAM-heavy ML inference isolated from I/O-bound LMS APIs and lets Python leverage scikit-learn and NumPy.',
        },
        {
          id: 'q-2',
          questionText:
            'Which fallback mechanism keeps course search available if Meilisearch is down?',
          options: [
            'Static HTML files',
            'PostgreSQL Prisma ILIKE search fallback',
            'Browser localStorage',
            'Redis Pub/Sub',
          ],
          correctOptionIndex: 1,
          explanation:
            'When Meilisearch is unreachable, /courses/search seamlessly falls back to PostgreSQL case-insensitive ILIKE queries via Prisma.',
        },
      ],
    },
  ];
}

export const FALLBACK_SKILL_GAP: SkillGapResponse = {
  userId: '1',
  currentSkills: { TypeScript: 80, Python: 35 },
  missingPlatformSkills: ['Docker', 'Machine Learning', 'Next.js', 'PostgreSQL'],
  dataSource: 'client_fallback',
  total: 2,
  items: [
    {
      courseId: '4',
      title: 'Hybrid Recommender Systems with FastAPI & scikit-learn',
      slug: 'hybrid-recommender-systems-fastapi',
      category: 'Data Science & AI',
      level: 'ADVANCED',
      skills: ['Python', 'Machine Learning', 'FastAPI'],
      price: 99,
      rating: 4.95,
      enrollmentCount: 310,
      score: 0.91,
      reason: 'Builds missing skills: Machine Learning, FastAPI; Strengthens skills: Python',
      missingSkills: ['Machine Learning', 'FastAPI'],
      matchedWeakSkills: ['Python'],
    },
    {
      courseId: '5',
      title: 'Docker & Multi-Service Orchestration Mastery',
      slug: 'docker-multi-service-orchestration',
      category: 'Cloud & DevOps',
      level: 'INTERMEDIATE',
      skills: ['Docker', 'DevOps'],
      price: 59.5,
      rating: 4.6,
      enrollmentCount: 390,
      score: 0.86,
      reason: 'Builds missing skills: Docker, DevOps',
      missingSkills: ['Docker', 'DevOps'],
      matchedWeakSkills: [],
    },
  ],
};
