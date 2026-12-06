export type UserRole = 'STUDENT' | 'INSTRUCTOR' | 'ADMIN';
export type CourseLevel = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
export type LessonContentType = 'VIDEO' | 'TEXT' | 'PDF' | 'QUIZ';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatarUrl: string | null;
  bio: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuthResponse {
  user: UserProfile;
  accessToken: string;
  refreshToken: string;
}

export interface CourseCardItem {
  id: string;
  title: string;
  slug: string;
  description?: string;
  thumbnailUrl?: string | null;
  price: number;
  level: CourseLevel;
  category: string;
  instructorName?: string;
  skills: string[];
  rating: number;
  enrollmentCount: number;
  reason?: string;
  progressPercent?: number;
}

export interface CourseDetailResponse {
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
  createdAt: string;
  updatedAt: string;
}

export interface CourseSearchHit {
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
  createdAt: number;
}

export interface CourseSearchResponse {
  items: CourseSearchHit[];
  page: number;
  limit: number;
  totalHits: number;
  totalPages: number;
  engine: 'meilisearch' | 'prisma_fallback';
}

export interface PaginatedCoursesResponse {
  items: CourseDetailResponse[];
  page: number;
  limit: number;
  totalHits: number;
  totalPages: number;
}

export interface RecommendedCourseItem {
  courseId: string;
  title: string;
  slug: string;
  category: string;
  level: CourseLevel;
  skills: string[];
  price: number;
  rating: number;
  enrollmentCount: number;
  score: number;
  reason: string;
}

export interface RecommendationResponse {
  userId?: string | null;
  anchorCourseId?: string | null;
  strategy: string;
  dataSource: string;
  total: number;
  items: RecommendedCourseItem[];
}

export interface SkillGapCourseItem extends RecommendedCourseItem {
  missingSkills: string[];
  matchedWeakSkills: string[];
}

export interface SkillGapResponse {
  userId: string;
  currentSkills: Record<string, number>;
  missingPlatformSkills: string[];
  dataSource: string;
  total: number;
  items: SkillGapCourseItem[];
}

export interface QuizQuestionItem {
  id: string;
  questionText: string;
  options: string[];
  correctOptionIndex: number;
  explanation: string;
}

export interface LessonItem {
  id: string;
  courseId?: string;
  title: string;
  contentType: LessonContentType;
  videoUrl?: string | null;
  content?: string | null;
  duration: number;
  order: number;
  isPreview: boolean;
  isLocked?: boolean;
  hasQuiz?: boolean;
  isCompleted?: boolean;
  watchedSeconds?: number;
  quizQuestions?: QuizQuestionItem[];
}

export interface CertificateRecord {
  id: string;
  userId: string;
  courseId: string;
  certificateUrl: string;
  issuedAt: string;
}

export interface CourseProgressSummary {
  courseId: string;
  totalLessons: number;
  completedLessons: number;
  percent: number;
  completedLessonIds: string[];
  nextLessonToContinue: {
    id: string;
    title: string;
    order: number;
  } | null;
  certificate: CertificateRecord | null;
}

export interface ProgressUpdateResponse {
  progress: {
    id: string;
    lessonId: string;
    isCompleted: boolean;
    watchedSeconds: number;
    completedAt: string | null;
  };
  courseProgress: CourseProgressSummary;
  certificate: CertificateRecord | null;
}

export interface StudentQuizQuestion {
  id: string;
  questionText: string;
  options: string[];
}

export interface StudentQuizResponse {
  id: string;
  lessonId: string;
  title: string;
  questions: StudentQuizQuestion[];
}

export interface GradedQuestionResult {
  questionId: string;
  questionText: string;
  selectedOptionIndex: number;
  correctOptionIndex: number;
  isCorrect: boolean;
  explanation: string | null;
}

export interface QuizSubmissionResult {
  attemptId: string;
  score: number;
  totalQuestions: number;
  percentage: number;
  passed: boolean;
  correctAnswers: GradedQuestionResult[];
  certificate: CertificateRecord | null;
}

export interface InteractionHistoryItem {
  id: string;
  courseId: string | null;
  lessonId: string | null;
  type: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  course: {
    id: string;
    title: string;
    slug: string;
  } | null;
}

export interface RecommenderSyncResult {
  syncedCount: number;
  status: 'SUCCESS' | 'FAILED';
  timestamp: string;
  trigger: 'CRON_DAILY' | 'MANUAL';
  error?: string;
}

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
    type: string;
    userName: string;
    userEmail: string;
    courseTitle: string | null;
    createdAt: string;
  }>;
}

export interface ScheduledJobStatus {
  id: string;
  name: string;
  schedule: string;
  description: string;
  lastRunAt: string | null;
  status: 'IDLE' | 'SUCCESS' | 'FAILED';
  lastCount: number;
}
