# LearnPulse — Online Learning & Course Recommendation Platform

An enterprise-grade, full-stack EdTech Learning Management System (LMS) with a dedicated Hybrid Machine Learning Recommender microservice, instant typo-tolerant course search, Redis-queued interaction tracking, interactive lesson/quiz player, and an Admin Analytics dashboard.

---

## Key Features

- **Role-Based Access Control (RBAC):** `STUDENT`, `INSTRUCTOR`, and `ADMIN` roles with JWT Access Tokens + rotating Refresh Tokens, Helmet, CORS, and Rate Limiting (Throttler).
- **Instant Course Search & Facets:** Meilisearch-backed typo-tolerant full-text search with level, category, skills, and price range filters + automatic PostgreSQL `ILIKE` fallback.
- **Hybrid ML Recommender (3 UI Slots):**
  - **Slot 1 (Home `/`):** *"Recommended For You"* horizontal carousel with *"Why this?"* explanations, *"Not Interested"* (`DISLIKE`) feedback, and *"Trending Now"* for guests.
  - **Slot 2 (Course Detail `/courses/[slug]`):** *"Because You Watched This"* similar courses grid.
  - **Slot 3 (Profile `/profile`):** *"Close Your Skill Gap"* with Job-Readiness circular ring & missing-skills comparison.
- **Lesson Player, Progress & Auto-Graded Quizzes (`/learn/[courseId]`):** HTML5 video with 10s progress heartbeats & auto-play next lesson, Text/PDF lessons, server-graded MCQ quizzes (answers hidden prior to submit), and 100% completion celebration with Confetti, Certificate download, and Course Rating modal.
- **Events Pipeline & Nightly Cron Jobs:** Redis-backed `interaction_events` queue with 5s batch worker, plus 4 scheduled NestJS jobs (Daily 2 AM Recommender Sync, Daily 3 AM Trending Cache, Weekly Digest, Hourly Cleanup).
- **Admin Analytics Dashboard (`/admin/analytics`):** KPI cards, Recharts visualizations (30-day Enrollments, Top 5 Courses, Category Pie Chart, Recommendation CTR), Scheduled Jobs status, and Recent Interactions.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend (`apps/web`)** | Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS, shadcn/ui, Zustand, TanStack Query, Recharts, Sonner |
| **Core API (`apps/api`)** | Node.js, NestJS 11, TypeScript, Prisma ORM, Helmet, Throttler, Winston, NestJS Schedule |
| **Recommender (`services/recommender`)** | Python 3.11, FastAPI, Uvicorn, scikit-learn (TF-IDF), NumPy, Pandas, psycopg2 |
| **Database / Cache / Search** | PostgreSQL 16, Redis 7, Meilisearch v1.11 |
| **Containerization & QA** | Docker, Docker Compose, Jest, Playwright |

---

## How to Run

### Option A: Single-Command Docker Compose (Recommended)
```bash
cp .env.example .env
docker compose up --build
```
- **Web App:** http://localhost:3000
- **NestJS API:** http://localhost:4000 (`GET /health`)
- **FastAPI Recommender Docs (Swagger):** http://localhost:8000/docs
- **Meilisearch:** http://localhost:7700

### Option B: Local Development
1. Start infrastructure:
   ```bash
   docker compose up -d postgres redis meilisearch
   ```
2. **Core API (`apps/api` — Port 4000):**
   ```bash
   cd apps/api
   cp .env.example .env
   npm install
   npm run prisma:generate
   npm run prisma:migrate:dev -- --name init_lms_schema
   npm run prisma:seed
   npm run start:dev
   ```
3. **Recommender (`services/recommender` — Port 8000):**
   ```bash
   cd services/recommender
   python -m venv .venv
   # Windows: .venv\Scripts\activate | macOS/Linux: source .venv/bin/activate
   pip install -r requirements.txt
   uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
   ```
4. **Frontend (`apps/web` — Port 3000):**
   ```bash
   cd apps/web
   npm install
   npm run dev
   ```

---

## Demo Credentials

| Role | Email | Password |
| :--- | :--- | :--- |
| **Admin** | `admin@demo.com` | `admin123` |
| **Student** | `student@demo.com` | `student123` |

*(Register these accounts via `/register` or `POST /auth/register`, or inspect `apps/api/prisma/seed.ts` for seeded dev accounts.)*

---

## Running Tests

```bash
# Backend Jest Unit Tests
cd apps/api && npm test

# Frontend Playwright E2E Tests (requires app running on localhost:3000)
cd apps/web && npx playwright test
```

---

## Documentation & Screenshots

- [Requirements Specification](./docs/REQUIREMENTS.md)
- [System Architecture](./docs/ARCHITECTURE.md)
- FastAPI Interactive OpenAPI Docs: `http://localhost:8000/docs`

### Screenshots (Placeholders)
- `docs/screenshots/home-personalized.png` — Personalized Home Feed & Carousel
- `docs/screenshots/catalog-search.png` — Meilisearch Catalog & Faceted Filters
- `docs/screenshots/lesson-player-quiz.png` — Lesson Player, Progress Bar & Quiz
- `docs/screenshots/admin-analytics.png` — Admin Analytics Dashboard (Recharts)
