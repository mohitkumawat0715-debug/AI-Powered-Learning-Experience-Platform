import { expect, Page, test } from '@playwright/test';

const DEMO_STUDENT_EMAIL = process.env.E2E_STUDENT_EMAIL ?? 'student@demo.com';
const DEMO_STUDENT_PASSWORD = process.env.E2E_STUDENT_PASSWORD ?? 'student123';
const DEMO_ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? 'admin@demo.com';
const DEMO_ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? 'admin123';
const USE_LIVE_API = process.env.E2E_LIVE_API === 'true';

async function setupApiMocks(page: Page, role: 'STUDENT' | 'ADMIN') {
  if (USE_LIVE_API) return;

  const user =
    role === 'ADMIN'
      ? {
          id: 'admin-1',
          name: 'Admin User',
          email: DEMO_ADMIN_EMAIL,
          role: 'ADMIN',
          avatarUrl: null,
          bio: null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }
      : {
          id: 'student-1',
          name: 'Student User',
          email: DEMO_STUDENT_EMAIL,
          role: 'STUDENT',
          avatarUrl: null,
          bio: null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };

  await page.route('http://localhost:4000/auth/login', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        user,
        accessToken: 'e2e-mock-access-token',
        refreshToken: 'e2e-mock-refresh-token',
      }),
    });
  });

  await page.route('http://localhost:4000/api/recommendations/home**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        userId: user.id,
        strategy: 'hybrid_weighted_diverse',
        dataSource: 'mock',
        total: 2,
        items: [
          {
            courseId: 'c-1',
            title: 'Python Foundations for Engineers',
            slug: 'python-foundations',
            category: 'Data Science & AI',
            level: 'BEGINNER',
            skills: ['Python', 'FastAPI'],
            price: 0,
            rating: 4.8,
            enrollmentCount: 520,
            score: 0.95,
            reason: 'Because you explored Python basics',
          },
          {
            courseId: 'c-2',
            title: 'Next.js App Router Architecture',
            slug: 'nextjs-app-router',
            category: 'Web Development',
            level: 'INTERMEDIATE',
            skills: ['TypeScript', 'Next.js'],
            price: 79.99,
            rating: 4.9,
            enrollmentCount: 410,
            score: 0.91,
            reason: 'Matches your full-stack learning goals',
          },
        ],
      }),
    });
  });

  await page.route('http://localhost:4000/courses/search**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: [
          {
            id: 'c-1',
            title: 'Python Foundations for Engineers',
            slug: 'python-foundations',
            description: 'Learn idiomatic Python 3 and FastAPI.',
            thumbnailUrl: null,
            price: 0,
            level: 'BEGINNER',
            language: 'en',
            category: 'Data Science & AI',
            categoryName: 'Data Science & AI',
            categorySlug: 'data-science-ai',
            skills: ['Python', 'FastAPI'],
            instructorId: 'inst-1',
            instructorName: 'Dr. Marcus Chen',
            rating: 4.8,
            enrollmentCount: 520,
            isPublished: true,
            createdAt: Date.now(),
          },
        ],
        page: 1,
        limit: 12,
        totalHits: 1,
        totalPages: 1,
        engine: 'meilisearch',
      }),
    });
  });

  await page.route('http://localhost:4000/courses/python-foundations', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 'c-1',
        title: 'Python Foundations for Engineers',
        slug: 'python-foundations',
        description: 'Learn idiomatic Python 3 and FastAPI.',
        thumbnailUrl: null,
        price: 0,
        level: 'BEGINNER',
        language: 'en',
        isPublished: true,
        instructor: { id: 'inst-1', name: 'Dr. Marcus Chen', avatarUrl: null },
        category: { id: 'cat-1', name: 'Data Science & AI', slug: 'data-science-ai' },
        skills: [{ id: 's-1', name: 'Python', slug: 'python' }],
        rating: 4.8,
        ratingCount: 42,
        enrollmentCount: 520,
        lessonCount: 2,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }),
    });
  });

  await page.route('http://localhost:4000/courses/c-1', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 'c-1',
        title: 'Python Foundations for Engineers',
        slug: 'python-foundations',
        description: 'Learn idiomatic Python 3 and FastAPI.',
        thumbnailUrl: null,
        price: 0,
        level: 'BEGINNER',
        language: 'en',
        isPublished: true,
        instructor: { id: 'inst-1', name: 'Dr. Marcus Chen', avatarUrl: null },
        category: { id: 'cat-1', name: 'Data Science & AI', slug: 'data-science-ai' },
        skills: [{ id: 's-1', name: 'Python', slug: 'python' }],
        rating: 4.8,
        ratingCount: 42,
        enrollmentCount: 520,
        lessonCount: 2,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }),
    });
  });

  await page.route('http://localhost:4000/courses/c-1/lessons', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        {
          id: 'l-1',
          courseId: 'c-1',
          title: 'Getting Started with Python',
          contentType: 'TEXT',
          videoUrl: null,
          content: 'Welcome to Python Foundations!',
          duration: 300,
          order: 1,
          isPreview: true,
          isLocked: false,
          hasQuiz: false,
          isCompleted: false,
          watchedSeconds: 0,
        },
      ]),
    });
  });

  await page.route('http://localhost:4000/enrollments', async (route) => {
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({ id: 'enr-1', courseId: 'c-1' }),
    });
  });

  await page.route('http://localhost:4000/progress/course/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        courseId: 'c-1',
        totalLessons: 1,
        completedLessons: 0,
        percent: 0,
        completedLessonIds: [],
        nextLessonToContinue: { id: 'l-1', title: 'Getting Started with Python', order: 1 },
        certificate: null,
      }),
    });
  });

  await page.route('http://localhost:4000/progress/update', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        progress: {
          id: 'prog-1',
          lessonId: 'l-1',
          isCompleted: true,
          watchedSeconds: 300,
          completedAt: new Date().toISOString(),
        },
        courseProgress: {
          courseId: 'c-1',
          totalLessons: 1,
          completedLessons: 1,
          percent: 100,
          completedLessonIds: ['l-1'],
          nextLessonToContinue: null,
          certificate: null,
        },
        certificate: null,
      }),
    });
  });

  await page.route('http://localhost:4000/interactions/track', async (route) => {
    await route.fulfill({ status: 201, contentType: 'application/json', body: '{}' });
  });

  await page.route('http://localhost:4000/api/recommendations/similar/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        strategy: 'similar',
        dataSource: 'mock',
        total: 0,
        items: [],
      }),
    });
  });

  await page.route('http://localhost:4000/admin/analytics', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        kpis: {
          totalUsers: 120,
          totalCourses: 18,
          totalEnrollments: 410,
          completionRatePercent: 68.5,
          avgRating: 4.82,
          activeUsersLast7Days: 54,
        },
        charts: {
          enrollmentsPerDay: [{ date: '2026-12-01', count: 14 }],
          top5CoursesByEnrolls: [
            { courseId: 'c-1', title: 'Python Foundations', enrollments: 120 },
          ],
          categoryDistribution: [{ category: 'Data Science & AI', count: 6 }],
          recommendationCtr: { views: 1000, clicks: 210, ctrPercent: 21 },
        },
        recentInteractions: [],
      }),
    });
  });

  await page.route('http://localhost:4000/admin/jobs', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([]),
    });
  });
}

test.describe('Online Learning & Course Recommendation Platform E2E', () => {
  test('Test 1: User can Login -> Go to Home -> See Recommendations', async ({
    page,
  }) => {
    await setupApiMocks(page, 'STUDENT');
    await page.goto('/login');
    await page.getByLabel('Email').fill(DEMO_STUDENT_EMAIL);
    await page.getByLabel('Password').fill(DEMO_STUDENT_PASSWORD);
    await page.getByRole('button', { name: 'Sign In' }).click();

    await page.waitForURL('**/');
    await expect(
      page.getByRole('heading', { name: /Recommended For You/i }),
    ).toBeVisible();
  });

  test('Test 2: User can Search Course -> Enroll -> Complete Lesson', async ({
    page,
  }) => {
    await setupApiMocks(page, 'STUDENT');
    await page.goto('/login');
    await page.getByLabel('Email').fill(DEMO_STUDENT_EMAIL);
    await page.getByLabel('Password').fill(DEMO_STUDENT_PASSWORD);
    await page.getByRole('button', { name: 'Sign In' }).click();
    await page.waitForURL('**/');

    await page.goto('/courses');
    const searchInput = page.getByPlaceholder(/Search Python/i);
    await searchInput.fill('Python');
    await page.waitForTimeout(500);

    const firstCard = page.locator('a[href^="/courses/"]').first();
    await expect(firstCard).toBeVisible();
    await firstCard.click();

    await page.waitForURL('**/courses/**');
    const enrollBtn = page.getByRole('button', {
      name: /Enroll Now|Go to Course Player/i,
    });
    await enrollBtn.click();

    await page.waitForURL('**/learn/**');
    const completeBtn = page.getByRole('button', {
      name: /Mark as Complete|Completed/i,
    });
    await expect(completeBtn).toBeVisible();
    await completeBtn.click();
    await expect(page.getByText(/100% Completed/i).first()).toBeVisible();
  });

  test('Test 3: Admin can Login -> See Analytics Dashboard', async ({
    page,
  }) => {
    await setupApiMocks(page, 'ADMIN');
    await page.goto('/login');
    await page.getByLabel('Email').fill(DEMO_ADMIN_EMAIL);
    await page.getByLabel('Password').fill(DEMO_ADMIN_PASSWORD);
    await page.getByRole('button', { name: 'Sign In' }).click();
    await page.waitForURL('**/');

    await page.goto('/admin/analytics');
    await expect(
      page.getByRole('heading', { name: /Platform Analytics/i }),
    ).toBeVisible();
    await expect(page.getByText('Total Users')).toBeVisible();
    await expect(
      page.getByRole('heading', { name: /Recommendation CTR/i }),
    ).toBeVisible();
  });
});
