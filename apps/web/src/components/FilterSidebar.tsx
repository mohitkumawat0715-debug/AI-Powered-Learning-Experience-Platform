'use client';

import { Filter, RotateCcw } from 'lucide-react';
import { CourseLevel } from '@/lib/types';
import { Button } from './ui/button';
import { Input } from './ui/input';

export interface CatalogFilters {
  level: CourseLevel | '';
  category: string;
  skills: string[];
  minPrice: string;
  maxPrice: string;
}

interface FilterSidebarProps {
  filters: CatalogFilters;
  onChange: (next: CatalogFilters) => void;
  onReset: () => void;
}

const LEVELS: CourseLevel[] = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'];
const CATEGORIES = [
  'Web Development',
  'Data Science & AI',
  'Cloud & DevOps',
  'Databases',
];
const SKILLS = [
  'TypeScript',
  'Next.js',
  'Python',
  'Machine Learning',
  'Docker',
  'PostgreSQL',
  'FastAPI',
];

export function FilterSidebar({
  filters,
  onChange,
  onReset,
}: FilterSidebarProps) {
  const toggleSkill = (skill: string) => {
    const exists = filters.skills.includes(skill);
    const skills = exists
      ? filters.skills.filter((s) => s !== skill)
      : [...filters.skills, skill];
    onChange({ ...filters, skills });
  };

  return (
    <aside className="space-y-6 rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 font-semibold text-foreground">
          <Filter className="h-4 w-4 text-primary" />
          <span>Filters</span>
        </div>
        <Button variant="ghost" size="sm" onClick={onReset} className="h-7 px-2">
          <RotateCcw className="h-3.5 w-3.5" />
          Reset
        </Button>
      </div>

      <div className="space-y-2.5">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Level
        </h4>
        <div className="flex flex-col gap-1.5">
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input
              type="radio"
              name="level"
              checked={filters.level === ''}
              onChange={() => onChange({ ...filters, level: '' })}
              className="accent-primary"
            />
            <span>All Levels</span>
          </label>
          {LEVELS.map((level) => (
            <label
              key={level}
              className="flex cursor-pointer items-center gap-2 text-sm"
            >
              <input
                type="radio"
                name="level"
                checked={filters.level === level}
                onChange={() => onChange({ ...filters, level })}
                className="accent-primary"
              />
              <span className="capitalize">{level.toLowerCase()}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="space-y-2.5">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Category
        </h4>
        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => onChange({ ...filters, category: '' })}
            className={`rounded-md px-2.5 py-1.5 text-left text-sm transition-colors ${
              filters.category === ''
                ? 'bg-primary text-primary-foreground font-medium'
                : 'hover:bg-accent'
            }`}
          >
            All Categories
          </button>
          {CATEGORIES.map((category) => (
            <button
              key={category}
              type="button"
              onClick={() =>
                onChange({
                  ...filters,
                  category: filters.category === category ? '' : category,
                })
              }
              className={`rounded-md px-2.5 py-1.5 text-left text-sm transition-colors ${
                filters.category === category
                  ? 'bg-primary text-primary-foreground font-medium'
                  : 'hover:bg-accent'
              }`}
            >
              {category}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2.5">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Price Range ($)
        </h4>
        <div className="grid grid-cols-2 gap-2">
          <Input
            type="number"
            min={0}
            placeholder="Min"
            value={filters.minPrice}
            onChange={(e) => onChange({ ...filters, minPrice: e.target.value })}
          />
          <Input
            type="number"
            min={0}
            placeholder="Max"
            value={filters.maxPrice}
            onChange={(e) => onChange({ ...filters, maxPrice: e.target.value })}
          />
        </div>
      </div>

      <div className="space-y-2.5">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Skills
        </h4>
        <div className="flex flex-wrap gap-1.5">
          {SKILLS.map((skill) => {
            const active = filters.skills.includes(skill);
            return (
              <button
                key={skill}
                type="button"
                onClick={() => toggleSkill(skill)}
                className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-background hover:bg-accent'
                }`}
              >
                {skill}
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
