'use client';

import { cn } from '@/lib/utils';

export function SkeletonBox({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'animate-pulse rounded-md bg-muted',
        className,
      )}
    />
  );
}

export function CourseCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      <SkeletonBox className="aspect-video w-full rounded-none" />
      <div className="space-y-3 p-4">
        <div className="flex gap-2">
          <SkeletonBox className="h-5 w-20 rounded-full" />
          <SkeletonBox className="h-5 w-16 rounded-full" />
        </div>
        <SkeletonBox className="h-5 w-4/5" />
        <SkeletonBox className="h-4 w-2/3" />
        <div className="flex items-center justify-between pt-2">
          <SkeletonBox className="h-4 w-20" />
          <SkeletonBox className="h-5 w-14" />
        </div>
      </div>
    </div>
  );
}

export function CourseGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {Array.from({ length: count }).map((_, idx) => (
        <CourseCardSkeleton key={idx} />
      ))}
    </div>
  );
}

export function CourseDetailSkeleton() {
  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <SkeletonBox className="h-8 w-3/4" />
          <SkeletonBox className="h-4 w-full" />
          <SkeletonBox className="h-4 w-5/6" />
          <SkeletonBox className="h-64 w-full rounded-xl" />
        </div>
        <div className="space-y-4 rounded-xl border border-border p-5">
          <SkeletonBox className="aspect-video w-full rounded-lg" />
          <SkeletonBox className="h-8 w-24" />
          <SkeletonBox className="h-11 w-full" />
        </div>
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, idx) => (
        <SkeletonBox key={idx} className="h-12 w-full" />
      ))}
    </div>
  );
}
