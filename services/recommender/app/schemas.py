"""Pydantic v2 response models for the Recommender API."""

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    status: str = "ok"
    dataSource: str
    coursesLoaded: int
    lastRefreshedAt: Optional[datetime] = None


class RecommendedCourse(BaseModel):
    courseId: str
    title: str
    slug: str
    category: str
    level: str
    skills: list[str] = Field(default_factory=list)
    price: float = 0.0
    rating: float = 0.0
    enrollmentCount: int = 0
    score: float = Field(..., description="Normalized recommendation score (0..1)")
    reason: str


class RecommendationResponse(BaseModel):
    userId: Optional[str] = None
    anchorCourseId: Optional[str] = None
    strategy: str
    dataSource: str
    total: int
    items: list[RecommendedCourse]


class SkillGapCourse(RecommendedCourse):
    missingSkills: list[str] = Field(default_factory=list)
    matchedWeakSkills: list[str] = Field(default_factory=list)


class SkillGapResponse(BaseModel):
    userId: str
    currentSkills: dict[str, int]
    missingPlatformSkills: list[str]
    dataSource: str
    total: int
    items: list[SkillGapCourse]


class RefreshResponse(BaseModel):
    status: str
    dataSource: str
    coursesLoaded: int
    interactionsLoaded: int
    refreshedAt: datetime
