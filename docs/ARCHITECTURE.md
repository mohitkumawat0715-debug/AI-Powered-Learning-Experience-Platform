# System Architecture & Technical Design
## Online Learning & Course Recommendation Platform

**Version:** 1.0  
**Status:** Step 1 — Architecture & Tech Stack Blueprint

---

## 1. Tech Stack (Approved & Locked)

| Layer | Technology | Role & Justification |
| :--- | :--- | :--- |
| **Frontend (`web`)** | Next.js (App Router), React, TypeScript, Tailwind CSS, shadcn/ui | SSR/ISR for SEO, React Server Components for fast initial loads, accessible modular UI primitives. |
| **Core LMS API (`api`)** | Node.js, NestJS, TypeScript, Prisma ORM | Modular enterprise architecture (DI, Guards, Interceptors, Pipes), strict type safety with PostgreSQL via Prisma. |
| **Database (`postgres`)** | PostgreSQL 16 | ACID-compliant relational store for users, courses, enrollments, quizzes, progress, reviews, and certificates. |
| **Recommender (`recommender`)** | Python 3.11+, FastAPI, Pydantic v2, scikit-learn / NumPy / SciPy | Dedicated ML microservice executing Hybrid Recommendations (Content-Based + Collaborative Filtering + Skill-Gap). |
| **Cache / Sessions / Queues (`redis`)** | Redis 7 | Sub-millisecond caching (recommendations, catalog), JWT refresh session tracking/revocation, rate limiting, and BullMQ job queues. |
| **Search Engine (`meilisearch`)** | Meilisearch | Typo-tolerant, sub-50ms full-text search and faceted filtering across the course catalog. |
| **Authentication** | JWT Access Token + Rotating Refresh Token | Stateless fast verification with revocable `HttpOnly` refresh token sessions. |
| **Containerization** | Docker + Docker Compose | Reproducible local development and parity with containerized production deployments. |

---

## 2. Microservices Architecture Diagram

```text
                              +-----------------------------+
                              |     End Users (Browsers)    |
                              |  Student | Instructor | Adm |
                              +--------------+--------------+
                                             |
                                        HTTPS / HTTP
                                             v
+---------------------------------------------------------------------------------------+
|                                 Docker Network (lms_net)                              |
|                                                                                       |
|   +-----------------------------------------+                                         |
|   |  web (Next.js App Router + Tailwind)    |  Port: 3000                             |
|   |  - SSR/ISR Public Catalog & SEO         |                                         |
|   |  - Authenticated Student/Instructor UI  |                                         |
|   +--------------------+--------------------+                                         |
|                        |                                                              |
|                        | REST API (JSON + JWT Bearer / HttpOnly Refresh Cookie)       |
|                        v                                                              |
|   +-----------------------------------------+      Internal REST API (HTTP/JSON)      |
|   |  api (NestJS + Prisma ORM)              |  <----------------------------------->  |
|   |  - Auth & RBAC (Student/Inst/Admin)     |     X-Internal-API-Key + Timeout        |
|   |  - Courses, Sections, Lessons, Media    |                                         |
|   |  - Enrollments, Quizzes, Progress       |   +----------------------------------+  |
|   |  - Certificates, Reviews, Wishlist      |   | recommender (FastAPI - Python)   |  |
|   |  - Search Facade & Recommendation Proxy |   | Port: 8000                       |  |
|   +-----+--------------+--------------+-----+   | - Content-Based (TF-IDF/Vectors) |  |
|         |              |              |         | - Collaborative Filtering (ALS)  |  |
|         | Prisma       | ioredis /    | HTTP    | - Hybrid Ranker & Skill-Gap      |  |
|         | (TCP/5432)   | BullMQ       | (7700)  +--------+---------------+---------+  |
|         v              | (TCP/6379)   v                  |               |            |
|  +--------------+      |       +--------------+          | Read-only     | Cache      |
|  |   postgres   | <----|-------|--------------|----------+ SQL (Batch /  | R/W        |
|  | PostgreSQL16 |      |       | meilisearch  |            Feature Sync) |            |
|  |  Port: 5432  |      |       |  Port: 7700  |                          |            |
|  +--------------+      v       +--------------+                          |            |
|                 +--------------+                                         |            |
|                 |    redis     | <---------------------------------------+            |
|                 |   Redis 7    |                                                      |
|                 |  Port: 6379  |                                                      |
|                 +--------------+                                                      |
+---------------------------------------------------------------------------------------+
```

---

## 3. Service Responsibilities

1. **`web` (Next.js Frontend — Port `3000`)**
   - Serves SSR/ISR public pages (Home, Search/Catalog, Categories, Course Details, Certificate Verification) for optimal SEO.
   - Renders interactive authenticated views (Lesson Player, Quiz Runner, Student Dashboard, Instructor Studio, Admin Console).
   - Communicates exclusively with `api` (never directly with `postgres`, `redis`, `meilisearch`, or `recommender`). This keeps business rules, auth, and caching centralized.

2. **`api` (NestJS Core LMS API — Port `4000`)**
   - System of record and API Gateway/BFF for all domain operations.
   - Owns all database writes via **Prisma ORM** to `postgres`.
   - Enforces JWT authentication, refresh token rotation, and RBAC (`STUDENT`, `INSTRUCTOR`, `ADMIN`).
   - Synchronizes published course documents to `meilisearch` via BullMQ background jobs.
   - Proxies and enriches recommendation responses from `recommender` (hydrating course IDs with live pricing, enrollment state, and instructor details, and applying Redis caching + fallback).

3. **`recommender` (FastAPI Python Microservice — Port `8000`)**
   - Stateless inference API + periodic/triggered model-training pipeline.
   - Implements a **Hybrid Recommendation Engine**:
     - **Content-Based Filtering**: Vectorizes course metadata (title, description, category, skill tags, difficulty) using TF-IDF / dense embeddings and computes cosine similarity.
     - **Collaborative Filtering**: Builds an implicit feedback matrix from enrollments, lesson watch ratios, completions, quiz pass events, wishlists, and ratings (weighted interaction scores).
     - **Hybrid Blender**: Combines normalized content + collaborative scores with configurable weights (`alpha * CF + (1 - alpha) * CB`), dynamically shifting toward content-based for cold-start users/courses.
     - **Skill-Gap Engine**: Computes set/proficiency deltas between `user.targetSkills` and `user.acquiredSkills` to recommend targeted upskilling courses.

4. **`postgres` (PostgreSQL 16 — Port `5432`)**
   - Primary transactional relational database.
   - Single source of truth for users, refresh tokens, categories, skills, courses, sections, lessons, enrollments, lesson progress, quizzes, quiz attempts, certificates, reviews, and wishlists.

5. **`redis` (Redis 7 — Port `6379`)**
   - **Application Cache**: Caches course catalog pages, category trees, and per-user recommendation results (`rec:home:{userId}`, `rec:similar:{courseId}`, `rec:skillgap:{userId}`).
   - **Session & Security Store**: Tracks revoked token families, active rate-limit counters, and short-lived OTP/verification tokens.
   - **Job Queue (BullMQ)**: Drives asynchronous workers in `api` for Meilisearch indexing, certificate PDF generation, and notifying `recommender` of new interactions/retraining triggers.

6. **`meilisearch` (Meilisearch — Port `7700`)**
   - Dedicated search index (`courses` index) storing denormalized, published course documents.
   - Configured with searchable attributes (`title`, `subtitle`, `description`, `skills`, `instructorName`, `categoryName`), filterable attributes (`categorySlug`, `level`, `price`, `averageRating`, `language`, `skills`), and sortable attributes (`enrollmentCount`, `averageRating`, `createdAt`, `price`).

---

## 4. Separation of Concerns: Why `api` and `recommender` Are Separate Services

### 4.1 Architectural Rationale
1. **Polyglot Ecosystem Fit**:
   - **Node.js / NestJS** excels at high-concurrency I/O, structured CRUD, JWT/RBAC middleware, WebSockets/streaming metadata, and sharing TypeScript DTOs with Next.js.
   - **Python / FastAPI** is the industry standard for machine learning and data science (`scikit-learn`, `NumPy`, `SciPy`, `implicit`, `pandas`). Attempting to run matrix factorization or vector similarity natively in Node.js leads to poor library maturity and blocks the Node event loop.
2. **Independent Resource & Scaling Profiles**:
   - LMS API traffic is I/O-bound (light CPU, predictable memory).
   - Recommender inference and model training are CPU/memory-bound (holding similarity matrices/embeddings in RAM). Separating them allows scaling `recommender` independently (e.g., higher-RAM containers or dedicated worker nodes) without over-provisioning `api`.
3. **Fault Isolation & Resilience**:
   - A crash, OOM during model retraining, or latency spike in `recommender` will **never** take down course enrollment, video playback, or quiz grading in `api`.
4. **Independent Deployment & Experimentation**:
   - Data/ML engineers can iterate on ranking weights, add new features, or swap algorithms (e.g., TF-IDF -> sentence-transformers) and deploy `recommender` without touching or re-testing core LMS billing, auth, or curriculum logic.

### 4.2 Inter-Service Communication via REST API

`api` and `recommender` communicate over the internal Docker network (`http://recommender:8000`) using versioned REST JSON endpoints secured by a shared internal header (`X-Internal-API-Key`).

#### Key REST Contracts (`api` -> `recommender`)

| Endpoint | Method | Purpose | Latency Budget / Caching |
| :--- | :---: | :--- | :--- |
| `/internal/v1/health` | `GET` | Liveness & model readiness check | < 50ms |
| `/internal/v1/recommendations/home/{userId}` | `GET` | Hybrid personalized home feed (`?limit=12&excludeEnrolled=true`) | Cached in Redis (TTL 10 min) |
| `/internal/v1/recommendations/similar/{courseId}` | `GET` | "Because You Watched / Enrolled" item-to-item list (`?limit=8`) | Cached in Redis (TTL 1 hour) |
| `/internal/v1/recommendations/skill-gap/{userId}` | `POST` | Sends `{ acquiredSkills, targetSkills, currentLevel }` -> returns ranked courses & matched gap skills | Cached in Redis (TTL 30 min) |
| `/internal/v1/events/interaction` | `POST` | Async fire-and-forget (via BullMQ) user interaction event (`VIEW`, `WISHLIST`, `ENROLL`, `COMPLETE`, `RATE`, `QUIZ_PASS`) | Async queue worker |
| `/internal/v1/models/retrain` | `POST` | Triggered on schedule (cron) or Admin action to rebuild similarity matrices from `postgres` | Background task |

#### Request Flow, Resilience & Fallback Pattern
1. `web` requests `GET /api/v1/recommendations/home` from `api` with the student's JWT.
2. `api` checks Redis key `rec:home:{userId}`. On cache hit, it returns immediately.
3. On cache miss, `api` calls `GET http://recommender:8000/internal/v1/recommendations/home/{userId}` with a strict **1,500ms timeout** and `X-Internal-API-Key`.
4. `recommender` returns an ordered list of `{ courseId, score, reason }` objects (lightweight IDs + explainability tags).
5. `api` hydrates those `courseId`s from `postgres` (ensuring courses are still `PUBLISHED` and attaching live ratings/thumbnails), stores the hydrated result in Redis, and returns it to `web`.
6. **Fallback**: If `recommender` times out or returns 5xx, `api` logs a structured warning and falls back to top-rated/trending published courses in the user's preferred categories from `postgres`.

---

## 5. Key System Flows

### 5.1 Authentication & Refresh Token Rotation
1. User logs in via `POST /api/v1/auth/login` -> `api` verifies Argon2id hash.
2. `api` issues:
   - Short-lived **Access Token (JWT, 15m)** in JSON response (held in memory / server session).
   - Long-lived **Refresh Token (7d)** in an `HttpOnly; Secure; SameSite=Lax` cookie; its SHA-256 hash is persisted in `postgres` (`RefreshToken` table) with a `tokenFamilyId`.
3. On `POST /api/v1/auth/refresh`, `api` rotates the refresh token (invalidates the old token, issues a new pair). If an already-used token is replayed, the entire `tokenFamilyId` is revoked to protect against token theft.

### 5.2 Search Indexing Synchronization
1. Instructor publishes/updates a course, or a student submits a review/enrollment.
2. `api` writes transactionally to `postgres` via Prisma and enqueues a `course.sync` job into Redis (BullMQ).
3. A BullMQ worker in `api` fetches the denormalized course payload and upserts/deletes it in `meilisearch`.
4. User searches hit `GET /api/v1/courses/search?q=...&category=...&level=...` on `api`, which queries `meilisearch` and returns paginated results with facet counts.

---

## 6. High-Level Domain Model (Prisma / PostgreSQL)

Core entities to be modeled in `apps/api/prisma/schema.prisma` in Step 2:
- **Identity**: `User`, `RefreshToken`, `UserSkill`, `UserTargetSkill`
- **Catalog**: `Category` (self-referencing parent/child), `Skill`, `Course`, `CourseSkill`, `Section`, `Lesson` (`VIDEO | TEXT | PDF | QUIZ`)
- **Learning & Assessment**: `Enrollment`, `LessonProgress`, `Quiz`, `QuizQuestion`, `QuizOption`, `QuizAttempt`, `QuizAnswer`
- **Credentials & Engagement**: `Certificate`, `Review`, `WishlistItem`

---

## 7. Monorepo Folder Structure

```text
/
├── apps/
│   ├── web/                     # Next.js (App Router) + React + Tailwind + shadcn/ui (TS)
│   └── api/                     # NestJS + Prisma ORM Core LMS API (TS)
│       └── prisma/              # Prisma schema, migrations, and seed scripts
├── services/
│   └── recommender/             # FastAPI (Python) Hybrid Recommender Microservice
├── packages/
│   └── shared-types/            # Shared TypeScript interfaces, enums, and API DTO contracts
├── docs/
│   ├── REQUIREMENTS.md          # Complete Functional & Non-Functional Requirements
│   └── ARCHITECTURE.md          # System Architecture, Diagrams & Service Contracts
├── docker-compose.yml           # 6-service orchestration (web, api, recommender, postgres, redis, meilisearch)
├── .env.example                 # Template environment variables for all services
├── .gitignore                   # Monorepo ignore rules (Node, Python, Docker, Env)
└── README.md                    # Project overview and quick-start guide
```
