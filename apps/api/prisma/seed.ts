import {
  CourseLevel,
  EnrollmentStatus,
  InteractionType,
  LessonContentType,
  Prisma,
  PrismaClient,
  Role,
} from '@prisma/client';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  console.log('Seeding Online Learning & Course Recommendation Platform database...');

  // -------------------------------------------------------------------------
  // 1. Users (1 Admin, 1 Instructor, 1 Student)
  // Note: Placeholder hashes for local dev seed only; replace with real Argon2/bcrypt hashes in Auth step.
  // -------------------------------------------------------------------------
  const admin = await prisma.user.upsert({
    where: { email: 'admin@edtech-platform.dev' },
    update: {},
    create: {
      name: 'Elena Vance',
      email: 'admin@edtech-platform.dev',
      passwordHash: '$argon2id$v=19$m=65536,t=3,p=4$seed_placeholder_admin_hash',
      role: Role.ADMIN,
      avatarUrl: 'https://api.dicebear.com/9.x/initials/svg?seed=EV',
      bio: 'Platform Administrator overseeing curriculum quality and taxonomy governance.',
    },
  });

  const instructor = await prisma.user.upsert({
    where: { email: 'instructor@edtech-platform.dev' },
    update: {},
    create: {
      name: 'Dr. Marcus Chen',
      email: 'instructor@edtech-platform.dev',
      passwordHash: '$argon2id$v=19$m=65536,t=3,p=4$seed_placeholder_instructor_hash',
      role: Role.INSTRUCTOR,
      avatarUrl: 'https://api.dicebear.com/9.x/initials/svg?seed=MC',
      bio: 'Senior Full-Stack Architect & ML Engineer with 12+ years building distributed systems.',
    },
  });

  const student = await prisma.user.upsert({
    where: { email: 'student@edtech-platform.dev' },
    update: {},
    create: {
      name: 'Aarav Patel',
      email: 'student@edtech-platform.dev',
      passwordHash: '$argon2id$v=19$m=65536,t=3,p=4$seed_placeholder_student_hash',
      role: Role.STUDENT,
      avatarUrl: 'https://api.dicebear.com/9.x/initials/svg?seed=AP',
      bio: 'Software developer upskilling in full-stack TypeScript and applied machine learning.',
    },
  });

  // -------------------------------------------------------------------------
  // 2. Categories (3)
  // -------------------------------------------------------------------------
  const categoryData = [
    { name: 'Web Development', slug: 'web-development' },
    { name: 'Data Science & AI', slug: 'data-science-ai' },
    { name: 'Cloud & DevOps', slug: 'cloud-devops' },
  ];

  const categories = await Promise.all(
    categoryData.map((cat) =>
      prisma.category.upsert({
        where: { slug: cat.slug },
        update: { name: cat.name },
        create: cat,
      }),
    ),
  );
  const [webDevCat, dataAiCat, cloudCat] = categories;

  // -------------------------------------------------------------------------
  // 3. Skills (5)
  // -------------------------------------------------------------------------
  const skillData = [
    { name: 'TypeScript', slug: 'typescript' },
    { name: 'Next.js', slug: 'nextjs' },
    { name: 'Python', slug: 'python' },
    { name: 'Machine Learning', slug: 'machine-learning' },
    { name: 'Docker', slug: 'docker' },
  ];

  const skills = await Promise.all(
    skillData.map((skill) =>
      prisma.skill.upsert({
        where: { slug: skill.slug },
        update: { name: skill.name },
        create: skill,
      }),
    ),
  );
  const [tsSkill, nextSkill, pySkill, mlSkill, dockerSkill] = skills;

  // -------------------------------------------------------------------------
  // 4. Courses (6)
  // -------------------------------------------------------------------------
  const courseDefinitions = [
    {
      title: 'Modern TypeScript for Production Systems',
      slug: 'modern-typescript-production-systems',
      description:
        'Master strict TypeScript patterns, generics, discriminated unions, and type-safe backend/frontend architecture.',
      thumbnailUrl: 'https://placehold.co/800x450/0f172a/38bdf8?text=TypeScript+Production',
      price: new Prisma.Decimal('49.99'),
      level: CourseLevel.BEGINNER,
      language: 'en',
      instructorId: instructor.id,
      categoryId: webDevCat.id,
      isPublished: true,
      skillIds: [tsSkill.id],
    },
    {
      title: 'Next.js App Router & Full-Stack Architecture',
      slug: 'nextjs-app-router-fullstack-architecture',
      description:
        'Build SEO-optimized, high-performance web applications with React Server Components, Tailwind CSS, and NestJS APIs.',
      thumbnailUrl: 'https://placehold.co/800x450/0f172a/a855f7?text=Next.js+App+Router',
      price: new Prisma.Decimal('79.99'),
      level: CourseLevel.INTERMEDIATE,
      language: 'en',
      instructorId: instructor.id,
      categoryId: webDevCat.id,
      isPublished: true,
      skillIds: [tsSkill.id, nextSkill.id],
    },
    {
      title: 'Python Foundations for Data & Backend Engineers',
      slug: 'python-foundations-data-backend',
      description:
        'Learn idiomatic Python 3, async programming with FastAPI, Pydantic validation, and numerical computing with NumPy.',
      thumbnailUrl: 'https://placehold.co/800x450/0f172a/22c55e?text=Python+Foundations',
      price: new Prisma.Decimal('0.00'),
      level: CourseLevel.BEGINNER,
      language: 'en',
      instructorId: instructor.id,
      categoryId: dataAiCat.id,
      isPublished: true,
      skillIds: [pySkill.id],
    },
    {
      title: 'Hybrid Recommender Systems with FastAPI & scikit-learn',
      slug: 'hybrid-recommender-systems-fastapi',
      description:
        'Design and deploy production content-based and collaborative filtering engines with cold-start mitigation and skill-gap ranking.',
      thumbnailUrl: 'https://placehold.co/800x450/0f172a/f59e0b?text=Hybrid+Recommenders',
      price: new Prisma.Decimal('99.00'),
      level: CourseLevel.ADVANCED,
      language: 'en',
      instructorId: instructor.id,
      categoryId: dataAiCat.id,
      isPublished: true,
      skillIds: [pySkill.id, mlSkill.id],
    },
    {
      title: 'Docker & Multi-Service Orchestration Mastery',
      slug: 'docker-multi-service-orchestration',
      description:
        'Containerize Node.js, Python, PostgreSQL, Redis, and search services cleanly with multi-stage builds and healthchecks.',
      thumbnailUrl: 'https://placehold.co/800x450/0f172a/06b6d4?text=Docker+Mastery',
      price: new Prisma.Decimal('59.50'),
      level: CourseLevel.INTERMEDIATE,
      language: 'en',
      instructorId: instructor.id,
      categoryId: cloudCat.id,
      isPublished: true,
      skillIds: [dockerSkill.id],
    },
    {
      title: 'Cloud-Native Microservices & Observability',
      slug: 'cloud-native-microservices-observability',
      description:
        'Architect resilient microservices with Redis queues, circuit breakers, structured logging, and zero-downtime deployments.',
      thumbnailUrl: 'https://placehold.co/800x450/0f172a/ec4899?text=Cloud+Microservices',
      price: new Prisma.Decimal('89.99'),
      level: CourseLevel.ADVANCED,
      language: 'en',
      instructorId: instructor.id,
      categoryId: cloudCat.id,
      isPublished: true,
      skillIds: [dockerSkill.id, tsSkill.id],
    },
  ];

  const courses = [];
  for (const def of courseDefinitions) {
    const { skillIds, ...courseFields } = def;
    const course = await prisma.course.upsert({
      where: { slug: courseFields.slug },
      update: courseFields,
      create: courseFields,
    });
    courses.push(course);

    // Link CourseSkill records
    for (const skillId of skillIds) {
      await prisma.courseSkill.upsert({
        where: { courseId_skillId: { courseId: course.id, skillId } },
        update: {},
        create: { courseId: course.id, skillId },
      });
    }
  }

  // -------------------------------------------------------------------------
  // 5. Lessons (12 total — 2 per course)
  // -------------------------------------------------------------------------
  const lessonsConfig: Array<{
    courseIndex: number;
    title: string;
    contentType: LessonContentType;
    videoUrl?: string;
    content?: string;
    duration: number;
    order: number;
    isPreview: boolean;
  }> = [
    // Course 1: TypeScript
    {
      courseIndex: 0,
      title: 'Welcome & Strict Compiler Configuration',
      contentType: LessonContentType.VIDEO,
      videoUrl: 'https://cdn.edtech-platform.dev/videos/ts-01.mp4',
      duration: 540,
      order: 1,
      isPreview: true,
    },
    {
      courseIndex: 0,
      title: 'TypeScript Fundamentals Checkpoint Quiz',
      contentType: LessonContentType.QUIZ,
      content: 'Test your knowledge of strict mode, generics, and type narrowing.',
      duration: 300,
      order: 2,
      isPreview: false,
    },
    // Course 2: Next.js
    {
      courseIndex: 1,
      title: 'Server vs Client Components Deep Dive',
      contentType: LessonContentType.VIDEO,
      videoUrl: 'https://cdn.edtech-platform.dev/videos/next-01.mp4',
      duration: 780,
      order: 1,
      isPreview: true,
    },
    {
      courseIndex: 1,
      title: 'SEO Metadata & JSON-LD Cheat Sheet',
      contentType: LessonContentType.PDF,
      content: 'https://cdn.edtech-platform.dev/pdfs/nextjs-seo-cheatsheet.pdf',
      duration: 420,
      order: 2,
      isPreview: false,
    },
    // Course 3: Python
    {
      courseIndex: 2,
      title: 'Async Python & FastAPI Request Lifecycle',
      contentType: LessonContentType.VIDEO,
      videoUrl: 'https://cdn.edtech-platform.dev/videos/py-01.mp4',
      duration: 660,
      order: 1,
      isPreview: true,
    },
    {
      courseIndex: 2,
      title: 'Pydantic v2 Validation Patterns',
      contentType: LessonContentType.TEXT,
      content: '# Pydantic v2\nUse `BaseModel`, field validators, and strict types for reliable APIs.',
      duration: 360,
      order: 2,
      isPreview: false,
    },
    // Course 4: Hybrid Recommenders
    {
      courseIndex: 3,
      title: 'TF-IDF & Cosine Similarity for Course Matching',
      contentType: LessonContentType.VIDEO,
      videoUrl: 'https://cdn.edtech-platform.dev/videos/rec-01.mp4',
      duration: 920,
      order: 1,
      isPreview: true,
    },
    {
      courseIndex: 3,
      title: 'Blending Collaborative & Content Signals',
      contentType: LessonContentType.TEXT,
      content: '# Hybrid Ranking\nCombine normalized CF and CB scores with cold-start decay weights.',
      duration: 480,
      order: 2,
      isPreview: false,
    },
    // Course 5: Docker
    {
      courseIndex: 4,
      title: 'Multi-Stage Dockerfiles for Node & Python',
      contentType: LessonContentType.VIDEO,
      videoUrl: 'https://cdn.edtech-platform.dev/videos/docker-01.mp4',
      duration: 720,
      order: 1,
      isPreview: true,
    },
    {
      courseIndex: 4,
      title: 'Docker Compose Networking & Healthchecks Guide',
      contentType: LessonContentType.PDF,
      content: 'https://cdn.edtech-platform.dev/pdfs/docker-compose-guide.pdf',
      duration: 390,
      order: 2,
      isPreview: false,
    },
    // Course 6: Cloud-Native Microservices
    {
      courseIndex: 5,
      title: 'Service Boundaries & Inter-Service REST Contracts',
      contentType: LessonContentType.VIDEO,
      videoUrl: 'https://cdn.edtech-platform.dev/videos/cloud-01.mp4',
      duration: 840,
      order: 1,
      isPreview: true,
    },
    {
      courseIndex: 5,
      title: 'Microservices Resilience Architecture Quiz',
      contentType: LessonContentType.QUIZ,
      content: 'Validate your understanding of circuit breakers, timeouts, and Redis queues.',
      duration: 360,
      order: 2,
      isPreview: false,
    },
  ];

  const createdLessons = [];
  for (const l of lessonsConfig) {
    const course = courses[l.courseIndex];
    const lesson = await prisma.lesson.upsert({
      where: { courseId_order: { courseId: course.id, order: l.order } },
      update: {
        title: l.title,
        contentType: l.contentType,
        videoUrl: l.videoUrl ?? null,
        content: l.content ?? null,
        duration: l.duration,
        isPreview: l.isPreview,
      },
      create: {
        courseId: course.id,
        title: l.title,
        contentType: l.contentType,
        videoUrl: l.videoUrl ?? null,
        content: l.content ?? null,
        duration: l.duration,
        order: l.order,
        isPreview: l.isPreview,
      },
    });
    createdLessons.push(lesson);
  }

  // Seed sample Quiz & Questions for the first QUIZ lesson
  const tsQuizLesson = createdLessons[1];
  const tsQuiz = await prisma.quiz.upsert({
    where: { lessonId: tsQuizLesson.id },
    update: { title: 'TypeScript Production Readiness Quiz' },
    create: {
      lessonId: tsQuizLesson.id,
      title: 'TypeScript Production Readiness Quiz',
    },
  });

  const existingQuestions = await prisma.quizQuestion.count({ where: { quizId: tsQuiz.id } });
  if (existingQuestions === 0) {
    await prisma.quizQuestion.createMany({
      data: [
        {
          quizId: tsQuiz.id,
          questionText: 'Which tsconfig option enables strict null and undefined checks?',
          options: ['strictNullChecks', 'noImplicitAny', 'allowJs', 'skipLibCheck'],
          correctOptionIndex: 0,
          explanation: 'strictNullChecks prevents null and undefined from being silently assigned to other types.',
        },
        {
          quizId: tsQuiz.id,
          questionText: 'What is the recommended type for an unknown API payload before validation?',
          options: ['any', 'unknown', 'object', 'never'],
          correctOptionIndex: 1,
          explanation: 'unknown forces type narrowing or schema validation before accessing properties.',
        },
      ],
    });
  }

  // -------------------------------------------------------------------------
  // 6. Student Skills, Enrollment, Progress, Wishlist & Rating
  // -------------------------------------------------------------------------
  await prisma.userSkill.upsert({
    where: { userId_skillId: { userId: student.id, skillId: tsSkill.id } },
    update: { level: 75 },
    create: { userId: student.id, skillId: tsSkill.id, level: 75 },
  });

  await prisma.userSkill.upsert({
    where: { userId_skillId: { userId: student.id, skillId: pySkill.id } },
    update: { level: 40 },
    create: { userId: student.id, skillId: pySkill.id, level: 40 },
  });

  const enrollment = await prisma.enrollment.upsert({
    where: { userId_courseId: { userId: student.id, courseId: courses[0].id } },
    update: {},
    create: {
      userId: student.id,
      courseId: courses[0].id,
      status: EnrollmentStatus.ACTIVE,
    },
  });

  await prisma.lessonProgress.upsert({
    where: { userId_lessonId: { userId: student.id, lessonId: createdLessons[0].id } },
    update: {},
    create: {
      userId: student.id,
      lessonId: createdLessons[0].id,
      enrollmentId: enrollment.id,
      isCompleted: true,
      watchedSeconds: 540,
      completedAt: new Date(),
    },
  });

  await prisma.wishlist.upsert({
    where: { userId_courseId: { userId: student.id, courseId: courses[3].id } },
    update: {},
    create: { userId: student.id, courseId: courses[3].id },
  });

  await prisma.rating.upsert({
    where: { userId_courseId: { userId: student.id, courseId: courses[0].id } },
    update: {},
    create: {
      userId: student.id,
      courseId: courses[0].id,
      rating: 5,
      reviewText: 'Crystal-clear explanations of production TypeScript patterns!',
    },
  });

  // -------------------------------------------------------------------------
  // 7. Sample Interactions (Critical for Hybrid Recommender)
  // -------------------------------------------------------------------------
  const existingInteractions = await prisma.interaction.count({
    where: { userId: student.id },
  });

  if (existingInteractions === 0) {
    await prisma.interaction.createMany({
      data: [
        {
          userId: student.id,
          courseId: null,
          type: InteractionType.SEARCH,
          metadata: { query: 'typescript nextjs', filters: { level: 'INTERMEDIATE' } },
        },
        {
          userId: student.id,
          courseId: courses[0].id,
          type: InteractionType.VIEW,
          metadata: { source: 'home_feed', durationSec: 45 },
        },
        {
          userId: student.id,
          courseId: courses[0].id,
          type: InteractionType.ENROLL,
          metadata: { pricePaid: '49.99' },
        },
        {
          userId: student.id,
          courseId: courses[1].id,
          type: InteractionType.CLICK,
          metadata: { source: 'because_you_watched', anchorCourseId: courses[0].id },
        },
        {
          userId: student.id,
          courseId: courses[3].id,
          type: InteractionType.WISHLIST,
          metadata: { source: 'skill_gap_suggestion' },
        },
        {
          userId: student.id,
          courseId: courses[2].id,
          type: InteractionType.COMPLETE,
          metadata: { completionPercent: 100 },
        },
      ],
    });
  }

  console.log(
    `Seed completed: 3 users (${admin.role}, ${instructor.role}, ${student.role}), ` +
      `${categories.length} categories, ${courses.length} courses, ` +
      `${createdLessons.length} lessons, ${skills.length} skills, and sample interactions.`,
  );
}

main()
  .catch((error) => {
    console.error('Error seeding database:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
