# Core LMS API (`apps/api`)

NestJS + Prisma ORM + PostgreSQL + JWT Authentication & RBAC.

## Prerequisites
- Node.js 20+
- PostgreSQL 16 (via `docker compose up -d postgres` from repo root)

## Setup & Run

1. **Configure environment variables:**
   ```bash
   cd apps/api
   cp .env.example .env
   ```
   Update `DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, and `REDIS_URL` in `.env` as needed.

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Generate Prisma Client:**
   ```bash
   npx prisma generate
   ```
   *(If your Windows directory path contains `&`, use `npm run prisma:generate`.)*

4. **Run database migrations & seed (optional for local DB):**
   ```bash
   npm run prisma:migrate:dev -- --name init_lms_schema
   npm run prisma:seed
   ```

5. **Start the API in watch mode (Port 4000):**
   ```bash
   npm run start:dev
   ```

## Available Endpoints (Step 3)

| Method | Endpoint | Auth | Description |
| :--- | :--- | :---: | :--- |
| `POST` | `/auth/register` | Public | Register a new user, hash password (bcrypt), return user + tokens |
| `POST` | `/auth/login` | Public | Authenticate user, return user + accessToken + refreshToken |
| `POST` | `/auth/refresh` | Public | Rotate refresh token and issue new accessToken + refreshToken |
| `GET` | `/auth/me` | Bearer JWT | Get current authenticated user |
| `GET` | `/users/me` | Bearer JWT | Get current user's profile |
| `PATCH` | `/users/me` | Bearer JWT | Update current user's profile (`name`, `bio`, `avatarUrl`) |

## RBAC Utilities
- `@UseGuards(JwtAuthGuard)` — Protects routes with Bearer JWT authentication.
- `@UseGuards(JwtAuthGuard, RolesGuard)` + `@Roles(Role.INSTRUCTOR, Role.ADMIN)` — Enforces role-based access control.
- `@CurrentUser()` — Injects the authenticated `SafeUser` (without `passwordHash`) into controller handlers.
