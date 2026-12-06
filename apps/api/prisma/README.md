# Prisma Database Setup & Migration Commands

Run all commands from `apps/api` with `DATABASE_URL` configured (matching `docker-compose.yml` PostgreSQL credentials).

## 1. Start PostgreSQL
```bash
docker compose up -d postgres
```

## 2. Generate Prisma Client
```bash
cd apps/api
npx prisma generate
```

## 3. Create & Apply Initial Migration (Development)
```bash
cd apps/api
npx prisma migrate dev --name init_lms_schema
```

## 4. Seed the Database
```bash
cd apps/api
npx prisma db seed
```

## 5. Production Migration Deployment
```bash
cd apps/api
npx prisma migrate deploy
```

## 6. Inspect Data Visually (Optional)
```bash
cd apps/api
npx prisma studio
```
