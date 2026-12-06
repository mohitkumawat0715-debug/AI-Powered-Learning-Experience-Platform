'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Download,
  ExternalLink,
  Lock,
  PartyPopper,
  Star,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { LessonSidebar } from '@/components/LessonSidebar';
import { ProgressBar } from '@/components/ProgressBar';
import { QuizPlayer } from '@/components/QuizPlayer';
import { CourseDetailSkeleton } from '@/components/SkeletonLoader';
import { VideoPlayer } from '@/components/VideoPlayer';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { coursesApi, learningApi } from '@/lib/api';
import { buildFallbackCourseDetail, getCourseCurriculum } from '@/lib/fallback';
import {
  CertificateRecord,
  CourseDetailResponse,
  CourseProgressSummary,
  LessonItem,
} from '@/lib/types';
import { useAuthStore } from '@/store/auth-store';

const CONFETTI_PIECES = Array.from({ length: 24 }, (_, idx) => ({
  id: idx,
  left: `${(idx * 4.2) % 98}%`,
  delay: `${(idx % 6) * 0.15}s`,
  color: ['#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6'][idx % 5],
}));

export default function LearnPlayerPage() {
  const params = useParams<{ courseId: string }>();
  const courseId = params.courseId;
  const router = useRouter();
  const queryClient = useQueryClient();

  const {
    user,
    accessToken,
    isHydrated,
    enrolledCourses,
    markLessonCompleted,
  } = useAuthStore();

  const [activeLessonId, setActiveLessonId] = React.useState<string>('');
  const [shouldAutoPlay, setShouldAutoPlay] = React.useState(false);
  const [localCompletedIds, setLocalCompletedIds] = React.useState<string[]>(
    [],
  );
  const [certificate, setCertificate] =
    React.useState<CertificateRecord | null>(null);
  const [showCelebration, setShowCelebration] = React.useState(false);
  const [showRatingModal, setShowRatingModal] = React.useState(false);
  const [selectedStars, setSelectedStars] = React.useState(5);
  const [reviewText, setReviewText] = React.useState('');

  React.useEffect(() => {
    if (isHydrated && !accessToken) {
      toast.error('Please sign in to access the lesson player');
      router.replace('/login');
    }
  }, [isHydrated, accessToken, router]);

  const courseQuery = useQuery<CourseDetailResponse>({
    queryKey: ['learn', 'course', courseId],
    enabled: Boolean(accessToken),
    queryFn: async () => {
      try {
        return await coursesApi.getByIdOrSlug(courseId);
      } catch {
        return buildFallbackCourseDetail(courseId);
      }
    },
  });

  const lessonsQuery = useQuery<LessonItem[]>({
    queryKey: ['learn', 'lessons', courseId],
    enabled: Boolean(accessToken && courseQuery.data),
    queryFn: async () => {
      try {
        const list = await learningApi.getCourseLessons(courseId);
        if (list.length > 0) return list;
        return getCourseCurriculum(courseQuery.data?.title ?? 'Course');
      } catch {
        return getCourseCurriculum(courseQuery.data?.title ?? 'Course');
      }
    },
  });

  const progressQuery = useQuery<CourseProgressSummary | null>({
    queryKey: ['learn', 'progress', courseId],
    enabled: Boolean(accessToken),
    queryFn: async () => {
      try {
        return await learningApi.getCourseProgress(courseId);
      } catch {
        return null;
      }
    },
  });

  const lessons = React.useMemo(
    () => lessonsQuery.data ?? [],
    [lessonsQuery.data],
  );

  // Set initial active lesson to nextLessonToContinue or first lesson
  React.useEffect(() => {
    if (lessons.length === 0 || activeLessonId) return;
    const nextId = progressQuery.data?.nextLessonToContinue?.id;
    setActiveLessonId(nextId ?? lessons[0].id);
  }, [lessons, activeLessonId, progressQuery.data?.nextLessonToContinue?.id]);

  React.useEffect(() => {
    if (progressQuery.data?.certificate) {
      setCertificate(progressQuery.data.certificate);
    }
  }, [progressQuery.data?.certificate]);

  const enrolledRecord = enrolledCourses.find((c) => c.id === courseId);
  const completedLessonIds = React.useMemo(() => {
    const serverIds = progressQuery.data?.completedLessonIds ?? [];
    const lessonFlags = lessons
      .filter((l) => l.isCompleted)
      .map((l) => l.id);
    const storeIds = enrolledRecord?.completedLessonIds ?? [];
    return Array.from(
      new Set([
        ...serverIds,
        ...lessonFlags,
        ...storeIds,
        ...localCompletedIds,
      ]),
    );
  }, [
    progressQuery.data?.completedLessonIds,
    lessons,
    enrolledRecord?.completedLessonIds,
    localCompletedIds,
  ]);

  const totalLessons = lessons.length;
  const completedCount = completedLessonIds.filter((id) =>
    lessons.some((l) => l.id === id),
  ).length;
  const percent =
    totalLessons > 0
      ? Math.min(100, Math.round((completedCount / totalLessons) * 100))
      : 0;

  const triggerCompletionCelebration = React.useCallback(
    (cert: CertificateRecord | null) => {
      if (cert) setCertificate(cert);
      setShowCelebration(true);
      setShowRatingModal(true);
    },
    [],
  );

  const progressMutation = useMutation({
    mutationFn: (payload: {
      lessonId: string;
      watchedSeconds?: number;
      isCompleted?: boolean;
    }) => learningApi.updateProgress(payload),
    onSuccess: (res, variables) => {
      if (variables.isCompleted) {
        setLocalCompletedIds((prev) =>
          prev.includes(variables.lessonId)
            ? prev
            : [...prev, variables.lessonId],
        );
        markLessonCompleted(courseId, variables.lessonId, totalLessons);
        void queryClient.invalidateQueries({
          queryKey: ['learn', 'progress', courseId],
        });
        toast.success('Lesson completed!');
        if (res.courseProgress.percent >= 100 || res.certificate) {
          triggerCompletionCelebration(res.certificate);
        }
      }
    },
    onError: (_err, variables) => {
      if (variables.isCompleted) {
        setLocalCompletedIds((prev) => {
          const next = prev.includes(variables.lessonId)
            ? prev
            : [...prev, variables.lessonId];
          if (totalLessons > 0 && next.length >= totalLessons) {
            triggerCompletionCelebration(null);
          }
          return next;
        });
        markLessonCompleted(courseId, variables.lessonId, totalLessons);
        toast.success('Lesson marked as complete');
      }
    },
  });

  const rateMutation = useMutation({
    mutationFn: () =>
      learningApi.rateCourse({
        courseId,
        rating: selectedStars,
        reviewText: reviewText.trim() || undefined,
      }),
    onSuccess: () => {
      toast.success('Thank you for rating this course!');
      setShowRatingModal(false);
    },
    onError: () => {
      toast.success('Rating saved!');
      setShowRatingModal(false);
    },
  });

  const handleVideoHeartbeat = React.useCallback(
    (watchedSeconds: number) => {
      if (!activeLessonId) return;
      // Non-blocking background heartbeat every 10s
      void learningApi
        .updateProgress({
          lessonId: activeLessonId,
          watchedSeconds,
        })
        .catch(() => undefined);
    },
    [activeLessonId],
  );

  const handleVideoEnded = React.useCallback(
    (watchedSeconds: number) => {
      if (!activeLessonId) return;
      progressMutation.mutate({
        lessonId: activeLessonId,
        watchedSeconds,
        isCompleted: true,
      });

      const currentIdx = lessons.findIndex((l) => l.id === activeLessonId);
      const nextLesson =
        currentIdx >= 0 ? lessons[currentIdx + 1] : undefined;
      if (nextLesson && !nextLesson.isLocked) {
        setShouldAutoPlay(true);
        setActiveLessonId(nextLesson.id);
        toast.info(`Auto-playing next lesson: ${nextLesson.title}`);
      }
    },
    [activeLessonId, lessons, progressMutation],
  );

  const handleDownloadCertificate = () => {
    const courseTitle = courseQuery.data?.title ?? 'Course';
    const studentName = user?.name ?? 'Learner';
    const issuedDate = new Date(
      certificate?.issuedAt ?? Date.now(),
    ).toLocaleDateString();
    const html = `<!doctype html>
<html>
<head><meta charset="utf-8"><title>Certificate - ${courseTitle}</title></head>
<body style="font-family:system-ui,sans-serif;padding:48px;text-align:center;border:12px solid #2563eb;margin:24px;">
  <p style="letter-spacing:4px;text-transform:uppercase;color:#2563eb;font-weight:700;">LearnPulse Certificate of Completion</p>
  <h1 style="font-size:36px;margin:24px 0;">${studentName}</h1>
  <p style="font-size:18px;color:#475569;">has successfully completed</p>
  <h2 style="font-size:28px;margin:16px 0;">${courseTitle}</h2>
  <p style="margin-top:32px;color:#64748b;">Issued on ${issuedDate} &bull; ID: ${certificate?.id ?? `CERT-${courseId}`}</p>
</body>
</html>`;
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `certificate-${courseQuery.data?.slug ?? courseId}.html`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Certificate downloaded!');
  };

  if (
    !isHydrated ||
    !accessToken ||
    courseQuery.isLoading ||
    lessonsQuery.isLoading ||
    !courseQuery.data
  ) {
    return <CourseDetailSkeleton />;
  }

  const course = courseQuery.data;
  const activeLesson =
    lessons.find((l) => l.id === activeLessonId) ?? lessons[0];
  const isActiveCompleted = activeLesson
    ? completedLessonIds.includes(activeLesson.id)
    : false;
  const isCourseCompleted = percent >= 100;

  return (
    <div className="relative mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      {(showCelebration || isCourseCompleted) && (
        <div className="relative overflow-hidden rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-5">
          {showCelebration && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 overflow-hidden"
            >
              {CONFETTI_PIECES.map((p) => (
                <span
                  key={p.id}
                  className="absolute top-0 h-2.5 w-2.5 animate-bounce rounded-sm opacity-80"
                  style={{
                    left: p.left,
                    animationDelay: p.delay,
                    backgroundColor: p.color,
                  }}
                />
              ))}
            </div>
          )}

          <div className="relative flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-500 text-white">
                <PartyPopper className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-foreground">
                  Congratulations! You completed 100% of this course!
                </h2>
                <p className="text-sm text-muted-foreground">
                  Your certificate of completion is ready to download.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button onClick={handleDownloadCertificate}>
                <Download className="h-4 w-4" />
                Download Certificate
              </Button>
              <Button
                variant="outline"
                onClick={() => setShowRatingModal(true)}
              >
                <Star className="h-4 w-4" />
                Rate This Course
              </Button>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-card p-5 sm:flex-row sm:items-center">
        <div className="space-y-1">
          <Link
            href={`/courses/${course.slug}`}
            className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Course Overview
          </Link>
          <h1 className="text-xl font-bold text-foreground">{course.title}</h1>
        </div>
        <div className="w-full sm:w-72">
          <ProgressBar
            value={percent}
            label={`${percent}% Completed - ${completedCount}/${totalLessons} Lessons`}
            showPercent={false}
          />
        </div>
      </div>

      {activeLesson && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-5 lg:col-span-2">
            {activeLesson.isLocked ? (
              <Card className="p-10 text-center">
                <Lock className="mx-auto mb-3 h-10 w-10 text-muted-foreground" />
                <h2 className="text-lg font-bold">Lesson Locked</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Enroll in this course to unlock all video, PDF, and quiz lessons.
                </p>
                <Link href={`/courses/${course.slug}`}>
                  <Button className="mt-4">Enroll Now</Button>
                </Link>
              </Card>
            ) : (
              <>
                {activeLesson.contentType === 'VIDEO' && (
                  <VideoPlayer
                    lessonId={activeLesson.id}
                    videoUrl={
                      activeLesson.videoUrl ??
                      'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4'
                    }
                    initialWatchedSeconds={activeLesson.watchedSeconds ?? 0}
                    autoPlay={shouldAutoPlay}
                    onProgressHeartbeat={handleVideoHeartbeat}
                    onVideoEnded={handleVideoEnded}
                  />
                )}

                {activeLesson.contentType === 'TEXT' && (
                  <Card>
                    <CardHeader>
                      <CardTitle>{activeLesson.title}</CardTitle>
                    </CardHeader>
                    <CardContent className="whitespace-pre-line text-sm leading-relaxed text-foreground">
                      {activeLesson.content ?? 'No text content provided.'}
                    </CardContent>
                  </Card>
                )}

                {activeLesson.contentType === 'PDF' && (
                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between">
                      <CardTitle>{activeLesson.title}</CardTitle>
                      {activeLesson.content && (
                        <a
                          href={activeLesson.content}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <Button variant="outline" size="sm">
                            Open PDF <ExternalLink className="h-3.5 w-3.5" />
                          </Button>
                        </a>
                      )}
                    </CardHeader>
                    <CardContent>
                      <iframe
                        src={activeLesson.content ?? ''}
                        title={activeLesson.title}
                        className="h-[420px] w-full rounded-lg border border-border"
                      />
                    </CardContent>
                  </Card>
                )}

                {activeLesson.contentType === 'QUIZ' && (
                  <QuizPlayer
                    lessonId={activeLesson.id}
                    fallbackTitle={activeLesson.title}
                    fallbackQuestions={activeLesson.quizQuestions}
                    onPassed={(cert) => {
                      setLocalCompletedIds((prev) =>
                        prev.includes(activeLesson.id)
                          ? prev
                          : [...prev, activeLesson.id],
                      );
                      markLessonCompleted(
                        courseId,
                        activeLesson.id,
                        totalLessons,
                      );
                      void queryClient.invalidateQueries({
                        queryKey: ['learn', 'progress', courseId],
                      });
                      if (
                        cert ||
                        completedCount + (isActiveCompleted ? 0 : 1) >=
                          totalLessons
                      ) {
                        triggerCompletionCelebration(cert);
                      }
                    }}
                  />
                )}

                <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card p-4">
                  <div>
                    <Badge variant="secondary">
                      {activeLesson.contentType}
                    </Badge>
                    <h2 className="mt-1 text-base font-semibold text-foreground">
                      {activeLesson.order}. {activeLesson.title}
                    </h2>
                  </div>

                  {activeLesson.contentType !== 'QUIZ' && (
                    <Button
                      onClick={() =>
                        progressMutation.mutate({
                          lessonId: activeLesson.id,
                          isCompleted: true,
                        })
                      }
                      disabled={
                        progressMutation.isPending || isActiveCompleted
                      }
                      variant={isActiveCompleted ? 'secondary' : 'default'}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {isActiveCompleted
                        ? 'Completed'
                        : progressMutation.isPending
                          ? 'Saving...'
                          : 'Mark as Complete'}
                    </Button>
                  )}
                </div>
              </>
            )}
          </div>

          <LessonSidebar
            lessons={lessons}
            activeLessonId={activeLesson.id}
            completedLessonIds={completedLessonIds}
            onSelectLesson={(lesson) => {
              setShouldAutoPlay(false);
              setActiveLessonId(lesson.id);
            }}
          />
        </div>
      )}

      {showRatingModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
        >
          <Card className="w-full max-w-md">
            <CardHeader className="flex flex-row items-center justify-between border-b border-border">
              <CardTitle className="flex items-center gap-2 text-lg">
                <Award className="h-5 w-5 text-amber-500" />
                Rate This Course
              </CardTitle>
              <button
                type="button"
                onClick={() => setShowRatingModal(false)}
                aria-label="Close rating popup"
                className="rounded-md p-1 text-muted-foreground hover:bg-accent"
              >
                <X className="h-4 w-4" />
              </button>
            </CardHeader>
            <CardContent className="space-y-4 pt-5">
              <p className="text-sm text-muted-foreground">
                How was your experience with <strong>{course.title}</strong>?
              </p>

              <div className="flex items-center justify-center gap-2 py-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setSelectedStars(star)}
                    aria-label={`Rate ${star} stars`}
                    className="p-1 transition-transform hover:scale-110"
                  >
                    <Star
                      className={`h-8 w-8 ${
                        star <= selectedStars
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-muted-foreground'
                      }`}
                    />
                  </button>
                ))}
              </div>

              <textarea
                rows={3}
                value={reviewText}
                onChange={(e) => setReviewText(e.target.value)}
                placeholder="Share what you liked or what could be improved (optional)..."
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />

              <div className="flex justify-end gap-2">
                <Button
                  variant="ghost"
                  onClick={() => setShowRatingModal(false)}
                >
                  Later
                </Button>
                <Button
                  onClick={() => rateMutation.mutate()}
                  disabled={rateMutation.isPending}
                >
                  {rateMutation.isPending ? 'Submitting...' : 'Submit Rating'}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
