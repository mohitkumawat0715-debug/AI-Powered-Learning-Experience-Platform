# Web Frontend (`apps/web`)

Next.js 14 (App Router) + React + TypeScript + Tailwind CSS + shadcn/ui + Zustand + TanStack Query + Axios + Sonner.

## Environment Variables (`.env.local`)
```env
NEXT_PUBLIC_API_URL=http://localhost:4000
NEXT_PUBLIC_RECOMMENDER_URL=http://localhost:8000
```

## Setup & Run (Port 3000)

```bash
cd apps/web
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Routes
- `/` — Personalized Home (Trending + Categories for guests; Recommended For You, Continue Learning, Because You Watched for signed-in users)
- `/courses` — Course Catalog with debounced Meilisearch search, filters sidebar, sorting, and pagination
- `/courses/[slug]` — Course Detail with curriculum accordion, skills, Enroll button, and "Because You Watched This"
- `/learn/[courseId]` — Protected Lesson Player (HTML5 Video, Text, PDF, interactive MCQ Quiz, Progress bar, Mark Complete)
- `/login` & `/register` — Authentication forms with JWT persistence
- `/profile` — Protected User Profile, Enrollments, Wishlist, and Skill-Gap Suggestions
- `/admin` — Admin Console with Courses table, Users overview, Sync Recommender & Reindex Search actions
