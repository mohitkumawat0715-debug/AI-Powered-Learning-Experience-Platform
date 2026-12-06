# Product Requirements Document (PRD)
## Online Learning & Course Recommendation Platform

**Version:** 1.0  
**Status:** Step 1 — Requirements & Architecture Specification  
**Target Architecture:** Modular Monorepo + Microservices (Next.js, NestJS, FastAPI, PostgreSQL, Redis, Meilisearch)

---

## 1. Executive Summary

This document defines the complete **Functional** and **Non-Functional Requirements** for an enterprise-grade **Online Learning & Course Recommendation Platform (LMS + AI Discovery)**. The platform enables instructors to author structured multi-format courses, students to discover, enroll in, consume, and earn verifiable certificates, and administrators to govern content quality and platform operations—powered by a dedicated hybrid recommendation microservice.

---

## 2. Functional Requirements

### 2.1 User Roles & Access Control (RBAC)

The platform supports three primary roles with strict Role-Based Access Control (RBAC):

| Capability | Guest (Unauthenticated) | Student | Instructor | Admin |
| :--- | :---: | :---: | :---: | :---: |
| Browse catalog, search, filter, view course landing pages | Yes | Yes | Yes | Yes |
| Register, login, refresh token, reset password | Yes | Yes | Yes | Yes |
| Manage own profile, skills, and learning goals | No | Yes | Yes | Yes |
| Enroll in courses, access lesson player, take quizzes | No | Yes | Yes (own/enrolled) | Yes |
| Track progress, earn & download certificates | No | Yes | Yes | Yes |
| Manage wishlist, submit reviews & ratings | No | Yes | Yes (non-own courses) | Yes |
| Receive personalized & skill-gap recommendations | Popular/Trending only | Yes | Yes | Yes |
| Create, edit, publish/unpublish own courses & curriculum | No | No | Yes | Yes |
| Create quizzes, view own course analytics & student roster | No | No | Yes | Yes |
| Reply to student reviews on own courses | No | No | Yes | Yes |
| Approve/reject courses, moderate reviews, manage users/roles | No | No | No | Yes |
| Manage categories, skill taxonomy, and platform analytics | No | No | No | Yes |

#### Role-Specific Requirements
- **Student**
  - Onboard with optional skill interests and target career/learning goals (mitigates recommendation cold-start).
  - View a personalized dashboard showing in-progress courses, recommended courses, wishlist, and earned certificates.
- **Instructor**
  - Apply for or be granted Instructor role.
  - Author structured courses organized as `Course -> Sections (Modules) -> Lessons`.
  - Upload/attach video assets, rich-text/Markdown content, and PDF resources.
  - Define course metadata: title, slug, subtitle, description, thumbnail, category/subcategory, skill tags, difficulty level (`BEGINNER`, `INTERMEDIATE`, `ADVANCED`), language, and pricing model (free or paid-ready).
  - Submit courses for publication (draft -> pending review -> published -> archived).
  - View course-level metrics: total enrollments, completion rate, average quiz score, and average rating.
- **Admin**
  - Manage user accounts (activate, suspend, assign/revoke roles).
  - Moderate course submissions (approve, reject with feedback, unpublish violating content).
  - Manage hierarchical categories and the standardized **Skills Taxonomy** used by the recommendation engine.
  - Moderate flagged reviews and view platform-wide KPIs (DAU/MAU, enrollment trends, completion rates, search analytics).

---

### 2.2 Course Browsing, Search, Filtering & Categories

- **Category Hierarchy**
  - Two-level taxonomy: Top-level Categories (e.g., *Web Development*, *Data Science*, *Cloud & DevOps*) and Subcategories (e.g., *Next.js*, *Machine Learning*, *Kubernetes*).
  - Dedicated SEO-friendly category landing pages (`/categories/[slug]`).
- **Full-Text Search (Powered by Meilisearch)**
  - Typo-tolerant, instant search across course titles, subtitles, descriptions, instructor names, categories, and skill tags.
  - Search autocomplete / instant suggestions dropdown.
- **Faceted Filtering & Sorting**
  - Filter by: Category, Subcategory, Difficulty Level, Rating threshold (e.g., 4.0+, 4.5+), Duration bucket, Language, Price (`Free` / `Paid`), and Skill Tags.
  - Sort by: Relevance, Most Popular (enrollments), Highest Rated, Newest, and Price (Low-to-High / High-to-Low).
- **Course Detail Page**
  - Displays syllabus preview (sections, lesson titles, durations, free preview indicators), instructor bio, learning outcomes, prerequisites, skills gained, aggregated ratings distribution, and paginated reviews.

---

### 2.3 Enrollment System

- **Enrollment Flow**
  - Students can enroll in published courses (immediate activation for free courses; extensible payment/checkout state machine for paid courses: `PENDING`, `ACTIVE`, `CANCELLED`, `EXPIRED`).
  - Prevent duplicate active enrollments for the same `(userId, courseId)` pair.
- **Access Enforcement**
  - Backend guards verify an `ACTIVE` enrollment before returning non-preview lesson content, video URLs, PDFs, or quiz payloads.
  - Instructors can always preview their own unpublished/published courses; Admins have audit read access.
- **Enrollment Lifecycle**
  - Track `enrolledAt`, `lastAccessedAt`, `completedAt`, and `status`.
  - Emit enrollment events to the Recommendation Service and analytics pipeline.

---

### 2.4 Lesson Player (Video, Text, PDF)

The Lesson Player provides a distraction-free learning workspace with a collapsible curriculum sidebar and previous/next lesson navigation.

- **Video Lessons**
  - Support adaptive streaming (HLS/MP4 via signed/CDN URLs).
  - Playback controls: play/pause, seek, playback speed (`0.5x` to `2x`), quality selection, captions/subtitles (WebVTT), and fullscreen.
  - **Resume Playback**: Periodically persist `lastPositionSeconds` (heartbeat every 10–15 seconds via debounced API call) so students resume where they left off across devices.
- **Text / Article Lessons**
  - Render formatted Markdown / rich-text content with syntax-highlighted code blocks, callouts, images, and estimated reading time.
- **PDF Lessons & Supplemental Resources**
  - Embedded inline PDF viewer with zoom/pagination controls plus authenticated download link for downloadable handouts.
- **Free Preview Support**
  - Instructors can mark specific lessons as `isFreePreview = true` so unauthenticated/unenrolled users can sample course quality.

---

### 2.5 Quiz System (MCQ & Auto-Grading)

- **Quiz Authoring**
  - Quizzes can be attached to a section or as a standalone lesson/final assessment.
  - Question types: Single-choice MCQ and Multiple-choice (multi-select) MCQ.
  - Each question includes prompt text, optional code/image snippet, answer options, correct answer key(s), point weight, and post-submission explanation.
  - Configurable settings: passing score percentage (e.g., 70%), optional time limit, maximum attempts (or unlimited), and question/option shuffling.
- **Quiz Execution & Auto-Grading**
  - Server-side attempt creation (`QuizAttempt`) with start timestamp; answers are never exposed to the client before submission.
  - On submission, the NestJS API validates attempt ownership/time window, auto-grades deterministically, computes percentage score and `passed` status, and stores per-question responses.
  - Immediate feedback screen showing score, pass/fail badge, correct answers, and explanations.
- **Skill Signal Integration**
  - Quiz performance by tagged skills feeds into the student's **Skill Profile** to improve Skill-Gap Recommendations.

---

### 2.6 Progress Tracking & Certificates

- **Granular Progress Tracking**
  - Lesson-level completion (`LessonProgress`: `NOT_STARTED`, `IN_PROGRESS`, `COMPLETED`, `watchTimeSeconds`, `completedAt`).
  - Automatic completion rules:
    - Video: auto-marked complete when watched >= 90% (or manual toggle).
    - Text/PDF: marked complete on scroll/read or explicit "Mark as Complete".
    - Quiz: marked complete upon achieving >= passing score.
  - Course-level completion percentage = `(completedLessons / totalLessons) * 100`, cached/updated transactionally on each progress event.
- **Certificates of Completion**
  - Automatically unlocked when a student reaches 100% course completion (including all required quizzes).
  - Generates a downloadable PDF certificate containing: Student Name, Course Title, Instructor Name, Completion Date, and a unique cryptographic **Verification Code** (e.g., `CERT-2026-XXXXXX`).
  - Public verification endpoint (`/certificates/verify/[code]`) allowing employers/third parties to validate certificate authenticity.

---

### 2.7 Recommendation System (Hybrid ML Engine)

Powered by the dedicated FastAPI Recommender microservice combining **Content-Based Filtering** and **Collaborative Filtering**:

1. **Personalized Home Feed ("Recommended for You")**
   - Blends user interaction history (enrollments, lesson completions, watch time, quiz scores, wishlist, ratings) with course metadata embeddings (title, description, category, skill tags, difficulty).
   - **Cold-Start Handling**: New users receive recommendations based on onboarding skill/category selections, gracefully falling back to trending/high-rated courses.
   - Excludes courses the user has already completed or is actively enrolled in.
2. **"Because You Watched / Enrolled" (Item-to-Item Similarity)**
   - Triggered on the Home Feed and Course Detail pages.
   - Recommends courses similar to a specific anchor course using combined content similarity (TF-IDF / dense embeddings over syllabus + skills) and co-enrollment collaborative signals (ALS / matrix factorization or item-item cosine similarity).
3. **Skill-Gap Suggestions**
   - Compares a student's **Target Role / Desired Skills** against their **Current Demonstrated Skills** (derived from completed courses and quiz mastery scores).
   - Identifies missing or low-proficiency skills (e.g., *Student knows React & TypeScript, targets Full-Stack Architect, lacks Docker & PostgreSQL Optimization*).
   - Ranks courses that specifically close the highest-priority skill gaps at the appropriate difficulty progression (`BEGINNER` -> `INTERMEDIATE` -> `ADVANCED`).

---

### 2.8 Reviews, Ratings & Wishlist

- **Reviews & Ratings**
  - Only students with an `ACTIVE` enrollment (and optional minimum progress, e.g., >= 10% completed) can submit a review.
  - One review per student per course (editable by the author).
  - 1 to 5 star rating + optional written review comment.
  - Denormalized `averageRating` and `reviewCount` on the `Course` record updated atomically on create/update/delete, and synced to Meilisearch.
  - Instructors can post one official reply per review; Admins can hide/flag abusive reviews.
- **Wishlist**
  - Authenticated users can save/remove courses to/from their Wishlist (`WishlistItem`).
  - Wishlist items act as an explicit positive intent signal for the Recommendation Service.
  - One-click "Enroll Now" from the Wishlist page removes the item from wishlist upon successful enrollment.

---

## 3. Non-Functional Requirements (NFRs)

### 3.1 Scalability
- **Stateless Application Tier**: `web` (Next.js), `api` (NestJS), and `recommender` (FastAPI) must be completely stateless so they can scale horizontally behind a load balancer.
- **Database Scaling**: PostgreSQL with connection pooling (PgBouncer / Prisma pool), proper composite indexing on high-frequency queries (`enrollments`, `lesson_progress`, `courses`), and readiness for read replicas.
- **Asynchronous Processing**: Offload non-blocking heavy tasks (Meilisearch re-indexing, certificate PDF generation, recommendation model retraining, email notifications) to Redis-backed queues (BullMQ).

### 3.2 Security
- **Authentication**:
  - Short-lived **JWT Access Tokens** (e.g., 15 minutes) signed with RS256/HS256.
  - Long-lived **Refresh Tokens** (e.g., 7–30 days) stored in `HttpOnly`, `Secure`, `SameSite=Lax` cookies, with server-side hash storage in PostgreSQL/Redis and **Refresh Token Rotation** + reuse detection to invalidate compromised sessions.
- **Authorization**:
  - Strict NestJS Guards (`JwtAuthGuard`, `RolesGuard`, resource ownership guards) enforcing RBAC on every protected route.
- **Service-to-Service Security**:
  - Internal REST communication between `api` and `recommender` authenticated via shared internal API secret (`X-Internal-API-Key`) on a private Docker/VPC network; `recommender` is not directly exposed to the public internet in production.
- **Application Hardening**:
  - Password hashing using **Argon2id** (or bcrypt with cost >= 12).
  - Input validation & sanitization on all DTOs (`class-validator` / Pydantic) to prevent SQLi, XSS, and mass-assignment.
  - Rate limiting via Redis (strict limits on `/auth/*`, search, and quiz submission endpoints).
  - Security headers (`Helmet`), strict CORS allowlist, and signed/time-limited URLs for protected media assets.

### 3.3 Performance
- **API Latency**: P95 response time < 200ms for core LMS REST endpoints; P95 < 300ms for recommendation endpoints (with Redis caching bringing cache hits to < 30ms).
- **Search Speed**: Meilisearch queries < 50ms P95.
- **Caching Strategy**:
  - Cache popular catalog pages, category trees, course detail metadata, and per-user recommendation feeds in Redis with explicit TTLs and event-driven invalidation.
- **Frontend Performance**:
  - Next.js App Router with React Server Components (RSC), streaming Suspense boundaries, optimized images (`next/image`), and Core Web Vitals targets (LCP < 2.5s, CLS < 0.1, INP < 200ms).

### 3.4 SEO (Search Engine Optimization)
- **Server-Side Rendering (SSR) & Incremental Static Regeneration (ISR)**: All public discovery pages (Home, Catalog, Categories, Course Detail, Instructor Profile) rendered server-side via Next.js App Router.
- **Dynamic Metadata**: Per-course `<title>`, `<meta name="description">`, canonical URLs, OpenGraph, and Twitter Card tags generated via Next.js `generateMetadata`.
- **Structured Data**: JSON-LD `Course`, `Organization`, and `BreadcrumbList` schema markup for rich search engine snippets.
- **Crawlability**: Dynamic `sitemap.xml` (auto-including published courses and categories), `robots.txt` (disallowing `/dashboard`, `/learn`, `/admin`, `/api`), and clean human-readable URL slugs (`/courses/nextjs-fullstack-architecture`).

### 3.5 Reliability, Observability & Maintainability
- **Graceful Degradation**: If `recommender` is unavailable or times out (> 1.5s), `api` falls back seamlessly to cached recommendations or trending/category-based PostgreSQL queries—never breaking the student experience.
- **Health Checks**: `/health` endpoints on `api` and `recommender`, plus Docker healthchecks on all 6 services.
- **Structured Logging**: JSON structured logs with request correlation IDs across `api` and `recommender`.
- **Type Safety**: End-to-end TypeScript across `web`, `api`, and `packages/shared-types`; strict Pydantic v2 schemas in `recommender`.
