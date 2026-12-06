'use client';

import * as React from 'react';
import Link from 'next/link';
import { Heart, Info, Sparkles, Star, Users, X } from 'lucide-react';
import { toast } from 'sonner';
import { learningApi } from '@/lib/api';
import { CourseCardItem } from '@/lib/types';
import { cn, formatPrice } from '@/lib/utils';
import { useAuthStore } from '@/store/auth-store';
import { ProgressBar } from './ProgressBar';
import { Badge } from './ui/badge';

export type RecommendationSlot = 'home' | 'similar' | 'skill-gap';

interface CourseCardProps {
  course: CourseCardItem;
  href?: string;
  slot?: RecommendationSlot;
  anchorCourseId?: string;
  showWhyTooltip?: boolean;
  onDismiss?: (courseId: string) => void;
}

export function CourseCard({
  course,
  href,
  slot,
  anchorCourseId,
  showWhyTooltip = false,
  onDismiss,
}: CourseCardProps) {
  const { user, wishlist, toggleWishlist } = useAuthStore();
  const [tooltipOpen, setTooltipOpen] = React.useState(false);

  const isWishlisted = wishlist.some((item) => item.id === course.id);
  const targetHref = href ?? `/courses/${course.slug}`;

  const thumbnail =
    course.thumbnailUrl ??
    `https://placehold.co/800x450/0f172a/60a5fa?text=${encodeURIComponent(
      course.title.slice(0, 26),
    )}`;

  const handleCardClick = () => {
    if (slot && user) {
      void learningApi
        .trackInteraction({
          courseId: course.id,
          type: 'CLICK',
          metadata: {
            slot,
            ...(anchorCourseId ? { anchorCourseId } : {}),
          },
        })
        .catch(() => undefined);
    }
  };

  const handleToggleWishlist = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const added = toggleWishlist(course);
    toast.success(added ? 'Added to wishlist' : 'Removed from wishlist');
    if (added && user) {
      void learningApi
        .trackInteraction({
          courseId: course.id,
          type: 'WISHLIST',
          metadata: { source: slot ?? 'course_card' },
        })
        .catch(() => undefined);
    }
  };

  const handleDismiss = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (user) {
      void learningApi
        .trackInteraction({
          courseId: course.id,
          type: 'DISLIKE',
          metadata: { slot: slot ?? 'unknown' },
        })
        .catch(() => undefined);
    }
    toast.info('Got it — we will show fewer recommendations like this');
    onDismiss?.(course.id);
  };

  const handleTooltipToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setTooltipOpen((prev) => !prev);
  };

  return (
    <Link
      href={targetHref}
      onClick={handleCardClick}
      className="group relative flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
    >
      <div className="relative aspect-video w-full overflow-hidden bg-muted">
        <img
          src={thumbnail}
          alt={course.title}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
        />

        <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5">
          {onDismiss && (
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Not interested"
              title="Not interested"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-background/85 text-muted-foreground shadow backdrop-blur transition-colors hover:bg-destructive hover:text-destructive-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={handleToggleWishlist}
            aria-label={isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-background/85 text-foreground shadow backdrop-blur transition-colors hover:bg-background"
          >
            <Heart
              className={cn(
                'h-4 w-4',
                isWishlisted ? 'fill-rose-500 text-rose-500' : 'text-foreground',
              )}
            />
          </button>
        </div>

        <Badge
          variant="secondary"
          className="absolute bottom-2.5 left-2.5 bg-background/90 backdrop-blur"
        >
          {course.level}
        </Badge>
      </div>

      <div className="flex flex-1 flex-col justify-between gap-3 p-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="outline" className="text-[11px]">
              {course.category}
            </Badge>
            {course.skills.slice(0, 2).map((skill) => (
              <Badge key={skill} variant="secondary" className="text-[11px]">
                {skill}
              </Badge>
            ))}
          </div>

          <h3 className="line-clamp-2 text-base font-semibold leading-snug text-card-foreground group-hover:text-primary">
            {course.title}
          </h3>

          {course.instructorName && (
            <p className="text-xs text-muted-foreground">
              {course.instructorName}
            </p>
          )}

          {course.reason && showWhyTooltip && (
            <div className="relative inline-block">
              <button
                type="button"
                onClick={handleTooltipToggle}
                onMouseEnter={() => setTooltipOpen(true)}
                onMouseLeave={() => setTooltipOpen(false)}
                className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary hover:bg-primary/20"
              >
                <Info className="h-3 w-3" />
                Why this?
              </button>
              {tooltipOpen && (
                <div
                  role="tooltip"
                  className="absolute bottom-full left-0 z-30 mb-1.5 w-56 rounded-lg border border-border bg-card p-2.5 text-xs text-card-foreground shadow-lg"
                >
                  {course.reason}
                </div>
              )}
            </div>
          )}

          {course.reason && !showWhyTooltip && (
            <p className="flex items-start gap-1 text-xs text-primary/90">
              <Sparkles className="mt-0.5 h-3 w-3 shrink-0" />
              <span className="line-clamp-2">{course.reason}</span>
            </p>
          )}
        </div>

        <div className="space-y-3 pt-1">
          {course.progressPercent !== undefined && (
            <ProgressBar value={course.progressPercent} label="Course Progress" />
          )}

          <div className="flex items-center justify-between border-t border-border pt-3">
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-1 font-semibold text-amber-500">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                {course.rating > 0 ? course.rating.toFixed(1) : 'New'}
              </span>
              <span className="flex items-center gap-1">
                <Users className="h-3.5 w-3.5" />
                {course.enrollmentCount}
              </span>
            </div>

            <span className="text-base font-bold text-foreground">
              {formatPrice(course.price)}
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}
