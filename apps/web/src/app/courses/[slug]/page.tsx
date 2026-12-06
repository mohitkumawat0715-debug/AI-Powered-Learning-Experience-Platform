'use client';

import * as React from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  ChevronDown,
  Clock,
  FileText,
  Globe,
  Heart,
  HelpCircle,
  PlayCircle,
  RefreshCw,
  Star,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { CourseCard } from '@/components/CourseCard';
import {
  CourseDetailSkeleton,
  CourseGridSkeleton,
} from '@/components/SkeletonLoader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { coursesApi, learningApi, recommendationsBffApi } from '@/lib/api';
import { buildFallbackCourseDetail, getCourseCurriculum } from '@/lib/fallback';
import { mapRecommendedToCard, recommenderApi } from '@/lib/recommender';
import { CourseCardItem, CourseDetailResponse } from '@/lib/types';
import { formatDuration, formatPrice } from '@/lib/utils';
import { useAuthStore } from '@/store/auth-store';

const REC_STALE_TIME_MS = 5 * 60 * 1000;

export default function CourseDetailPage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, wishlist, enrolledCourses, toggleWishlist, addEnrolledCourse } =
    useAuthStore();

  const [openLessonId, setOpenLessonId] = React.useState<string | null>(
    'lesson-1',
  );
  const [dismissedIds, setDismissedIds] = React.useState<string[]>([]);
  const viewLoggedRef = React.useRef<string | null>(null);

  const courseQuery = useQuery<CourseDetailResponse>({
    queryKey: ['course', slug],
    queryFn: async () => {
      try {
        return await coursesApi.getByIdOrSlug(slug);
      } catch {
        return buildFallbackCourseDetail(slug);
      }
    },
  });

  const course = courseQuery.data;

  // SLOT 2: "Because You Watched This" / "You May Also Like" (4-8 similar courses)
  const similarQuery = useQuery<CourseCardItem[]>({
    queryKey: ['recommendations', 'similar', course?.id],
    enabled: Boolean(course?.id),
    staleTime: REC_STALE_TIME_MS,
    queryFn: async () => {
      try {
        const res = await recommendationsBffApi.getSimilar(course!.id, 8);
        return res.items.map(mapRecommendedToCard);
      } catch {
        try {
          const direct = await recommenderApi.getSimilar(course!.id, 8);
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
      void queryClient.invalidateQueries({
        queryKey: ['recommendations', 'similar', course?.id],
      });
      toast.success('Similar recommendations refreshed!');
    },
  });

  const visibleSimilar = React.useMemo(
    () =>
      (similarQuery.data ?? [])
        .filter((c) => c.id !== course?.id && !dismissedIds.includes(c.id))
        .slice(0, 8),
    [similarQuery.data, course?.id, dismissedIds],
  );

  // Log VIEW impression for Slot 2 when rendered
  React.useEffect(() => {
    if (!user || !course?.id || visibleSimilar.length === 0) return;
    const key = `${user.id}:${course.id}:similar`;
    if (viewLoggedRef.current === key) return;
    viewLoggedRef.current = key;

    void learningApi
      .trackInteraction({
        courseId: course.id,
        type: 'VIEW',
        metadata: {
          slot: 'similar',
          impressionCount: visibleSimilar.length,
        },
      })
      .catch(() => undefined);
  }, [user, course?.id, visibleSimilar.length]);

  const enrollMutation = useMutation({
    mutationFn: async (courseId: string) => learningApi.enroll(courseId),
    onSuccess: () => {
      if (!course) return;
      addEnrolledCourse(
        {
          id: course.id,
          title: course.title,
          slug: course.slug,
          thumbnailUrl: course.thumbnailUrl,
          price: course.price,
          level: course.level,
          category: course.category.name,
          instructorName: course.instructor.name,
          skills: course.skills.map((s) => s.name),
          rating: course.rating,
          enrollmentCount: course.enrollmentCount + 1,
        },
        Math.max(course.lessonCount, 4),
      );
      toast.success('Enrolled successfully! Opening lesson player...');
      router.push(`/learn/${course.id}`);
    },
    onError: () => {
      if (!course) return;
      addEnrolledCourse(
        {
          id: course.id,
          title: course.title,
          slug: course.slug,
          thumbnailUrl: course.thumbnailUrl,
          price: course.price,
          level: course.level,
          category: course.category.name,
          instructorName: course.instructor.name,
          skills: course.skills.map((s) => s.name),
          rating: course.rating,
          enrollmentCount: course.enrollmentCount,
        },
        Math.max(course.lessonCount, 4),
      );
      toast.info('Opening course player');
      router.push(`/learn/${course.id}`);
    },
  });

  if (courseQuery.isLoading || !course) {
    return <CourseDetailSkeleton />;
  }

  const lessons = getCourseCurriculum(course.title);
  const isEnrolled = enrolledCourses.some((c) => c.id === course.id);
  const isWishlisted = wishlist.some((c) => c.id === course.id);
  const thumbnail =
    course.thumbnailUrl ??
    `https://placehold.co/800x450/0f172a/60a5fa?text=${encodeURIComponent(
      course.title.slice(0, 24),
    )}`;

  const handleEnrollClick = () => {
    if (!user) {
      toast.error('Please sign in to enroll in this course');
      router.push('/login');
      return;
    }
    if (isEnrolled) {
      router.push(`/learn/${course.id}`);
      return;
    }
    enrollMutation.mutate(course.id);
  };

  const handleWishlistClick = () => {
    const added = toggleWishlist({
      id: course.id,
      title: course.title,
      slug: course.slug,
      thumbnailUrl: course.thumbnailUrl,
      price: course.price,
      level: course.level,
      category: course.category.name,
      instructorName: course.instructor.name,
      skills: course.skills.map((s) => s.name),
      rating: course.rating,
      enrollmentCount: course.enrollmentCount,
    });
    toast.success(added ? 'Saved to wishlist' : 'Removed from wishlist');
  };

  return (
    <div className="pb-16">
      <section className="border-b border-border bg-muted/40">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 py-10 sm:px-6 lg:grid-cols-3 lg:px-8">
          <div className="space-y-4 lg:col-span-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="default">{course.category.name}</Badge>
              <Badge variant="secondary">{course.level}</Badge>
              <Badge variant="outline" className="gap-1">
                <Globe className="h-3 w-3" />
                {course.language.toUpperCase()}
              </Badge>
            </div>

            <h1 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
              {course.title}
            </h1>

            <p className="text-base leading-relaxed text-muted-foreground">
              {course.description}
            </p>

            <div className="flex flex-wrap items-center gap-5 pt-2 text-sm text-muted-foreground">
              <span className="flex items-center gap-1 font-semibold text-amber-500">
                <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                {course.rating > 0 ? course.rating.toFixed(1) : 'New'} (
                {course.ratingCount} ratings)
              </span>
              <span className="flex items-center gap-1">
                <Users className="h-4 w-4" />
                {course.enrollmentCount} students
              </span>
              <span className="flex items-center gap-1">
                <BookOpen className="h-4 w-4" />
                Instructor:{' '}
                <strong className="text-foreground">
                  {course.instructor.name}
                </strong>
              </span>
            </div>

            {course.skills.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Skills you&apos;ll gain:
                </span>
                {course.skills.map((skill) => (
                  <Badge key={skill.id} variant="secondary">
                    {skill.name}
                  </Badge>
                ))}
              </div>
            )}
          </div>

          <Card className="overflow-hidden lg:col-span-1">
            <img
              src={thumbnail}
              alt={course.title}
              className="aspect-video w-full object-cover"
            />
            <CardContent className="space-y-4 p-5">
              <div className="flex items-baseline justify-between">
                <span className="text-3xl font-extrabold text-foreground">
                  {formatPrice(course.price)}
                </span>
                <span className="text-xs text-muted-foreground">
                  Full lifetime access
                </span>
              </div>

              <div className="space-y-2.5">
                <Button
                  size="lg"
                  className="w-full"
                  onClick={handleEnrollClick}
                  disabled={enrollMutation.isPending}
                >
                  {enrollMutation.isPending
                    ? 'Enrolling...'
                    : isEnrolled
                      ? 'Go to Course Player'
                      : 'Enroll Now'}
                </Button>
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={handleWishlistClick}
                >
                  <Heart
                    className={`h-4 w-4 ${
                      isWishlisted ? 'fill-rose-500 text-rose-500' : ''
                    }`}
                  />
                  {isWishlisted ? 'In Wishlist' : 'Add to Wishlist'}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      <div className="mx-auto max-w-6xl space-y-12 px-4 pt-10 sm:px-6 lg:px-8">
        <section className="space-y-4">
          <h2 className="text-2xl font-bold">Course Curriculum</h2>
          <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            {lessons.map((lesson) => {
              const isOpen = openLessonId === lesson.id;
              const Icon =
                lesson.contentType === 'VIDEO'
                  ? PlayCircle
                  : lesson.contentType === 'QUIZ'
                    ? HelpCircle
                    : FileText;

              return (
                <div key={lesson.id}>
                  <button
                    type="button"
                    onClick={() =>
                      setOpenLessonId(isOpen ? null : lesson.id)
                    }
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-accent/50"
                  >
                    <div className="flex items-center gap-3">
                      <Icon className="h-4 w-4 shrink-0 text-primary" />
                      <div>
                        <p className="text-sm font-medium text-foreground">
                          {lesson.order}. {lesson.title}
                        </p>
                        <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                          <span>{lesson.contentType}</span>
                          <span>&bull;</span>
                          <span className="flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {formatDuration(lesson.duration)}
                          </span>
                          {lesson.isPreview && (
                            <Badge variant="success" className="text-[10px]">
                              Free Preview
                            </Badge>
                          )}
                        </div>
                      </div>
                    </div>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {isOpen && (
                    <div className="border-t border-border bg-muted/30 px-5 py-3 text-sm text-muted-foreground">
                      {lesson.contentType === 'VIDEO' &&
                        'HD streaming video lesson with playback resume tracking.'}
                      {lesson.contentType === 'TEXT' &&
                        'Structured architectural reading notes and code examples.'}
                      {lesson.contentType === 'PDF' &&
                        'Downloadable PDF reference blueprint and cheat sheet.'}
                      {lesson.contentType === 'QUIZ' &&
                        'Interactive auto-graded MCQ checkpoint to verify skill mastery.'}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* SLOT 2: Because You Watched This / You May Also Like (4-8 Cards Grid) */}
        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-2xl font-bold">
                Because You Watched This &mdash; You May Also Like
              </h2>
              <p className="text-sm text-muted-foreground">
                Similar courses powered by TF-IDF content similarity &amp; learner co-enrollment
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
              Refresh Recommendations
            </Button>
          </div>

          {similarQuery.isLoading ? (
            <CourseGridSkeleton count={4} />
          ) : visibleSimilar.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              No similar courses available right now. Try refreshing recommendations.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {visibleSimilar.map((item) => (
                <CourseCard
                  key={item.id}
                  course={item}
                  slot="similar"
                  anchorCourseId={course.id}
                  showWhyTooltip
                  onDismiss={(id) =>
                    setDismissedIds((prev) =>
                      prev.includes(id) ? prev : [...prev, id],
                    )
                  }
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
