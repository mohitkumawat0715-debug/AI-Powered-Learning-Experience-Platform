"""FastAPI application entrypoint for the Hybrid Course Recommender Microservice."""

from __future__ import annotations

import asyncio
import logging
from contextlib import asynccontextmanager
from typing import AsyncGenerator

from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .recommender import HybridRecommender
from .schemas import (
    HealthResponse,
    RecommendationResponse,
    RefreshResponse,
    SkillGapResponse,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger(__name__)

recommender = HybridRecommender(database_url=settings.database_url)


async def _periodic_refresh_loop(stop_event: asyncio.Event) -> None:
    """Refresh recommender matrices from PostgreSQL every N minutes in the background."""
    interval_seconds = max(settings.refresh_interval_minutes, 1) * 60
    while not stop_event.is_set():
        try:
            await asyncio.wait_for(stop_event.wait(), timeout=interval_seconds)
            break
        except asyncio.TimeoutError:
            logger.info("Running scheduled recommender refresh from PostgreSQL...")
            await asyncio.to_thread(recommender.refresh)


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncGenerator[None, None]:
    logger.info("Initializing HybridRecommender on startup...")
    await asyncio.to_thread(recommender.refresh)

    stop_event = asyncio.Event()
    refresh_task = asyncio.create_task(_periodic_refresh_loop(stop_event))
    try:
        yield
    finally:
        stop_event.set()
        refresh_task.cancel()
        try:
            await refresh_task
        except asyncio.CancelledError:
            pass


app = FastAPI(
    title="LMS Hybrid Course Recommender API",
    version="1.0.0",
    description=(
        "Dedicated ML microservice providing Content-Based (TF-IDF), "
        "Collaborative Filtering (Item-Item + optional ALS), Popularity, "
        "Skill-Gap, and 7-day Trending course recommendations."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.cors_origins),
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


@app.get("/health", response_model=HealthResponse, tags=["Health"])
async def health() -> HealthResponse:
    return HealthResponse(
        status="ok",
        dataSource=recommender.data_source,
        coursesLoaded=recommender.courses_loaded,
        lastRefreshedAt=recommender.last_refreshed_at,
    )


@app.get(
    "/recommend/for-user/{user_id}",
    response_model=RecommendationResponse,
    tags=["Recommendations"],
)
async def recommend_for_user(
    user_id: str,
    limit: int = Query(default=12, ge=1, le=50),
) -> RecommendationResponse:
    strategy, items = recommender.recommend_for_user(user_id=user_id, limit=limit)
    return RecommendationResponse(
        userId=user_id,
        strategy=strategy,
        dataSource=recommender.data_source,
        total=len(items),
        items=items,
    )


@app.get(
    "/recommend/similar/{course_id}",
    response_model=RecommendationResponse,
    tags=["Recommendations"],
)
async def recommend_similar(
    course_id: str,
    limit: int = Query(default=8, ge=1, le=50),
) -> RecommendationResponse:
    items = recommender.get_content_based(course_id=course_id, top_n=limit)
    return RecommendationResponse(
        anchorCourseId=course_id,
        strategy="content_based_and_cooccurrence",
        dataSource=recommender.data_source,
        total=len(items),
        items=items,
    )


@app.get(
    "/recommend/skill-gap/{user_id}",
    response_model=SkillGapResponse,
    tags=["Recommendations"],
)
async def recommend_skill_gap(
    user_id: str,
    limit: int = Query(default=10, ge=1, le=50),
) -> SkillGapResponse:
    return recommender.recommend_skill_gap(user_id=user_id, limit=limit)


@app.post("/recommend/refresh", response_model=RefreshResponse, tags=["Operations"])
async def force_refresh() -> RefreshResponse:
    return await asyncio.to_thread(recommender.refresh)


@app.get(
    "/recommend/trending",
    response_model=RecommendationResponse,
    tags=["Recommendations"],
)
async def recommend_trending(
    limit: int = Query(default=10, ge=1, le=50),
) -> RecommendationResponse:
    items = recommender.get_trending(limit=limit)
    return RecommendationResponse(
        strategy="trending_7d_interactions",
        dataSource=recommender.data_source,
        total=len(items),
        items=items,
    )
