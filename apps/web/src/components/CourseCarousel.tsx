'use client';

import * as React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { CourseCard, RecommendationSlot } from './CourseCard';
import { CourseCardItem } from '@/lib/types';
import { Button } from './ui/button';

interface CourseCarouselProps {
  courses: CourseCardItem[];
  slot: RecommendationSlot;
  showWhyTooltip?: boolean;
  onDismiss?: (courseId: string) => void;
}

export function CourseCarousel({
  courses,
  slot,
  showWhyTooltip = true,
  onDismiss,
}: CourseCarouselProps) {
  const scrollRef = React.useRef<HTMLDivElement | null>(null);

  const scrollByCards = (direction: 'left' | 'right') => {
    const el = scrollRef.current;
    if (!el) return;
    const distance = Math.max(el.clientWidth * 0.75, 300);
    el.scrollBy({
      left: direction === 'left' ? -distance : distance,
      behavior: 'smooth',
    });
  };

  return (
    <div className="relative">
      <div className="mb-3 flex items-center justify-end gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={() => scrollByCards('left')}
          aria-label="Scroll recommendations left"
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={() => scrollByCards('right')}
          aria-label="Scroll recommendations right"
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>

      <div
        ref={scrollRef}
        className="flex snap-x snap-mandatory gap-5 overflow-x-auto pb-4 [scrollbar-width:thin]"
      >
        {courses.map((course) => (
          <div
            key={course.id}
            className="w-[280px] shrink-0 snap-start sm:w-[300px]"
          >
            <CourseCard
              course={course}
              slot={slot}
              showWhyTooltip={showWhyTooltip}
              onDismiss={onDismiss}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
