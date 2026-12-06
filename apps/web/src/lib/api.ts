import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import {
  AdminAnalyticsResponse,
  AuthResponse,
  CourseDetailResponse,
  CourseLevel,
  CourseProgressSummary,
  CourseSearchResponse,
  InteractionHistoryItem,
  LessonItem,
  PaginatedCoursesResponse,
  ProgressUpdateResponse,
  QuizSubmissionResult,
  RecommendationResponse,
  RecommenderSyncResult,
  ScheduledJobStatus,
  SkillGapResponse,
  StudentQuizResponse,
  UserProfile,
  UserRole,
} from './types';

export const TOKEN_STORAGE_KEY = 'lms_access_token';
export const REFRESH_STORAGE_KEY = 'lms_refresh_token';
export const USER_STORAGE_KEY = 'lms_user';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 8000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (typeof window !== 'undefined') {
    const token = window.localStorage.getItem(TOKEN_STORAGE_KEY);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401 && typeof window !== 'undefined') {
      const currentPath = window.location.pathname;
      const isAuthRoute =
        currentPath.startsWith('/login') || currentPath.startsWith('/register');
      if (!isAuthRoute) {
        window.localStorage.removeItem(TOKEN_STORAGE_KEY);
        window.localStorage.removeItem(REFRESH_STORAGE_KEY);
        window.localStorage.removeItem(USER_STORAGE_KEY);
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  },
);

export interface SearchCoursesParams {
  q?: string;
  level?: CourseLevel | '';
  category?: string;
  skills?: string;
  minPrice?: number;
  maxPrice?: number;
  sort?: string;
  page?: number;
  limit?: number;
}

export const authApi = {
  async login(payload: {
    email: string;
    password: string;
  }): Promise<AuthResponse> {
    const { data } = await api.post<AuthResponse>('/auth/login', payload);
    return data;
  },
  async register(payload: {
    name: string;
    email: string;
    password: string;
    role?: UserRole;
  }): Promise<AuthResponse> {
    const { data } = await api.post<AuthResponse>('/auth/register', payload);
    return data;
  },
  async getMe(): Promise<UserProfile> {
    const { data } = await api.get<UserProfile>('/auth/me');
    return data;
  },
};

export const usersApi = {
  async getProfile(): Promise<UserProfile> {
    const { data } = await api.get<UserProfile>('/users/me');
    return data;
  },
  async updateProfile(payload: {
    name?: string;
    bio?: string;
    avatarUrl?: string;
  }): Promise<UserProfile> {
    const { data } = await api.patch<UserProfile>('/users/me', payload);
    return data;
  },
};

export const coursesApi = {
  async list(params?: {
    page?: number;
    limit?: number;
    category?: string;
    level?: CourseLevel;
  }): Promise<PaginatedCoursesResponse> {
    const { data } = await api.get<PaginatedCoursesResponse>('/courses', {
      params,
    });
    return data;
  },
  async search(params: SearchCoursesParams): Promise<CourseSearchResponse> {
    const cleaned = Object.fromEntries(
      Object.entries(params).filter(
        ([, v]) => v !== undefined && v !== null && v !== '',
      ),
    );
    const { data } = await api.get<CourseSearchResponse>('/courses/search', {
      params: cleaned,
    });
    return data;
  },
  async getByIdOrSlug(idOrSlug: string): Promise<CourseDetailResponse> {
    const { data } = await api.get<CourseDetailResponse>(
      `/courses/${encodeURIComponent(idOrSlug)}`,
    );
    return data;
  },
};

export const learningApi = {
  async enroll(courseId: string): Promise<{ id: string; courseId: string }> {
    const { data } = await api.post<{ id: string; courseId: string }>(
      '/enrollments',
      { courseId },
    );
    return data;
  },
  async checkEnrollment(courseId: string): Promise<{
    isEnrolled: boolean;
    status: string | null;
    certificateUrl: string | null;
  }> {
    const { data } = await api.get<{
      isEnrolled: boolean;
      status: string | null;
      certificateUrl: string | null;
    }>(`/enrollments/${encodeURIComponent(courseId)}/check`);
    return data;
  },
  async getCourseLessons(courseId: string): Promise<LessonItem[]> {
    const { data } = await api.get<LessonItem[]>(
      `/courses/${encodeURIComponent(courseId)}/lessons`,
    );
    return data;
  },
  async updateProgress(payload: {
    lessonId: string;
    isCompleted?: boolean;
    watchedSeconds?: number;
  }): Promise<ProgressUpdateResponse> {
    const { data } = await api.post<ProgressUpdateResponse>(
      '/progress/update',
      payload,
    );
    return data;
  },
  async getCourseProgress(courseId: string): Promise<CourseProgressSummary> {
    const { data } = await api.get<CourseProgressSummary>(
      `/progress/course/${encodeURIComponent(courseId)}`,
    );
    return data;
  },
  async getLessonQuiz(lessonId: string): Promise<StudentQuizResponse> {
    const { data } = await api.get<StudentQuizResponse>(
      `/quizzes/lesson/${encodeURIComponent(lessonId)}`,
    );
    return data;
  },
  async submitQuiz(
    quizId: string,
    answers: number[],
  ): Promise<QuizSubmissionResult> {
    const { data } = await api.post<QuizSubmissionResult>(
      `/quizzes/${encodeURIComponent(quizId)}/submit`,
      { answers },
    );
    return data;
  },
  async rateCourse(payload: {
    courseId: string;
    rating: number;
    reviewText?: string;
  }): Promise<{ id: string; rating: number }> {
    const { data } = await api.post<{ id: string; rating: number }>(
      '/ratings',
      payload,
    );
    return data;
  },
  async getMyHistory(limit = 50): Promise<InteractionHistoryItem[]> {
    const { data } = await api.get<InteractionHistoryItem[]>(
      '/interactions/my-history',
      { params: { limit } },
    );
    return data;
  },
  async trackInteraction(payload: {
    courseId: string;
    lessonId?: string;
    type:
      | 'VIEW'
      | 'CLICK'
      | 'WISHLIST'
      | 'ENROLL'
      | 'START_LESSON'
      | 'COMPLETE_LESSON'
      | 'RATE'
      | 'DISLIKE';
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    await api.post('/interactions/track', payload);
  },
};

export const recommendationsBffApi = {
  async getHome(limit = 12): Promise<RecommendationResponse> {
    const { data } = await api.get<RecommendationResponse>(
      '/api/recommendations/home',
      { params: { limit } },
    );
    return data;
  },
  async getSimilar(
    courseId: string,
    limit = 8,
  ): Promise<RecommendationResponse> {
    const { data } = await api.get<RecommendationResponse>(
      `/api/recommendations/similar/${encodeURIComponent(courseId)}`,
      { params: { limit } },
    );
    return data;
  },
  async getSkillGap(limit = 8): Promise<SkillGapResponse> {
    const { data } = await api.get<SkillGapResponse>(
      '/api/recommendations/skill-gap',
      { params: { limit } },
    );
    return data;
  },
  async getTrending(limit = 12): Promise<RecommendationResponse> {
    const { data } = await api.get<RecommendationResponse>('/courses/trending', {
      params: { limit },
    });
    return data;
  },
  async refresh(): Promise<{ status: string; refreshedAt: string }> {
    const { data } = await api.post<{ status: string; refreshedAt: string }>(
      '/api/recommendations/refresh',
    );
    return data;
  },
};

export const adminApi = {
  async syncRecommender(): Promise<RecommenderSyncResult> {
    const { data } = await api.post<RecommenderSyncResult>(
      '/admin/sync-recommender',
    );
    return data;
  },
  async reindexSearch(): Promise<{ indexedCount: number; indexName: string }> {
    const { data } = await api.post<{
      indexedCount: number;
      indexName: string;
    }>('/search/reindex');
    return data;
  },
  async getAnalytics(): Promise<AdminAnalyticsResponse> {
    const { data } = await api.get<AdminAnalyticsResponse>('/admin/analytics');
    return data;
  },
  async getJobs(): Promise<ScheduledJobStatus[]> {
    const { data } = await api.get<ScheduledJobStatus[]>('/admin/jobs');
    return data;
  },
};
