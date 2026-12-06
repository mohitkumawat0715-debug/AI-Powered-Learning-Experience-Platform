'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  Heart,
  RefreshCw,
  Save,
  Sparkles,
  Target,
  User as UserIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { CourseCard } from '@/components/CourseCard';
import { JobReadinessRing } from '@/components/JobReadinessRing';
import {
  CourseDetailSkeleton,
  CourseGridSkeleton,
} from '@/components/SkeletonLoader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { learningApi, recommendationsBffApi, usersApi } from '@/lib/api';
import { mapRecommendedToCard, recommenderApi } from '@/lib/recommender';
import { SkillGapResponse, UserProfile } from '@/lib/types';
import { useAuthStore } from '@/store/auth-store';

const REC_STALE_TIME_MS = 5 * 60 * 1000;

export default function ProfilePage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const {
    user,
    accessToken,
    isHydrated,
    wishlist,
    enrolledCourses,
    setUser,
  } = useAuthStore();

  const [name, setName] = React.useState(user?.name ?? '');
  const [bio, setBio] = React.useState(user?.bio ?? '');
  const [dismissedIds, setDismissedIds] = React.useState<string[]>([]);
  const viewLoggedRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    if (isHydrated && !accessToken) {
      toast.error('Please sign in to view your profile');
      router.replace('/login');
    }
  }, [isHydrated, accessToken, router]);

  const profileQuery = useQuery<UserProfile>({
    queryKey: ['users', 'me'],
    enabled: Boolean(accessToken),
    queryFn: async () => {
      try {
        const fresh = await usersApi.getProfile();
        setUser(fresh);
        return fresh;
      } catch {
        if (user) return user;
        throw new Error('Profile unavailable');
      }
    },
  });

  React.useEffect(() => {
    if (profileQuery.data) {
      setName(profileQuery.data.name);
      setBio(profileQuery.data.bio ?? '');
    }
  }, [profileQuery.data]);

  // SLOT 3: "Close Your Skill Gap" / "Learn Next To Get Job-Ready"
  const skillGapQuery = useQuery<SkillGapResponse | null>({
    queryKey: ['recommendations', 'skill-gap', user?.id],
    enabled: Boolean(user?.id),
    staleTime: REC_STALE_TIME_MS,
    queryFn: async () => {
      try {
        return await recommendationsBffApi.getSkillGap(8);
      } catch {
        try {
          return await recommenderApi.getSkillGap(user!.id, 8);
        } catch {
          return null;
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
        queryKey: ['recommendations', 'skill-gap', user?.id],
      });
      toast.success('Skill-gap recommendations refreshed!');
    },
  });

  const updateMutation = useMutation({
    mutationFn: () =>
      usersApi.updateProfile({
        name: name.trim(),
        bio: bio.trim(),
      }),
    onSuccess: (updated) => {
      setUser(updated);
      toast.success('Profile updated');
    },
    onError: () => {
      toast.error('Could not update profile on server');
    },
  });

  const skillGap = skillGapQuery.data;
  const visibleSkillGapCourses = React.useMemo(
    () =>
      (skillGap?.items ?? [])
        .map(mapRecommendedToCard)
        .filter((c) => !dismissedIds.includes(c.id)),
    [skillGap?.items, dismissedIds],
  );

  // Log VIEW impression for Slot 3
  React.useEffect(() => {
    if (!user || visibleSkillGapCourses.length === 0) return;
    const key = `${user.id}:skill-gap:${visibleSkillGapCourses[0].id}`;
    if (viewLoggedRef.current === key) return;
    viewLoggedRef.current = key;

    void learningApi
      .trackInteraction({
        courseId: visibleSkillGapCourses[0].id,
        type: 'VIEW',
        metadata: {
          slot: 'skill-gap',
          impressionCount: visibleSkillGapCourses.length,
        },
      })
      .catch(() => undefined);
  }, [user, visibleSkillGapCourses]);

  if (!isHydrated || !accessToken) {
    return <CourseDetailSkeleton />;
  }

  const profile = profileQuery.data ?? user;
  const knownSkillEntries = Object.entries(skillGap?.currentSkills ?? {});
  const missingSkills = skillGap?.missingPlatformSkills ?? [];
  const totalSkillCount = knownSkillEntries.length + missingSkills.length;
  const jobReadinessPercent =
    totalSkillCount > 0
      ? Math.round((knownSkillEntries.length / totalSkillCount) * 100)
      : 0;

  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-8 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserIcon className="h-5 w-5 text-primary" />
              Profile Details
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/15 text-lg font-bold text-primary">
                {(profile?.name ?? 'U').slice(0, 1).toUpperCase()}
              </div>
              <div>
                <p className="font-semibold text-foreground">{profile?.name}</p>
                <p className="text-xs text-muted-foreground">{profile?.email}</p>
                <Badge variant="outline" className="mt-1 text-[10px]">
                  {profile?.role}
                </Badge>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                updateMutation.mutate();
              }}
              className="space-y-3 border-t border-border pt-4"
            >
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground">
                  Display Name
                </label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  minLength={2}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground">
                  Bio
                </label>
                <Input
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Tell us about your learning goals..."
                />
              </div>
              <Button
                type="submit"
                size="sm"
                className="w-full"
                disabled={updateMutation.isPending}
              >
                <Save className="h-3.5 w-3.5" />
                {updateMutation.isPending ? 'Saving...' : 'Save Changes'}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* SLOT 3 Summary: Job Readiness Ring + Known vs Missing Skills */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Target className="h-5 w-5 text-primary" />
                Close Your Skill Gap
              </CardTitle>
              <p className="mt-1 text-sm text-muted-foreground">
                Learn Next To Get Job-Ready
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
          </CardHeader>

          <CardContent className="space-y-5">
            {skillGapQuery.isLoading ? (
              <CourseGridSkeleton count={2} />
            ) : (
              <>
                <div className="flex flex-col items-center gap-6 rounded-xl border border-border bg-muted/30 p-5 sm:flex-row">
                  <JobReadinessRing
                    percent={jobReadinessPercent}
                    label={`You are ${jobReadinessPercent}% Job Ready`}
                  />
                  <div className="flex-1 space-y-2 text-sm">
                    <p className="font-medium text-foreground">
                      You know:{' '}
                      <span className="text-emerald-600 dark:text-emerald-400">
                        {knownSkillEntries.length > 0
                          ? knownSkillEntries.map(([s]) => s).join(', ')
                          : 'No verified skills yet'}
                      </span>{' '}
                      | You are missing:{' '}
                      <span className="text-primary">
                        {missingSkills.length > 0
                          ? missingSkills.slice(0, 5).join(', ')
                          : 'All core skills covered!'}
                      </span>{' '}
                      &rarr; Learn these{' '}
                      <strong>{visibleSkillGapCourses.length} courses</strong>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Complete lessons and pass course quizzes to raise your Job Readiness score.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-lg border border-border p-4">
                    <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Your Current Skills
                    </h4>
                    <div className="flex flex-wrap gap-1.5">
                      {knownSkillEntries.length === 0 ? (
                        <span className="text-xs text-muted-foreground">
                          Complete courses &amp; quizzes to build verified skills.
                        </span>
                      ) : (
                        knownSkillEntries.map(([skill, level]) => (
                          <Badge key={skill} variant="success">
                            {skill} ({level}%)
                          </Badge>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="rounded-lg border border-border p-4">
                    <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Missing Skills to Acquire
                    </h4>
                    <div className="flex flex-wrap gap-1.5">
                      {missingSkills.map((skill) => (
                        <Badge key={skill} variant="outline">
                          + {skill}
                        </Badge>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* SLOT 3 Grid: Skill-Gap Courses */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-xl font-bold">
            <Sparkles className="h-5 w-5 text-primary" />
            Learn Next To Get Job-Ready
          </h2>
        </div>

        {skillGapQuery.isLoading ? (
          <CourseGridSkeleton count={4} />
        ) : visibleSkillGapCourses.length === 0 ? (
          <Card className="p-8 text-center">
            <p className="text-sm text-muted-foreground">
              Start exploring courses to generate personalized skill-gap suggestions.
            </p>
            <Link href="/courses">
              <Button variant="outline" className="mt-3">
                Explore Catalog
              </Button>
            </Link>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {visibleSkillGapCourses.map((course) => (
              <CourseCard
                key={course.id}
                course={course}
                slot="skill-gap"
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

      <section className="space-y-4">
        <h2 className="flex items-center gap-2 text-xl font-bold">
          <BookOpen className="h-5 w-5 text-primary" />
          My Enrollments ({enrolledCourses.length})
        </h2>
        {enrolledCourses.length === 0 ? (
          <Card className="p-8 text-center">
            <p className="text-sm text-muted-foreground">
              You haven&apos;t enrolled in any courses yet.
            </p>
            <Link href="/courses">
              <Button variant="outline" className="mt-3">
                Browse Courses
              </Button>
            </Link>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {enrolledCourses.map((course) => (
              <CourseCard
                key={course.id}
                course={course}
                href={`/learn/${course.id}`}
              />
            ))}
          </div>
        )}
      </section>

      <section id="wishlist" className="space-y-4">
        <h2 className="flex items-center gap-2 text-xl font-bold">
          <Heart className="h-5 w-5 text-rose-500" />
          My Wishlist ({wishlist.length})
        </h2>
        {wishlist.length === 0 ? (
          <Card className="p-8 text-center">
            <p className="text-sm text-muted-foreground">
              Save courses using the heart icon to revisit them later.
            </p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {wishlist.map((course) => (
              <CourseCard key={course.id} course={course} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
