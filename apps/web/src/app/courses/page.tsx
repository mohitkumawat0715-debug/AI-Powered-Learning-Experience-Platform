'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { CourseCard } from '@/components/CourseCard';
import { CatalogFilters, FilterSidebar } from '@/components/FilterSidebar';
import { CourseGridSkeleton } from '@/components/SkeletonLoader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { coursesApi } from '@/lib/api';
import { FALLBACK_COURSES } from '@/lib/fallback';
import { CourseCardItem, CourseLevel } from '@/lib/types';

const INITIAL_FILTERS: CatalogFilters = {
  level: '',
  category: '',
  skills: [],
  minPrice: '',
  maxPrice: '',
};

function CoursesCatalogContent() {
  const searchParams = useSearchParams();
  const initialQ = searchParams.get('q') ?? '';
  const initialCategory = searchParams.get('category') ?? '';

  const [searchInput, setSearchInput] = React.useState(initialQ);
  const [debouncedQ, setDebouncedQ] = React.useState(initialQ);
  const [filters, setFilters] = React.useState<CatalogFilters>({
    ...INITIAL_FILTERS,
    category: initialCategory,
  });
  const [sort, setSort] = React.useState('rating:desc');
  const [page, setPage] = React.useState(1);
  const limit = 12;

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQ(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const searchQuery = useQuery<{
    items: CourseCardItem[];
    totalHits: number;
    totalPages: number;
    engine: string;
  }>({
    queryKey: ['courses', 'search', debouncedQ, filters, sort, page],
    queryFn: async () => {
      try {
        const res = await coursesApi.search({
          q: debouncedQ || undefined,
          level: (filters.level || undefined) as CourseLevel | undefined,
          category: filters.category || undefined,
          skills:
            filters.skills.length > 0 ? filters.skills.join(',') : undefined,
          minPrice:
            filters.minPrice !== '' ? Number(filters.minPrice) : undefined,
          maxPrice:
            filters.maxPrice !== '' ? Number(filters.maxPrice) : undefined,
          sort,
          page,
          limit,
        });

        return {
          items: res.items.map((hit) => ({
            id: hit.id,
            title: hit.title,
            slug: hit.slug,
            description: hit.description,
            thumbnailUrl: hit.thumbnailUrl,
            price: hit.price,
            level: hit.level,
            category: hit.categoryName || hit.category,
            instructorName: hit.instructorName,
            skills: hit.skills,
            rating: hit.rating,
            enrollmentCount: hit.enrollmentCount,
          })),
          totalHits: res.totalHits,
          totalPages: res.totalPages,
          engine: res.engine,
        };
      } catch {
        // Offline fallback when NestJS API is unreachable
        const qLower = debouncedQ.toLowerCase();
        const filtered = FALLBACK_COURSES.filter((c) => {
          if (
            qLower &&
            !c.title.toLowerCase().includes(qLower) &&
            !(c.description ?? '').toLowerCase().includes(qLower) &&
            !c.skills.some((s) => s.toLowerCase().includes(qLower))
          ) {
            return false;
          }
          if (filters.level && c.level !== filters.level) return false;
          if (filters.category && c.category !== filters.category) return false;
          if (
            filters.skills.length > 0 &&
            !filters.skills.some((s) => c.skills.includes(s))
          ) {
            return false;
          }
          if (filters.minPrice !== '' && c.price < Number(filters.minPrice)) {
            return false;
          }
          if (filters.maxPrice !== '' && c.price > Number(filters.maxPrice)) {
            return false;
          }
          return true;
        });

        const sorted = [...filtered].sort((a, b) => {
          if (sort === 'price:asc') return a.price - b.price;
          if (sort === 'price:desc') return b.price - a.price;
          if (sort === 'enrollmentCount:desc') {
            return b.enrollmentCount - a.enrollmentCount;
          }
          return b.rating - a.rating;
        });

        return {
          items: sorted,
          totalHits: sorted.length,
          totalPages: 1,
          engine: 'offline_fallback',
        };
      }
    },
  });

  const handleFilterChange = (next: CatalogFilters) => {
    setFilters(next);
    setPage(1);
  };

  const handleReset = () => {
    setFilters(INITIAL_FILTERS);
    setSearchInput('');
    setDebouncedQ('');
    setSort('rating:desc');
    setPage(1);
  };

  const data = searchQuery.data;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-border pb-6 md:flex-row md:items-end">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold tracking-tight">Course Catalog</h1>
          <p className="text-sm text-muted-foreground">
            Instant typo-tolerant search &amp; faceted filters powered by Meilisearch
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search Python, Next.js, Docker..."
              className="pl-9"
            />
          </div>

          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
            aria-label="Sort courses"
            className="h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="rating:desc">Highest Rated</option>
            <option value="price:asc">Price: Low to High</option>
            <option value="price:desc">Price: High to Low</option>
            <option value="createdAt:desc">Newest</option>
            <option value="enrollmentCount:desc">Most Enrolled</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-4">
        <div className="lg:col-span-1">
          <FilterSidebar
            filters={filters}
            onChange={handleFilterChange}
            onReset={handleReset}
          />
        </div>

        <div className="space-y-6 lg:col-span-3">
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>
              {searchQuery.isLoading
                ? 'Searching courses...'
                : `${data?.totalHits ?? 0} courses found`}
            </span>
            {data?.engine && (
              <Badge variant="outline" className="text-[11px]">
                Engine: {data.engine}
              </Badge>
            )}
          </div>

          {searchQuery.isLoading ? (
            <CourseGridSkeleton count={6} />
          ) : (data?.items.length ?? 0) === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-12 text-center">
              <p className="text-base font-medium text-foreground">
                No courses matched your filters
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Try clearing a filter or adjusting your search query.
              </p>
              <Button variant="outline" className="mt-4" onClick={handleReset}>
                Clear all filters
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
              {data?.items.map((course) => (
                <CourseCard key={course.id} course={course} />
              ))}
            </div>
          )}

          {(data?.totalPages ?? 0) > 1 && (
            <div className="flex items-center justify-center gap-3 pt-4">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </Button>
              <span className="text-sm font-medium">
                Page {page} of {data?.totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= (data?.totalPages ?? 1)}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function CoursesPage() {
  return (
    <React.Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-8">
          <CourseGridSkeleton count={8} />
        </div>
      }
    >
      <CoursesCatalogContent />
    </React.Suspense>
  );
}
