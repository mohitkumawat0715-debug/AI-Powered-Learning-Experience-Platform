'use client';

import { create } from 'zustand';
import {
  REFRESH_STORAGE_KEY,
  TOKEN_STORAGE_KEY,
  USER_STORAGE_KEY,
} from '@/lib/api';
import { CourseCardItem, UserProfile } from '@/lib/types';

const WISHLIST_STORAGE_KEY = 'lms_wishlist_courses';
const ENROLLED_STORAGE_KEY = 'lms_enrolled_courses';

interface EnrolledCourseState extends CourseCardItem {
  completedLessonIds: string[];
  totalLessons: number;
}

interface AuthState {
  user: UserProfile | null;
  accessToken: string | null;
  refreshToken: string | null;
  isHydrated: boolean;
  wishlist: CourseCardItem[];
  enrolledCourses: EnrolledCourseState[];
  hydrate: () => void;
  setAuth: (user: UserProfile, accessToken: string, refreshToken: string) => void;
  setUser: (user: UserProfile) => void;
  logout: () => void;
  toggleWishlist: (course: CourseCardItem) => boolean;
  addEnrolledCourse: (course: CourseCardItem, totalLessons?: number) => void;
  markLessonCompleted: (courseId: string, lessonId: string, totalLessons: number) => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  accessToken: null,
  refreshToken: null,
  isHydrated: false,
  wishlist: [],
  enrolledCourses: [],

  hydrate: () => {
    if (typeof window === 'undefined') return;
    try {
      const accessToken = window.localStorage.getItem(TOKEN_STORAGE_KEY);
      const refreshToken = window.localStorage.getItem(REFRESH_STORAGE_KEY);
      const rawUser = window.localStorage.getItem(USER_STORAGE_KEY);
      const rawWishlist = window.localStorage.getItem(WISHLIST_STORAGE_KEY);
      const rawEnrolled = window.localStorage.getItem(ENROLLED_STORAGE_KEY);

      set({
        accessToken,
        refreshToken,
        user: rawUser ? (JSON.parse(rawUser) as UserProfile) : null,
        wishlist: rawWishlist ? (JSON.parse(rawWishlist) as CourseCardItem[]) : [],
        enrolledCourses: rawEnrolled
          ? (JSON.parse(rawEnrolled) as EnrolledCourseState[])
          : [],
        isHydrated: true,
      });
    } catch {
      set({ isHydrated: true });
    }
  },

  setAuth: (user, accessToken, refreshToken) => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, accessToken);
      window.localStorage.setItem(REFRESH_STORAGE_KEY, refreshToken);
      window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
    }
    set({ user, accessToken, refreshToken, isHydrated: true });
  },

  setUser: (user) => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
    }
    set({ user });
  },

  logout: () => {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
      window.localStorage.removeItem(REFRESH_STORAGE_KEY);
      window.localStorage.removeItem(USER_STORAGE_KEY);
    }
    set({ user: null, accessToken: null, refreshToken: null });
  },

  toggleWishlist: (course) => {
    const existing = get().wishlist;
    const isPresent = existing.some((c) => c.id === course.id);
    const updated = isPresent
      ? existing.filter((c) => c.id !== course.id)
      : [course, ...existing];

    if (typeof window !== 'undefined') {
      window.localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(updated));
    }
    set({ wishlist: updated });
    return !isPresent;
  },

  addEnrolledCourse: (course, totalLessons = 4) => {
    const existing = get().enrolledCourses;
    if (existing.some((c) => c.id === course.id)) return;
    const updated: EnrolledCourseState[] = [
      {
        ...course,
        progressPercent: course.progressPercent ?? 0,
        completedLessonIds: [],
        totalLessons,
      },
      ...existing,
    ];
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(ENROLLED_STORAGE_KEY, JSON.stringify(updated));
    }
    set({ enrolledCourses: updated });
  },

  markLessonCompleted: (courseId, lessonId, totalLessons) => {
    const updated = get().enrolledCourses.map((course) => {
      if (course.id !== courseId) return course;
      const completed = course.completedLessonIds.includes(lessonId)
        ? course.completedLessonIds
        : [...course.completedLessonIds, lessonId];
      const progressPercent = Math.min(
        100,
        Math.round((completed.length / Math.max(totalLessons, 1)) * 100),
      );
      return {
        ...course,
        completedLessonIds: completed,
        totalLessons,
        progressPercent,
      };
    });
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(ENROLLED_STORAGE_KEY, JSON.stringify(updated));
    }
    set({ enrolledCourses: updated });
  },
}));
