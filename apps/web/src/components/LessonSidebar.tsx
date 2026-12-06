'use client';

import {
  CheckCircle2,
  Circle,
  FileText,
  HelpCircle,
  Lock,
  PlayCircle,
} from 'lucide-react';
import { LessonItem } from '@/lib/types';
import { formatDuration } from '@/lib/utils';

interface LessonSidebarProps {
  lessons: LessonItem[];
  activeLessonId: string;
  completedLessonIds: string[];
  onSelectLesson: (lesson: LessonItem) => void;
}

export function LessonSidebar({
  lessons,
  activeLessonId,
  completedLessonIds,
  onSelectLesson,
}: LessonSidebarProps) {
  return (
    <aside className="rounded-xl border border-border bg-card p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Course Content
        </h3>
        <span className="text-xs text-muted-foreground">
          {completedLessonIds.length}/{lessons.length}
        </span>
      </div>

      <div className="space-y-1.5">
        {lessons.map((lesson) => {
          const isCompleted =
            completedLessonIds.includes(lesson.id) ||
            Boolean(lesson.isCompleted);
          const isActive = lesson.id === activeLessonId;
          const isLocked = Boolean(lesson.isLocked);

          const TypeIcon =
            lesson.contentType === 'VIDEO'
              ? PlayCircle
              : lesson.contentType === 'QUIZ'
                ? HelpCircle
                : FileText;

          return (
            <button
              key={lesson.id}
              type="button"
              onClick={() => onSelectLesson(lesson)}
              className={`flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors ${
                isActive
                  ? 'border-primary bg-primary/10'
                  : 'border-transparent hover:bg-accent'
              } ${isLocked ? 'opacity-70' : ''}`}
            >
              {isLocked ? (
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              ) : isCompleted ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
              ) : (
                <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              )}

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">
                  {lesson.order}. {lesson.title}
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <TypeIcon className="h-3 w-3" />
                  <span>{lesson.contentType}</span>
                  <span>&bull;</span>
                  <span>{formatDuration(lesson.duration)}</span>
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </aside>
  );
}
