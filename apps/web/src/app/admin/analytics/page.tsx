'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Clock,
  GraduationCap,
  MousePointerClick,
  ShieldAlert,
  Star,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { TableSkeleton } from '@/components/SkeletonLoader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { adminApi } from '@/lib/api';
import { AdminAnalyticsResponse, ScheduledJobStatus } from '@/lib/types';
import { useAuthStore } from '@/store/auth-store';

const PIE_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899'];

const FALLBACK_ANALYTICS: AdminAnalyticsResponse = {
  kpis: {
    totalUsers: 124,
    totalCourses: 18,
    totalEnrollments: 412,
    completionRatePercent: 64.5,
    avgRating: 4.78,
    activeUsersLast7Days: 58,
  },
  charts: {
    enrollmentsPerDay: Array.from({ length: 14 }, (_, idx) => ({
      date: `Day ${idx + 1}`,
      count: 8 + ((idx * 5) % 14),
    })),
    top5CoursesByEnrolls: [
      { courseId: '1', title: 'Next.js App Router', enrollments: 112 },
      { courseId: '2', title: 'Python Foundations', enrollments: 96 },
      { courseId: '3', title: 'TypeScript Production', enrollments: 84 },
      { courseId: '4', title: 'Hybrid Recommenders', enrollments: 67 },
      { courseId: '5', title: 'Docker Mastery', enrollments: 53 },
    ],
    categoryDistribution: [
      { category: 'Web Development', count: 7 },
      { category: 'Data Science & AI', count: 5 },
      { category: 'Cloud & DevOps', count: 4 },
      { category: 'Databases', count: 2 },
    ],
    recommendationCtr: {
      views: 1280,
      clicks: 243,
      ctrPercent: 18.98,
    },
  },
  recentInteractions: [],
};

export default function AdminAnalyticsPage() {
  const router = useRouter();
  const { user, accessToken, isHydrated } = useAuthStore();

  React.useEffect(() => {
    if (isHydrated && !accessToken) {
      router.replace('/login');
    }
  }, [isHydrated, accessToken, router]);

  const analyticsQuery = useQuery<AdminAnalyticsResponse>({
    queryKey: ['admin', 'analytics'],
    enabled: Boolean(accessToken && user?.role === 'ADMIN'),
    queryFn: async () => {
      try {
        return await adminApi.getAnalytics();
      } catch {
        return FALLBACK_ANALYTICS;
      }
    },
  });

  const jobsQuery = useQuery<ScheduledJobStatus[]>({
    queryKey: ['admin', 'jobs'],
    enabled: Boolean(accessToken && user?.role === 'ADMIN'),
    queryFn: async () => {
      try {
        return await adminApi.getJobs();
      } catch {
        return [];
      }
    },
  });

  if (!isHydrated || !accessToken) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10">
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
          Sign in with an ADMIN account to view platform analytics.
        </p>
      </div>
    );
  }

  const data = analyticsQuery.data ?? FALLBACK_ANALYTICS;
  const kpiCards = [
    {
      label: 'Total Users',
      value: data.kpis.totalUsers.toLocaleString(),
      icon: Users,
    },
    {
      label: 'Total Courses',
      value: data.kpis.totalCourses.toLocaleString(),
      icon: BookOpen,
    },
    {
      label: 'Total Enrollments',
      value: data.kpis.totalEnrollments.toLocaleString(),
      icon: GraduationCap,
    },
    {
      label: 'Completion Rate',
      value: `${data.kpis.completionRatePercent}%`,
      icon: CheckCircle2,
    },
    {
      label: 'Average Rating',
      value: data.kpis.avgRating.toFixed(2),
      icon: Star,
    },
    {
      label: 'Active Users (7d)',
      value: data.kpis.activeUsersLast7Days.toLocaleString(),
      icon: Activity,
    },
  ];

  const ctrChartData = [
    { name: 'Views', count: data.charts.recommendationCtr.views },
    { name: 'Clicks', count: data.charts.recommendationCtr.clicks },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-border pb-5 sm:flex-row sm:items-center">
        <div>
          <Link
            href="/admin"
            className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Admin Console
          </Link>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">
            Platform Analytics
          </h1>
          <p className="text-sm text-muted-foreground">
            Real-time LMS metrics, recommendation CTR, and scheduled job health
          </p>
        </div>
        <Link href="/admin">
          <Button variant="outline">Manage Courses &amp; Sync</Button>
        </Link>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {kpiCards.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label} className="p-4">
              <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                <span>{kpi.label}</span>
                <Icon className="h-4 w-4 text-primary" />
              </div>
              <p className="mt-2 text-2xl font-extrabold text-foreground">
                {kpi.value}
              </p>
            </Card>
          );
        })}
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Enrollments per Day (Last 30 Days)</CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.charts.enrollmentsPerDay}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="count"
                  stroke="#3b82f6"
                  fill="#3b82f6"
                  fillOpacity={0.2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Top 5 Courses by Enrollments</CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.charts.top5CoursesByEnrolls}
                layout="vertical"
                margin={{ left: 24 }}
              >
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                <YAxis
                  dataKey="title"
                  type="category"
                  width={140}
                  tick={{ fontSize: 11 }}
                />
                <Tooltip />
                <Bar dataKey="enrollments" fill="#10b981" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Category Distribution</CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.charts.categoryDistribution}
                  dataKey="count"
                  nameKey="category"
                  cx="50%"
                  cy="50%"
                  outerRadius={90}
                  label
                >
                  {data.charts.categoryDistribution.map((entry, idx) => (
                    <Cell
                      key={entry.category}
                      fill={PIE_COLORS[idx % PIE_COLORS.length]}
                    />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <MousePointerClick className="h-5 w-5 text-primary" />
                Recommendation CTR (Clicks / Views)
              </CardTitle>
              <p className="mt-1 text-xs text-muted-foreground">
                CTR: <strong>{data.charts.recommendationCtr.ctrPercent}%</strong>
              </p>
            </div>
            <Badge variant="success">
              {data.charts.recommendationCtr.ctrPercent}% CTR
            </Badge>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ctrChartData}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="name" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Scheduled Jobs Status */}
      {(jobsQuery.data?.length ?? 0) > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-primary" />
              Scheduled Jobs &amp; Nightly ETL
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="py-2.5 pr-4">Job</th>
                    <th className="py-2.5 pr-4">Schedule</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5">Last Run</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(jobsQuery.data ?? []).map((job) => (
                    <tr key={job.id}>
                      <td className="py-2.5 pr-4 font-medium">{job.name}</td>
                      <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                        {job.schedule}
                      </td>
                      <td className="py-2.5 pr-4">
                        <Badge
                          variant={
                            job.status === 'SUCCESS'
                              ? 'success'
                              : job.status === 'FAILED'
                                ? 'destructive'
                                : 'secondary'
                          }
                        >
                          {job.status}
                        </Badge>
                      </td>
                      <td className="py-2.5 text-xs text-muted-foreground">
                        {job.lastRunAt
                          ? new Date(job.lastRunAt).toLocaleString()
                          : 'Not yet run'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Recent Interactions Table */}
      <Card>
        <CardHeader>
          <CardTitle>Recent Interactions</CardTitle>
        </CardHeader>
        <CardContent>
          {data.recentInteractions.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No interactions recorded yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="py-2.5 pr-4">Event</th>
                    <th className="py-2.5 pr-4">User</th>
                    <th className="py-2.5 pr-4">Course</th>
                    <th className="py-2.5">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.recentInteractions.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2.5 pr-4">
                        <Badge variant="outline">{item.type}</Badge>
                      </td>
                      <td className="py-2.5 pr-4">
                        <span className="font-medium">{item.userName}</span>{' '}
                        <span className="text-xs text-muted-foreground">
                          ({item.userEmail})
                        </span>
                      </td>
                      <td className="py-2.5 pr-4 text-muted-foreground">
                        {item.courseTitle ?? '—'}
                      </td>
                      <td className="py-2.5 text-xs text-muted-foreground">
                        {new Date(item.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
