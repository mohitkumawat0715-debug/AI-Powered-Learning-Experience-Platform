import {
  CourseLevel,
  InteractionType,
  LessonContentType,
  Prisma,
  PrismaClient,
  Role,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();
const BCRYPT_SALT_ROUNDS = 12;

async function main(): Promise<void> {
  console.log('Seeding demo users and sample courses...');

  const [adminHash, studentHash, instructorHash] = await Promise.all([
    bcrypt.hash('admin123', BCRYPT_SALT_ROUNDS),
    bcrypt.hash('student123', BCRYPT_SALT_ROUNDS),
    bcrypt.hash('instructor123', BCRYPT_SALT_ROUNDS),
  ]);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@demo.com' },
    update: {
      name: 'Demo Admin',
      passwordHash: adminHash,
      role: Role.ADMIN,
    },
    create: {
      name: 'Demo Admin',
      email: 'admin@demo.com',
      passwordHash: adminHash,
      role: Role.ADMIN,
      bio: 'Platform Administrator overseeing courses, analytics, and ML sync.',
    },
  });

  const student = await prisma.user.upsert({
    where: { email: 'student@demo.com' },
    update: {
      name: 'Demo Student',
      passwordHash: studentHash,
      role: Role.STUDENT,
    },
    create: {
      name: 'Demo Student',
      email: 'student@demo.com',
      passwordHash: studentHash,
      role: Role.STUDENT,
      bio: 'Full-stack learner exploring TypeScript, Next.js, and Machine Learning.',
    },
  });

  const instructor = await prisma.user.upsert({
    where: { email: 'instructor@demo.com' },
    update: {
      name: 'Dr. Marcus Chen',
      passwordHash: instructorHash,
      role: Role.INSTRUCTOR,
    },
    create: {
      name: 'Dr. Marcus Chen',
      email: 'instructor@demo.com',
      passwordHash: instructorHash,
      role: Role.INSTRUCTOR,
      bio: 'Senior Full-Stack Architect & ML Engineer.',
    },
  });

  console.log(
    `Demo users ready: ${admin.email} (${admin.role}), ${student.email} (${student.role})`,
  );

  // Seed 6 sample courses if courses table is empty
  const existingCourseCount = await prisma.course.count();
  if (existingCourseCount === 0) {
    const [webDevCat, dataAiCat, cloudCat] = await Promise.all([
      prisma.category.upsert({
        where: { slug: 'web-development' },
        update: {},
        create: { name: 'Web Development', slug: 'web-development' },
      }),
      prisma.category.upsert({
        where: { slug: 'data-science-ai' },
        update: {},
        create: { name: 'Data Science & AI', slug: 'data-science-ai' },
      }),
      prisma.category.upsert({
        where: { slug: 'cloud-devops' },
        update: {},
        create: { name: 'Cloud & DevOps', slug: 'cloud-devops' },
      }),
    ]);

    const [tsSkill, nextSkill, pySkill, mlSkill, dockerSkill] =
      await Promise.all([
        prisma.skill.upsert({
          where: { slug: 'typescript' },
          update: {},
          create: { name: 'TypeScript', slug: 'typescript' },
        }),
        prisma.skill.upsert({
          where: { slug: 'nextjs' },
          update: {},
          create: { name: 'Next.js', slug: 'nextjs' },
        }),
        prisma.skill.upsert({
          where: { slug: 'python' },
          update: {},
          create: { name: 'Python', slug: 'python' },
        }),
        prisma.skill.upsert({
          where: { slug: 'machine-learning' },
          update: {},
          create: { name: 'Machine Learning', slug: 'machine-learning' },
        }),
        prisma.skill.upsert({
          where: { slug: 'docker' },
          update: {},
          create: { name: 'Docker', slug: 'docker' },
        }),
      ]);

    const sampleCourses = [
      {
        title: 'Modern TypeScript for Production Systems',
        slug: 'modern-typescript-production-systems',
        description:
          'Master strict TypeScript patterns, generics, discriminated unions, and full-stack architecture.',
        thumbnailUrl:
          'https://placehold.co/800x450/0f172a/38bdf8?text=TypeScript+Production',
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
          'Build SEO-ready web apps with React Server Components, Tailwind CSS, and NestJS APIs.',
        thumbnailUrl:
          'https://placehold.co/800x450/1e1b4b/a855f7?text=Next.js+App+Router',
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
          'Learn idiomatic Python 3, async FastAPI services, Pydantic validation, and NumPy.',
        thumbnailUrl:
          'https://placehold.co/800x450/052e16/22c55e?text=Python+Foundations',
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
          'Implement TF-IDF content-based filtering, item-item collaborative filtering, and skill-gap ranking.',
        thumbnailUrl:
          'https://placehold.co/800x450/451a03/f59e0b?text=Hybrid+Recommenders',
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
          'Containerize Next.js, NestJS, FastAPI, PostgreSQL, Redis, and Meilisearch cleanly.',
        thumbnailUrl:
          'https://placehold.co/800x450/083344/06b6d4?text=Docker+Mastery',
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
          'Architect resilient microservices with Redis queues, circuit breakers, and structured logging.',
        thumbnailUrl:
          'https://placehold.co/800x450/3b0764/ec4899?text=Cloud+Microservices',
        price: new Prisma.Decimal('89.99'),
        level: CourseLevel.ADVANCED,
        language: 'en',
        instructorId: instructor.id,
        categoryId: cloudCat.id,
        isPublished: true,
        skillIds: [dockerSkill.id, tsSkill.id],
      },
    ];

    const createdCourses = [];
    for (const def of sampleCourses) {
      const { skillIds, ...fields } = def;
      const course = await prisma.course.create({
        data: {
          ...fields,
          skills: { create: skillIds.map((skillId) => ({ skillId })) },
          lessons: {
            create: [
              {
                title: `Introduction to ${fields.title}`,
                contentType: LessonContentType.VIDEO,
                videoUrl:
                  'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
                duration: 480,
                order: 1,
                isPreview: true,
              },
              {
                title: 'Checkpoint Quiz',
                contentType: LessonContentType.QUIZ,
                content: 'Verify your understanding of the core concepts.',
                duration: 300,
                order: 2,
                isPreview: false,
                quiz: {
                  create: {
                    title: `${fields.title} Quiz`,
                    questions: {
                      create: [
                        {
                          questionText:
                            'Which architectural practice improves fault isolation between LMS and ML workloads?',
                          options: [
                            'Separate microservices with REST + fallback',
                            'Disabling authentication',
                            'Storing all data in browser memory',
                            'Skipping database indexes',
                          ],
                          correctOptionIndex: 0,
                          explanation:
                            'Decoupling LMS and Recommender services isolates CPU/RAM-heavy ML workloads and allows graceful fallback.',
                        },
                      ],
                    },
                  },
                },
              },
            ],
          },
        },
      });
      createdCourses.push(course);
    }

    // Seed initial skills & interactions for Demo Student so recommendations work immediately
    await prisma.userSkill.upsert({
      where: { userId_skillId: { userId: student.id, skillId: tsSkill.id } },
      update: { level: 75 },
      create: { userId: student.id, skillId: tsSkill.id, level: 75 },
    });

    await prisma.interaction.createMany({
      data: [
        {
          userId: student.id,
          courseId: createdCourses[0].id,
          type: InteractionType.VIEW,
          metadata: { source: 'seed' },
        },
        {
          userId: student.id,
          courseId: createdCourses[1].id,
          type: InteractionType.CLICK,
          metadata: { slot: 'home' },
        },
        {
          userId: student.id,
          courseId: createdCourses[2].id,
          type: InteractionType.WISHLIST,
          metadata: { source: 'seed' },
        },
      ],
    });

    console.log(`Seeded ${createdCourses.length} sample courses with lessons & quizzes.`);
  } else {
    console.log(`Courses table already has ${existingCourseCount} course(s); skipping course seed.`);
  }
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
