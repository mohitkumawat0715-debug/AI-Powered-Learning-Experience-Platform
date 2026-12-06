"""PostgreSQL data loader with interaction weighting and sample fallback data."""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone

import pandas as pd

try:
    import psycopg2
    from psycopg2.extras import RealDictCursor
except ImportError:  # pragma: no cover
    psycopg2 = None
    RealDictCursor = None

logger = logging.getLogger(__name__)

# Interaction signal weights used to build the user-course preference matrix
INTERACTION_WEIGHTS: dict[str, float] = {
    "VIEW": 1.0,
    "CLICK": 2.0,
    "WISHLIST": 3.0,
    "ENROLL": 5.0,
    "COMPLETE": 8.0,
    "SEARCH": 0.5,
}


@dataclass
class LoadedDataset:
    """In-memory snapshot of courses, weighted interactions, enrollments, and skills."""

    courses_df: pd.DataFrame
    interactions_df: pd.DataFrame
    enrollments_by_user: dict[str, set[str]] = field(default_factory=dict)
    user_skills: dict[str, dict[str, int]] = field(default_factory=dict)
    all_skills: set[str] = field(default_factory=set)
    data_source: str = "postgres"
    loaded_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))


def load_data(database_url: str) -> LoadedDataset:
    """
    Fetch fresh courses, weighted interactions, ratings, enrollments, and skills
    directly from PostgreSQL via psycopg2.

    Falls back cleanly to a realistic sample dataset if PostgreSQL is unreachable
    or contains no published courses so the microservice never crashes.
    """
    if psycopg2 is None:
        logger.warning("psycopg2 not installed; using sample dataset fallback.")
        return build_sample_dataset()

    conn = None
    try:
        conn = psycopg2.connect(database_url, connect_timeout=3)
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            # 1. Load published courses with category, skills, ratings, and enrollments
            cur.execute(
                """
                SELECT
                    c.id,
                    c.title,
                    c.slug,
                    c.description,
                    c.price::float AS price,
                    c.level::text AS level,
                    cat.name AS category,
                    COALESCE(
                        ARRAY_AGG(DISTINCT s.name) FILTER (WHERE s.name IS NOT NULL),
                        ARRAY[]::text[]
                    ) AS skills,
                    COALESCE((SELECT AVG(r.rating)::float FROM ratings r WHERE r."courseId" = c.id), 0.0) AS rating,
                    (SELECT COUNT(*)::int FROM enrollments e WHERE e."courseId" = c.id) AS "enrollmentCount"
                FROM courses c
                JOIN categories cat ON cat.id = c."categoryId"
                LEFT JOIN course_skills cs ON cs."courseId" = c.id
                LEFT JOIN skills s ON s.id = cs."skillId"
                WHERE c."isPublished" = true
                GROUP BY c.id, cat.name
                ORDER BY c."createdAt" DESC;
                """
            )
            course_rows = cur.fetchall()

            if not course_rows:
                logger.warning(
                    "No published courses found in PostgreSQL; using sample dataset fallback."
                )
                return build_sample_dataset()

            # 2. Load behavioral interactions (VIEW, CLICK, WISHLIST, ENROLL, COMPLETE)
            cur.execute(
                """
                SELECT
                    "userId",
                    "courseId",
                    type::text AS type,
                    "createdAt"
                FROM interactions
                WHERE "courseId" IS NOT NULL;
                """
            )
            interaction_rows = cur.fetchall()

            # 3. Load explicit ratings (weighted as rating * 2)
            cur.execute(
                """
                SELECT
                    "userId",
                    "courseId",
                    rating::float AS rating,
                    "createdAt"
                FROM ratings;
                """
            )
            rating_rows = cur.fetchall()

            # 4. Load active/completed enrollments to exclude from recommendations
            cur.execute(
                """
                SELECT "userId", "courseId"
                FROM enrollments;
                """
            )
            enrollment_rows = cur.fetchall()

            # 5. Load user skills and full skill taxonomy for Skill-Gap engine
            cur.execute(
                """
                SELECT us."userId", s.name AS skill, us.level::int AS level
                FROM user_skills us
                JOIN skills s ON s.id = us."skillId";
                """
            )
            user_skill_rows = cur.fetchall()

            cur.execute("SELECT name FROM skills;")
            skill_rows = cur.fetchall()

        courses_df = pd.DataFrame(course_rows)
        courses_df["skills"] = courses_df["skills"].apply(
            lambda val: list(val) if isinstance(val, (list, tuple)) else []
        )

        weighted_records: list[dict[str, object]] = []
        for row in interaction_rows:
            weight = INTERACTION_WEIGHTS.get(str(row["type"]), 1.0)
            weighted_records.append(
                {
                    "userId": str(row["userId"]),
                    "courseId": str(row["courseId"]),
                    "type": str(row["type"]),
                    "weight": weight,
                    "createdAt": row["createdAt"],
                }
            )

        for row in rating_rows:
            weighted_records.append(
                {
                    "userId": str(row["userId"]),
                    "courseId": str(row["courseId"]),
                    "type": "RATING",
                    "weight": float(row["rating"]) * 2.0,
                    "createdAt": row["createdAt"],
                }
            )

        interactions_df = (
            pd.DataFrame(weighted_records)
            if weighted_records
            else pd.DataFrame(
                columns=["userId", "courseId", "type", "weight", "createdAt"]
            )
        )

        enrollments_by_user: dict[str, set[str]] = {}
        for row in enrollment_rows:
            enrollments_by_user.setdefault(str(row["userId"]), set()).add(
                str(row["courseId"])
            )

        user_skills: dict[str, dict[str, int]] = {}
        for row in user_skill_rows:
            user_skills.setdefault(str(row["userId"]), {})[str(row["skill"])] = int(
                row["level"]
            )

        all_skills = {str(row["name"]) for row in skill_rows}
        for skill_list in courses_df["skills"]:
            all_skills.update(skill_list)

        logger.info(
            "Loaded %d courses and %d weighted interactions from PostgreSQL.",
            len(courses_df),
            len(interactions_df),
        )
        return LoadedDataset(
            courses_df=courses_df,
            interactions_df=interactions_df,
            enrollments_by_user=enrollments_by_user,
            user_skills=user_skills,
            all_skills=all_skills,
            data_source="postgres",
        )
    except Exception as exc:
        logger.warning(
            "PostgreSQL load failed (%s); falling back to sample dataset.", exc
        )
        return build_sample_dataset()
    finally:
        if conn is not None:
            conn.close()


def build_sample_dataset() -> LoadedDataset:
    """
    Deterministic sample dataset used when PostgreSQL is unavailable or empty.
    Includes course IDs '1'..'8' and user IDs '1'..'3' for immediate smoke testing.
    """
    now = datetime.now(timezone.utc)

    courses_df = pd.DataFrame(
        [
            {
                "id": "1",
                "title": "Modern TypeScript for Production Systems",
                "slug": "modern-typescript-production-systems",
                "description": "Master strict TypeScript, generics, utility types, and modular Node.js architecture.",
                "price": 49.99,
                "level": "BEGINNER",
                "category": "Web Development",
                "skills": ["TypeScript", "Node.js"],
                "rating": 4.8,
                "enrollmentCount": 420,
            },
            {
                "id": "2",
                "title": "Next.js App Router & Full-Stack Architecture",
                "slug": "nextjs-app-router-fullstack-architecture",
                "description": "Build SEO-ready React Server Components, Tailwind CSS UI, and NestJS REST integrations.",
                "price": 79.99,
                "level": "INTERMEDIATE",
                "category": "Web Development",
                "skills": ["TypeScript", "Next.js", "React"],
                "rating": 4.9,
                "enrollmentCount": 510,
            },
            {
                "id": "3",
                "title": "Python Foundations for Data & Backend Engineers",
                "slug": "python-foundations-data-backend",
                "description": "Learn idiomatic Python 3, async FastAPI services, Pydantic validation, and NumPy.",
                "price": 0.0,
                "level": "BEGINNER",
                "category": "Data Science & AI",
                "skills": ["Python", "FastAPI"],
                "rating": 4.7,
                "enrollmentCount": 680,
            },
            {
                "id": "4",
                "title": "Hybrid Recommender Systems with FastAPI & scikit-learn",
                "slug": "hybrid-recommender-systems-fastapi",
                "description": "Implement TF-IDF content-based filtering, item-item collaborative filtering, and ALS ranking.",
                "price": 99.0,
                "level": "ADVANCED",
                "category": "Data Science & AI",
                "skills": ["Python", "Machine Learning", "FastAPI"],
                "rating": 4.95,
                "enrollmentCount": 310,
            },
            {
                "id": "5",
                "title": "Docker & Multi-Service Orchestration Mastery",
                "slug": "docker-multi-service-orchestration",
                "description": "Containerize Next.js, NestJS, FastAPI, PostgreSQL, Redis, and Meilisearch with Docker Compose.",
                "price": 59.5,
                "level": "INTERMEDIATE",
                "category": "Cloud & DevOps",
                "skills": ["Docker", "DevOps"],
                "rating": 4.6,
                "enrollmentCount": 390,
            },
            {
                "id": "6",
                "title": "PostgreSQL Performance Tuning & Prisma Design",
                "slug": "postgresql-performance-prisma-design",
                "description": "Design normalized relational schemas, composite indexes, query plans, and high-throughput transactions.",
                "price": 69.0,
                "level": "INTERMEDIATE",
                "category": "Databases",
                "skills": ["PostgreSQL", "Prisma", "TypeScript"],
                "rating": 4.85,
                "enrollmentCount": 275,
            },
            {
                "id": "7",
                "title": "Cloud-Native Microservices & Redis Queues",
                "slug": "cloud-native-microservices-redis",
                "description": "Architect resilient microservices with Redis caching, BullMQ queues, and observability.",
                "price": 89.99,
                "level": "ADVANCED",
                "category": "Cloud & DevOps",
                "skills": ["Docker", "Redis", "Node.js"],
                "rating": 4.75,
                "enrollmentCount": 240,
            },
            {
                "id": "8",
                "title": "Applied Natural Language Processing with Python",
                "slug": "applied-nlp-python",
                "description": "Build text classification, embeddings, semantic search, and vector pipelines with scikit-learn.",
                "price": 84.0,
                "level": "INTERMEDIATE",
                "category": "Data Science & AI",
                "skills": ["Python", "Machine Learning"],
                "rating": 4.65,
                "enrollmentCount": 340,
            },
        ]
    )

    interactions_df = pd.DataFrame(
        [
            {"userId": "1", "courseId": "1", "type": "ENROLL", "weight": 5.0, "createdAt": now - timedelta(days=5)},
            {"userId": "1", "courseId": "1", "type": "COMPLETE", "weight": 8.0, "createdAt": now - timedelta(days=2)},
            {"userId": "1", "courseId": "2", "type": "CLICK", "weight": 2.0, "createdAt": now - timedelta(days=1)},
            {"userId": "1", "courseId": "4", "type": "WISHLIST", "weight": 3.0, "createdAt": now - timedelta(days=1)},
            {"userId": "2", "courseId": "1", "type": "ENROLL", "weight": 5.0, "createdAt": now - timedelta(days=6)},
            {"userId": "2", "courseId": "2", "type": "ENROLL", "weight": 5.0, "createdAt": now - timedelta(days=3)},
            {"userId": "2", "courseId": "6", "type": "RATING", "weight": 10.0, "createdAt": now - timedelta(days=2)},
            {"userId": "2", "courseId": "5", "type": "VIEW", "weight": 1.0, "createdAt": now - timedelta(days=1)},
            {"userId": "3", "courseId": "3", "type": "COMPLETE", "weight": 8.0, "createdAt": now - timedelta(days=4)},
            {"userId": "3", "courseId": "4", "type": "ENROLL", "weight": 5.0, "createdAt": now - timedelta(days=2)},
            {"userId": "3", "courseId": "8", "type": "ENROLL", "weight": 5.0, "createdAt": now - timedelta(days=1)},
            {"userId": "3", "courseId": "5", "type": "ENROLL", "weight": 5.0, "createdAt": now - timedelta(hours=12)},
        ]
    )

    enrollments_by_user = {
        "1": {"1"},
        "2": {"1", "2"},
        "3": {"3", "4", "8", "5"},
    }

    user_skills = {
        "1": {"TypeScript": 80, "Python": 35},
        "2": {"TypeScript": 75, "Next.js": 60, "PostgreSQL": 70},
        "3": {"Python": 85, "Machine Learning": 70, "Docker": 65},
    }

    all_skills: set[str] = set()
    for skill_list in courses_df["skills"]:
        all_skills.update(skill_list)

    return LoadedDataset(
        courses_df=courses_df,
        interactions_df=interactions_df,
        enrollments_by_user=enrollments_by_user,
        user_skills=user_skills,
        all_skills=all_skills,
        data_source="sample_fallback",
    )
