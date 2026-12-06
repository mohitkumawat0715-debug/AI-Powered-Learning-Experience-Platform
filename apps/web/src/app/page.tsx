'use client';

import * as React from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Cloud,
  Code2,
  Cpu,
  Database,
  Flame,
  GraduationCap,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { CourseCard } from '@/components/CourseCard';
import { CourseCarousel } from '@/components/CourseCarousel';
import { CourseGridSkeleton } from '@/components/SkeletonLoader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { learningApi, recommendationsBffApi } from '@/lib/api';
import { mapRecommendedToCard, recommenderApi } from '@/lib/recommender';
import { CourseCardItem } from '@/lib/types';
import { useAuthStore } from '@/store/auth-store';

const REC_STALE_TIME_MS = 5 * 60 * 1000;

const CATEGORIES = [
  {
    name: 'Web Development',
    description: 'TypeScript, React, Next.js & NestJS',
    icon: Code2,
  },
  {
    name: 'Data Science & AI',
    description: 'Python, FastAPI, ML & Recommenders',
    icon: Cpu,
  },
  {
    name: 'Cloud & DevOps',
    description: 'Docker, Microservices & Observability',
    icon: Cloud,
  },
  {
    name: 'Databases',
    description: 'PostgreSQL, Prisma & Query Tuning',
    icon: Database,
  },
];

export default function HomePage() {
  const queryClient = useQueryClient();
  const { user, enrolledCourses } = useAuthStore();
  const [dismissedIds, setDismissedIds] = React.useState<string[]>([]);
  const viewLoggedRef = React.useRef<string | null>(null);

  // SLOT 1: Personalized "Recommended For You" (logged-in) or "Trending Now" (guest)
  const homeRecsQuery = useQuery<CourseCardItem[]>({
    queryKey: ['recommendations', 'home', user?.id ?? 'guest'],
    staleTime: REC_STALE_TIME_MS,
    queryFn: async () => {
      try {
        const res = await recommendationsBffApi.getHome(12);
        return res.items.map(mapRecommendedToCard);
      } catch {
        try {
          const direct = user?.id
            ? await recommenderApi.getForUser(user.id, 12)
            : await recommenderApi.getTrending(12);
          return direct.items.map(mapRecommendedToCard);
        } catch {
          return [];
        }
      }
    },
  });

  const anchorCourse = enrolledCourses[0] ?? null;
  const anchorCourseId = anchorCourse?.id ?? null;

  const becauseWatchedQuery = useQuery<CourseCardItem[]>({
    queryKey: ['recommendations', 'home-similar', anchorCourseId],
    enabled: Boolean(user?.id && anchorCourseId),
    staleTime: REC_STALE_TIME_MS,
    queryFn: async () => {
      try {
        const res = await recommendationsBffApi.getSimilar(anchorCourseId!, 8);
        return res.items.map(mapRecommendedToCard);
      } catch {
        try {
          const direct = await recommenderApi.getSimilar(anchorCourseId!, 8);
          return direct.items.map(mapRecommendedToCard);
        } catch {
          return [];
        }
      }
    },
  });

  const refreshMutation = useMutation({
    mutationFn: async () => {
      try {
        await recommenderApi.refresh();
      } catch {
        await recommendationsBffApi.refresh();
      }
    },
    onSuccess: () => {
      setDismissedIds([]);
      void queryClient.invalidateQueries({ queryKey: ['recommendations'] });
      toast.success('Recommendations refreshed!');
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: ['recommendations'] });
      toast.info('Reloaded recommendations');
    },
  });

  const visibleHomeRecs = React.useMemo(
    () =>
      (homeRecsQuery.data ?? []).filter((c) => !dismissedIds.includes(c.id)),
    [homeRecsQuery.data, dismissedIds],
  );

  // Log VIEW impression event for CTR when Slot 1 renders for a signed-in user
  React.useEffect(() => {
    if (!user || visibleHomeRecs.length === 0) return;
    const key = `${user.id}:${visibleHomeRecs[0].id}`;
    if (viewLoggedRef.current === key) return;
    viewLoggedRef.current = key;

    void learningApi
      .trackInteraction({
        courseId: visibleHomeRecs[0].id,
        type: 'VIEW',
        metadata: {
          slot: 'home',
          impressionCount: visibleHomeRecs.length,
        },
      })
      .catch(() => undefined);
  }, [user, visibleHomeRecs]);

  const handleDismiss = (courseId: string) => {
    setDismissedIds((prev) =>
      prev.includes(courseId) ? prev : [...prev, courseId],
    );
  };

  if (user) {
    return (
      <div className="mx-auto max-w-7xl space-y-12 px-4 py-8 sm:px-6 lg:px-8">
        <section className="rounded-2xl border border-border bg-gradient-to-r from-primary/10 via-primary/5 to-transparent p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="space-y-1.5">
              <Badge variant="default" className="gap-1">
                <Sparkles className="h-3 w-3" />
                Personalized Feed
              </Badge>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Welcome back, {user.name}
              </h1>
              <p className="text-sm text-muted-foreground">
                Curated by our hybrid ML engine based on your courses, skills, and learning goals.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                onClick={() => refreshMutation.mutate()}
                disabled={refreshMutation.isPending}
              >
                <RefreshCw
                  className={`h-4 w-4 ${
                    refreshMutation.isPending ? 'animate-spin' : ''
                  }`}
                />
                Refresh Recommendations
              </Button>
              <Link href="/profile">
                <Button>Close Your Skill Gap</Button>
              </Link>
            </div>
          </div>
        </section>

        {enrolledCourses.length > 0 && (
          <section className="space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-xl font-bold">
                <GraduationCap className="h-5 w-5 text-primary" />
                Continue Learning
              </h2>
              <Link
                href="/profile"
                className="flex items-center gap-1 text-sm font-medium text-primary hover:underline"
              >
                All enrollments <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {enrolledCourses.slice(0, 4).map((course) => (
                <CourseCard
                  key={course.id}
                  course={course}
                  href={`/learn/${course.id}`}
                />
              ))}
            </div>
          </section>
        )}

        {/* SLOT 1: Recommended For You (Horizontal Scroll Carousel) */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-xl font-bold">
                <Sparkles className="h-5 w-5 text-primary" />
                Recommended For You
              </h2>
              <p className="text-xs text-muted-foreground">
                Hover &ldquo;Why this?&rdquo; for personalized explanations or dismiss with &times;
              </p>
            </div>
            <Link
              href="/courses"
              className="flex items-center gap-1 text-sm font-medium text-primary hover:underline"
            >
              Explore catalog <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {homeRecsQuery.isLoading ? (
            <CourseGridSkeleton count={4} />
          ) : visibleHomeRecs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-10 text-center">
              <p className="text-base font-medium text-foreground">
                Start exploring to get personalized picks
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Browse courses, watch previews, or add topics to your wishlist to train your feed.
              </p>
              <Link href="/courses">
                <Button variant="outline" className="mt-4">
                  Explore Courses
                </Button>
              </Link>
            </div>
          ) : (
            <CourseCarousel
              courses={visibleHomeRecs}
              slot="home"
              showWhyTooltip
              onDismiss={handleDismiss}
            />
          )}
        </section>

        {anchorCourse && (becauseWatchedQuery.data?.length ?? 0) > 0 && (
          <section className="space-y-4">
            <h2 className="text-xl font-bold">
              Because You Watched{' '}
              <span className="text-primary">{anchorCourse.title}</span>
            </h2>
            <CourseCarousel
              courses={(becauseWatchedQuery.data ?? []).filter(
                (c) => !dismissedIds.includes(c.id),
              )}
              slot="similar"
              showWhyTooltip
              onDismiss={handleDismiss}
            />
          </section>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-16 pb-16">
      <section className="border-b border-border bg-gradient-to-b from-primary/10 via-background to-background">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
          <div className="mx-auto max-w-3xl space-y-6 text-center">
            <Badge variant="default" className="gap-1.5 px-3 py-1">
              <Sparkles className="h-3.5 w-3.5" />
              AI-Powered Learning &amp; Skill-Gap Discovery
            </Badge>
            <h1 className="text-4xl font-extrabold tracking-tight text-foreground sm:text-5xl">
              Master In-Demand Engineering Skills Faster
            </h1>
            <p className="text-base text-muted-foreground sm:text-lg">
              Learn from industry architects with hands-on video lessons, interactive quizzes,
              instant typo-tolerant search, and hybrid ML course recommendations.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link href="/courses">
                <Button size="lg">
                  Explore Courses <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link href="/register">
                <Button size="lg" variant="outline">
                  Start Free Account
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* SLOT 1 (Guest): Trending Now Carousel */}
      <section className="mx-auto max-w-7xl space-y-4 px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-2xl font-bold">
              <Flame className="h-6 w-6 text-amber-500" />
              Trending Now
            </h2>
            <p className="text-sm text-muted-foreground">
              Most active courses over the last 7 days — sign in for personalized picks
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => refreshMutation.mutate()}
            disabled={refreshMutation.isPending}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${
                refreshMutation.isPending ? 'animate-spin' : ''
              }`}
            />
            Refresh
          </Button>
        </div>

        {homeRecsQuery.isLoading ? (
          <CourseGridSkeleton count={4} />
        ) : visibleHomeRecs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-10 text-center">
            <p className="text-base font-medium text-foreground">
              Start exploring to get personalized picks
            </p>
            <Link href="/courses">
              <Button variant="outline" className="mt-3">
                Browse Catalog
              </Button>
            </Link>
          </div>
        ) : (
          <CourseCarousel
            courses={visibleHomeRecs}
            slot="home"
            showWhyTooltip
            onDismiss={handleDismiss}
          />
        )}
      </section>

      <section className="mx-auto max-w-7xl space-y-6 px-4 sm:px-6 lg:px-8">
        <div>
          <h2 className="text-2xl font-bold">Explore Top Categories</h2>
          <p className="text-sm text-muted-foreground">
            Jump straight into curated learning tracks
          </p>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            return (
              <Link
                key={cat.name}
                href={`/courses?category=${encodeURIComponent(cat.name)}`}
                className="group rounded-xl border border-border bg-card p-5 transition-all hover:border-primary hover:shadow-md"
              >
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="font-semibold text-foreground group-hover:text-primary">
                  {cat.name}
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  {cat.description}
                </p>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
