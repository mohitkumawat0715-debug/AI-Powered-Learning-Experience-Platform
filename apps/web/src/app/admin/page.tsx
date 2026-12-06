'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery } from '@tanstack/react-query';
import { BarChart3, Database, RefreshCw, ShieldAlert, Users } from 'lucide-react';
import { toast } from 'sonner';
import { TableSkeleton } from '@/components/SkeletonLoader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { adminApi, coursesApi } from '@/lib/api';
import { FALLBACK_COURSES } from '@/lib/fallback';
import { CourseCardItem } from '@/lib/types';
import { formatPrice } from '@/lib/utils';
import { useAuthStore } from '@/store/auth-store';

export default function AdminPage() {
  const router = useRouter();
  const { user, accessToken, isHydrated } = useAuthStore();

  React.useEffect(() => {
    if (isHydrated && !accessToken) {
      router.replace('/login');
    }
  }, [isHydrated, accessToken, router]);

  const coursesQuery = useQuery<CourseCardItem[]>({
    queryKey: ['admin', 'courses'],
    enabled: Boolean(accessToken && user?.role === 'ADMIN'),
    queryFn: async () => {
      try {
        const res = await coursesApi.list({ page: 1, limit: 50 });
        return res.items.map((c) => ({
          id: c.id,
          title: c.title,
          slug: c.slug,
          price: c.price,
          level: c.level,
          category: c.category.name,
          instructorName: c.instructor.name,
          skills: c.skills.map((s) => s.name),
          rating: c.rating,
          enrollmentCount: c.enrollmentCount,
        }));
      } catch {
        return FALLBACK_COURSES;
      }
    },
  });

  const syncRecommenderMutation = useMutation({
    mutationFn: () => adminApi.syncRecommender(),
    onSuccess: (res) => {
      if (res.status === 'SUCCESS') {
        toast.success(
          `Recommender synced (${res.syncedCount} interactions processed)`,
        );
      } else {
        toast.error(`Sync completed with error: ${res.error ?? 'Unknown error'}`);
      }
    },
    onError: () => {
      toast.error('Failed to trigger recommender sync');
    },
  });

  const reindexMutation = useMutation({
    mutationFn: () => adminApi.reindexSearch(),
    onSuccess: (res) => {
      toast.success(
        `Reindexed ${res.indexedCount} published courses in Meilisearch`,
      );
    },
    onError: () => {
      toast.error('Failed to reindex Meilisearch');
    },
  });

  if (!isHydrated || !accessToken) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10">
        <TableSkeleton rows={6} />
      </div>
    );
  }

  if (user?.role !== 'ADMIN') {
    return (
      <div className="mx-auto flex max-w-lg flex-col items-center justify-center px-4 py-20 text-center">
        <ShieldAlert className="mb-3 h-12 w-12 text-destructive" />
        <h1 className="text-2xl font-bold">Admin Access Required</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Your account role is <strong>{user?.role ?? 'UNKNOWN'}</strong>. Sign in with an
          ADMIN account to manage courses and trigger ML recommender syncs.
        </p>
      </div>
    );
  }

  const courses = coursesQuery.data ?? [];

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-border pb-6 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Admin Console</h1>
          <p className="text-sm text-muted-foreground">
            Manage platform catalog, search index, and FastAPI Hybrid Recommender ETL
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link href="/admin/analytics">
            <Button variant="secondary">
              <BarChart3 className="h-4 w-4" />
              Analytics Dashboard
            </Button>
          </Link>
          <Button
            variant="outline"
            onClick={() => reindexMutation.mutate()}
            disabled={reindexMutation.isPending}
          >
            <Database className="h-4 w-4" />
            {reindexMutation.isPending ? 'Reindexing...' : 'Reindex Meilisearch'}
          </Button>
          <Button
            onClick={() => syncRecommenderMutation.mutate()}
            disabled={syncRecommenderMutation.isPending}
          >
            <RefreshCw
              className={`h-4 w-4 ${
                syncRecommenderMutation.isPending ? 'animate-spin' : ''
              }`}
            />
            {syncRecommenderMutation.isPending
              ? 'Syncing Recommender...'
              : 'Sync Recommender'}
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Published Courses ({courses.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {coursesQuery.isLoading ? (
            <TableSkeleton rows={5} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="py-3 pr-4">Title</th>
                    <th className="py-3 pr-4">Category</th>
                    <th className="py-3 pr-4">Level</th>
                    <th className="py-3 pr-4">Price</th>
                    <th className="py-3 pr-4">Rating</th>
                    <th className="py-3">Enrollments</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {courses.map((course) => (
                    <tr key={course.id} className="hover:bg-muted/40">
                      <td className="py-3 pr-4 font-medium text-foreground">
                        {course.title}
                      </td>
                      <td className="py-3 pr-4 text-muted-foreground">
                        {course.category}
                      </td>
                      <td className="py-3 pr-4">
                        <Badge variant="secondary">{course.level}</Badge>
                      </td>
                      <td className="py-3 pr-4">{formatPrice(course.price)}</td>
                      <td className="py-3 pr-4">{course.rating.toFixed(1)}</td>
                      <td className="py-3">{course.enrollmentCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5 text-primary" />
            Active Session &amp; Roles Overview
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="py-3 pr-4">Name</th>
                  <th className="py-3 pr-4">Email</th>
                  <th className="py-3">Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                <tr>
                  <td className="py-3 pr-4 font-medium">{user.name}</td>
                  <td className="py-3 pr-4 text-muted-foreground">
                    {user.email}
                  </td>
                  <td className="py-3">
                    <Badge variant="default">{user.role}</Badge>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
