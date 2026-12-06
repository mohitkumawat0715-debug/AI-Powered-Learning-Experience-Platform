"""Hybrid Course Recommendation Engine (Content-Based + Collaborative + Popularity + Skill-Gap)."""

from __future__ import annotations

import logging
import threading
from datetime import datetime, timedelta, timezone
from typing import Optional

import numpy as np
import pandas as pd
from scipy.sparse import csr_matrix
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from .config import settings
from .data_loader import LoadedDataset, load_data
from .schemas import (
    RecommendedCourse,
    RefreshResponse,
    SkillGapCourse,
    SkillGapResponse,
)

try:
    from implicit.als import AlternatingLeastSquares
except ImportError:  # Optional dependency
    AlternatingLeastSquares = None

logger = logging.getLogger(__name__)


def _min_max_normalize(values: np.ndarray) -> np.ndarray:
    """Normalize a 1-D array to [0, 1] safely."""
    if values.size == 0:
        return values
    v_min = float(np.min(values))
    v_max = float(np.max(values))
    if v_max - v_min <= 1e-12:
        return np.zeros_like(values, dtype=np.float64)
    return (values - v_min) / (v_max - v_min)


class HybridRecommender:
    """
    Production-ready hybrid recommender that caches all similarity matrices
    in memory and rebuilds them only on startup, scheduled refresh, or /recommend/refresh.
    """

    def __init__(self, database_url: str) -> None:
        self._database_url = database_url
        self._lock = threading.RLock()

        # Cached dataset & lookup structures
        self._dataset: Optional[LoadedDataset] = None
        self._course_ids: list[str] = []
        self._course_id_to_idx: dict[str, int] = {}
        self._course_records: dict[str, dict[str, object]] = {}

        # Model A: Content-Based (TF-IDF cosine similarity)
        self._content_sim: np.ndarray = np.zeros((0, 0), dtype=np.float64)

        # Model B: Collaborative Filtering (Item-Item co-occurrence + optional ALS)
        self._user_ids: list[str] = []
        self._user_id_to_idx: dict[str, int] = {}
        self._user_item_matrix: np.ndarray = np.zeros((0, 0), dtype=np.float64)
        self._item_item_sim: np.ndarray = np.zeros((0, 0), dtype=np.float64)
        self._als_model: Optional[object] = None
        self._als_user_items_csr: Optional[csr_matrix] = None

        # Model C: Popularity score per course index (0..1)
        self._popularity_scores: np.ndarray = np.zeros(0, dtype=np.float64)

    @property
    def data_source(self) -> str:
        with self._lock:
            return self._dataset.data_source if self._dataset else "uninitialized"

    @property
    def courses_loaded(self) -> int:
        with self._lock:
            return len(self._course_ids)

    @property
    def last_refreshed_at(self) -> Optional[datetime]:
        with self._lock:
            return self._dataset.loaded_at if self._dataset else None

    # -------------------------------------------------------------------------
    # Data Loading & Model Training (Cached in Memory)
    # -------------------------------------------------------------------------
    def refresh(self) -> RefreshResponse:
        """Reload fresh data from PostgreSQL and recompute cached matrices."""
        dataset = load_data(self._database_url)
        courses_df = dataset.courses_df.reset_index(drop=True)

        course_ids = [str(cid) for cid in courses_df["id"].tolist()]
        course_id_to_idx = {cid: idx for idx, cid in enumerate(course_ids)}
        course_records = {
            str(row["id"]): row for row in courses_df.to_dict(orient="records")
        }

        # --- Model A: TF-IDF Content-Based Similarity ---
        corpus = [
            " ".join(
                [
                    str(row.get("title", "")),
                    str(row.get("description", "")),
                    str(row.get("category", "")),
                    " ".join(row.get("skills", []) or []),
                    str(row.get("level", "")),
                ]
            )
            for row in courses_df.to_dict(orient="records")
        ]

        if corpus:
            vectorizer = TfidfVectorizer(stop_words="english", max_features=5000)
            tfidf_matrix = vectorizer.fit_transform(corpus)
            content_sim = cosine_similarity(tfidf_matrix)
            np.fill_diagonal(content_sim, 0.0)
        else:
            content_sim = np.zeros((0, 0), dtype=np.float64)

        # --- Model B: Collaborative Item-Item Co-Occurrence (+ Optional ALS) ---
        n_courses = len(course_ids)
        interactions_df = dataset.interactions_df
        user_ids: list[str] = []
        user_id_to_idx: dict[str, int] = {}
        user_item_matrix = np.zeros((0, n_courses), dtype=np.float64)
        item_item_sim = np.zeros((n_courses, n_courses), dtype=np.float64)
        als_model = None
        als_user_items_csr = None

        if not interactions_df.empty and n_courses > 0:
            grouped = (
                interactions_df.groupby(["userId", "courseId"], as_index=False)[
                    "weight"
                ]
                .sum()
            )
            grouped = grouped[grouped["courseId"].isin(course_id_to_idx)]

            if not grouped.empty:
                user_ids = sorted(grouped["userId"].astype(str).unique().tolist())
                user_id_to_idx = {uid: idx for idx, uid in enumerate(user_ids)}
                user_item_matrix = np.zeros(
                    (len(user_ids), n_courses), dtype=np.float64
                )

                for row in grouped.itertuples(index=False):
                    u_idx = user_id_to_idx[str(row.userId)]
                    c_idx = course_id_to_idx[str(row.courseId)]
                    user_item_matrix[u_idx, c_idx] = float(row.weight)

                # Item-item cosine similarity over user-course interaction vectors
                item_user_matrix = user_item_matrix.T
                item_item_sim = cosine_similarity(item_user_matrix)
                np.fill_diagonal(item_item_sim, 0.0)

                # Optional ALS Matrix Factorization via implicit
                if (
                    AlternatingLeastSquares is not None
                    and len(user_ids) >= 2
                    and n_courses >= 2
                ):
                    try:
                        als_user_items_csr = csr_matrix(user_item_matrix)
                        factors = min(32, len(user_ids), n_courses)
                        model = AlternatingLeastSquares(
                            factors=factors,
                            regularization=0.05,
                            iterations=15,
                            random_state=42,
                        )
                        model.fit(als_user_items_csr)
                        als_model = model
                        logger.info("Trained optional ALS model (factors=%d).", factors)
                    except Exception as exc:
                        logger.warning("Skipping ALS training: %s", exc)

        # --- Model C: Popularity Score (Enrollments + Ratings) ---
        if n_courses > 0:
            enrollments_arr = np.array(
                [float(row.get("enrollmentCount", 0)) for row in courses_df.to_dict(orient="records")],
                dtype=np.float64,
            )
            ratings_arr = np.array(
                [float(row.get("rating", 0.0)) for row in courses_df.to_dict(orient="records")],
                dtype=np.float64,
            )
            norm_enroll = _min_max_normalize(np.log1p(enrollments_arr))
            norm_rating = np.clip(ratings_arr / 5.0, 0.0, 1.0)
            popularity_scores = 0.6 * norm_enroll + 0.4 * norm_rating
        else:
            popularity_scores = np.zeros(0, dtype=np.float64)

        # Swap cached state atomically under lock
        with self._lock:
            self._dataset = dataset
            self._course_ids = course_ids
            self._course_id_to_idx = course_id_to_idx
            self._course_records = course_records
            self._content_sim = content_sim
            self._user_ids = user_ids
            self._user_id_to_idx = user_id_to_idx
            self._user_item_matrix = user_item_matrix
            self._item_item_sim = item_item_sim
            self._als_model = als_model
            self._als_user_items_csr = als_user_items_csr
            self._popularity_scores = popularity_scores

        return RefreshResponse(
            status="refreshed",
            dataSource=dataset.data_source,
            coursesLoaded=len(course_ids),
            interactionsLoaded=len(interactions_df),
            refreshedAt=dataset.loaded_at,
        )

    # -------------------------------------------------------------------------
    # A) Content-Based Recommendations ("Because You Watched")
    # -------------------------------------------------------------------------
    def get_content_based(
        self, course_id: str, top_n: int = 10
    ) -> list[RecommendedCourse]:
        """Return top-N similar courses using cached TF-IDF cosine similarity."""
        with self._lock:
            if course_id not in self._course_id_to_idx:
                return self._get_popular_courses(
                    limit=top_n,
                    exclude_ids={course_id},
                    reason="Popular course recommendation",
                )

            anchor_idx = self._course_id_to_idx[course_id]
            content_scores = self._content_sim[anchor_idx].copy()
            collab_scores = (
                self._item_item_sim[anchor_idx].copy()
                if self._item_item_sim.size > 0
                else np.zeros_like(content_scores)
            )

            # Blend content (70%) + item-item co-occurrence (30%) for rich similar items
            blended = 0.7 * _min_max_normalize(content_scores) + 0.3 * _min_max_normalize(
                collab_scores
            )
            blended[anchor_idx] = -1.0

            ranked_indices = np.argsort(-blended)
            candidates: list[tuple[int, float, str]] = []
            for idx in ranked_indices:
                if idx == anchor_idx:
                    continue
                score = float(blended[idx])
                reason = (
                    "Similar topics, skills, and learner co-enrollment"
                    if collab_scores[idx] > 0
                    else "Similar syllabus, category, and skills"
                )
                candidates.append((int(idx), round(max(score, 0.0), 4), reason))

            return self._apply_category_diversity(candidates, limit=top_n)

    # -------------------------------------------------------------------------
    # B) Collaborative Filtering (Item-Item Co-Occurrence + Optional ALS)
    # -------------------------------------------------------------------------
    def get_collaborative(
        self, user_id: str, top_n: int = 10
    ) -> list[RecommendedCourse]:
        """Return collaborative recommendations or popular courses on cold start."""
        with self._lock:
            enrolled = self._get_user_enrolled_ids(user_id)
            if user_id not in self._user_id_to_idx:
                return self._get_popular_courses(
                    limit=top_n,
                    exclude_ids=enrolled,
                    reason="Popular course (cold-start fallback)",
                )

            collab_scores = self._compute_user_collab_scores(user_id)
            candidates = self._rank_scores_excluding(
                scores=collab_scores,
                exclude_ids=enrolled,
                reason="Learners with similar history also took this",
            )
            if not candidates:
                return self._get_popular_courses(
                    limit=top_n,
                    exclude_ids=enrolled,
                    reason="Popular course (cold-start fallback)",
                )
            return self._apply_category_diversity(candidates, limit=top_n)

    # -------------------------------------------------------------------------
    # Hybrid Ranking (0.4 Content + 0.4 Collaborative + 0.2 Popularity + Diversity)
    # -------------------------------------------------------------------------
    def recommend_for_user(
        self, user_id: str, limit: int = 12
    ) -> tuple[str, list[RecommendedCourse]]:
        """Generate personalized home feed combining all 3 models with category diversity."""
        with self._lock:
            enrolled = self._get_user_enrolled_ids(user_id)
            n_courses = len(self._course_ids)
            if n_courses == 0:
                return "empty", []

            has_history = user_id in self._user_id_to_idx
            if not has_history:
                items = self._get_popular_courses(
                    limit=limit,
                    exclude_ids=enrolled,
                    reason="Popular & highly rated (cold-start feed)",
                )
                return "cold_start_popularity", items

            content_scores = _min_max_normalize(self._compute_user_content_scores(user_id))
            collab_scores = _min_max_normalize(self._compute_user_collab_scores(user_id))
            pop_scores = _min_max_normalize(self._popularity_scores)

            final_scores = (
                settings.content_weight * content_scores
                + settings.collaborative_weight * collab_scores
                + settings.popularity_weight * pop_scores
            )

            candidates: list[tuple[int, float, str]] = []
            for idx in np.argsort(-final_scores):
                cid = self._course_ids[int(idx)]
                if cid in enrolled:
                    continue
                score = round(float(final_scores[idx]), 4)
                c_part = float(content_scores[idx])
                cf_part = float(collab_scores[idx])
                if cf_part >= c_part and cf_part > 0.1:
                    reason = "Recommended based on learners with similar goals"
                elif c_part > 0.1:
                    reason = "Matches topics and skills from your learning history"
                else:
                    reason = "Top-rated & popular on the platform"
                candidates.append((int(idx), score, reason))

            diversified = self._apply_category_diversity(candidates, limit=limit)
            return "hybrid_weighted_diverse", diversified

    # -------------------------------------------------------------------------
    # Skill-Gap Suggestions
    # -------------------------------------------------------------------------
    def recommend_skill_gap(
        self, user_id: str, limit: int = 10
    ) -> SkillGapResponse:
        """Compare UserSkills vs CourseSkills and recommend courses filling missing/weak skills."""
        with self._lock:
            dataset = self._dataset
            if dataset is None or not self._course_ids:
                return SkillGapResponse(
                    userId=user_id,
                    currentSkills={},
                    missingPlatformSkills=[],
                    dataSource=self.data_source,
                    total=0,
                    items=[],
                )

            current_skills = dict(dataset.user_skills.get(user_id, {}))
            enrolled = self._get_user_enrolled_ids(user_id)
            mastered_threshold = 70

            missing_platform_skills = sorted(
                skill for skill in dataset.all_skills if skill not in current_skills
            )

            scored: list[tuple[float, int, list[str], list[str]]] = []
            for idx, cid in enumerate(self._course_ids):
                if cid in enrolled:
                    continue
                rec = self._course_records[cid]
                course_skills = list(rec.get("skills", []) or [])
                if not course_skills:
                    continue

                missing = [s for s in course_skills if s not in current_skills]
                weak = [
                    s
                    for s in course_skills
                    if s in current_skills and current_skills[s] < mastered_threshold
                ]
                if not missing and not weak:
                    continue

                # Prioritize courses that cover more missing skills + strengthen weak skills
                gap_coverage = (len(missing) * 1.0 + len(weak) * 0.6) / max(
                    len(course_skills), 1
                )
                pop_boost = float(self._popularity_scores[idx])
                score = round(min(1.0, 0.75 * gap_coverage + 0.25 * pop_boost), 4)
                scored.append((score, idx, missing, weak))

            scored.sort(key=lambda item: item[0], reverse=True)

            # Apply category diversity while preserving SkillGap metadata
            selected: list[SkillGapCourse] = []
            overflow: list[SkillGapCourse] = []
            cat_counts: dict[str, int] = {}

            for score, idx, missing, weak in scored:
                cid = self._course_ids[idx]
                rec = self._course_records[cid]
                category = str(rec.get("category", "General"))
                reason_parts: list[str] = []
                if missing:
                    reason_parts.append(f"Builds missing skills: {', '.join(missing)}")
                if weak:
                    reason_parts.append(f"Strengthens skills: {', '.join(weak)}")

                item = SkillGapCourse(
                    courseId=cid,
                    title=str(rec["title"]),
                    slug=str(rec["slug"]),
                    category=category,
                    level=str(rec["level"]),
                    skills=list(rec.get("skills", []) or []),
                    price=float(rec.get("price", 0.0)),
                    rating=round(float(rec.get("rating", 0.0)), 2),
                    enrollmentCount=int(rec.get("enrollmentCount", 0)),
                    score=score,
                    reason="; ".join(reason_parts),
                    missingSkills=missing,
                    matchedWeakSkills=weak,
                )

                if cat_counts.get(category, 0) < settings.max_per_category:
                    selected.append(item)
                    cat_counts[category] = cat_counts.get(category, 0) + 1
                else:
                    overflow.append(item)

                if len(selected) >= limit:
                    break

            if len(selected) < limit:
                selected.extend(overflow[: limit - len(selected)])

            return SkillGapResponse(
                userId=user_id,
                currentSkills=current_skills,
                missingPlatformSkills=missing_platform_skills,
                dataSource=self.data_source,
                total=len(selected),
                items=selected,
            )

    # -------------------------------------------------------------------------
    # Trending Courses (Last 7 Days Interactions)
    # -------------------------------------------------------------------------
    def get_trending(self, limit: int = 10) -> list[RecommendedCourse]:
        """Return top trending courses over the last 7 days based on weighted Interactions."""
        with self._lock:
            dataset = self._dataset
            if dataset is None or not self._course_ids:
                return []

            interactions_df = dataset.interactions_df
            if interactions_df.empty:
                return self._get_popular_courses(
                    limit=limit,
                    exclude_ids=set(),
                    reason="Trending popular course",
                )

            cutoff = datetime.now(timezone.utc) - timedelta(days=7)
            timestamps = pd.to_datetime(interactions_df["createdAt"], utc=True, errors="coerce")
            recent = interactions_df[timestamps >= cutoff]

            if recent.empty:
                return self._get_popular_courses(
                    limit=limit,
                    exclude_ids=set(),
                    reason="Popular course (no interactions in last 7 days)",
                )

            trend_weights = recent.groupby("courseId")["weight"].sum().to_dict()
            raw_scores = np.array(
                [float(trend_weights.get(cid, 0.0)) for cid in self._course_ids],
                dtype=np.float64,
            )

            if float(np.max(raw_scores)) <= 0:
                return self._get_popular_courses(
                    limit=limit,
                    exclude_ids=set(),
                    reason="Trending popular course",
                )

            norm_trend = _min_max_normalize(raw_scores)
            candidates: list[tuple[int, float, str]] = []
            for idx in np.argsort(-norm_trend):
                score = round(float(norm_trend[idx]), 4)
                if score <= 0:
                    continue
                candidates.append(
                    (int(idx), score, "Trending based on learner activity in the last 7 days")
                )

            return self._apply_category_diversity(candidates, limit=limit)

    # -------------------------------------------------------------------------
    # Internal Scoring & Diversity Helpers
    # -------------------------------------------------------------------------
    def _get_user_enrolled_ids(self, user_id: str) -> set[str]:
        if self._dataset is None:
            return set()
        return set(self._dataset.enrollments_by_user.get(user_id, set()))

    def _compute_user_content_scores(self, user_id: str) -> np.ndarray:
        n_courses = len(self._course_ids)
        if user_id not in self._user_id_to_idx or self._content_sim.size == 0:
            return np.zeros(n_courses, dtype=np.float64)
        u_idx = self._user_id_to_idx[user_id]
        user_vec = self._user_item_matrix[u_idx]
        total_weight = float(np.sum(user_vec))
        if total_weight <= 0:
            return np.zeros(n_courses, dtype=np.float64)
        return (user_vec @ self._content_sim) / total_weight

    def _compute_user_collab_scores(self, user_id: str) -> np.ndarray:
        n_courses = len(self._course_ids)
        if user_id not in self._user_id_to_idx or self._item_item_sim.size == 0:
            return np.zeros(n_courses, dtype=np.float64)

        u_idx = self._user_id_to_idx[user_id]
        user_vec = self._user_item_matrix[u_idx]
        total_weight = float(np.sum(user_vec))
        if total_weight <= 0:
            return np.zeros(n_courses, dtype=np.float64)

        cooccurrence_scores = (user_vec @ self._item_item_sim) / total_weight

        # Blend optional ALS scores when available
        if self._als_model is not None and self._als_user_items_csr is not None:
            try:
                als_ids, als_vals = self._als_model.recommend(
                    u_idx,
                    self._als_user_items_csr[u_idx],
                    N=n_courses,
                    filter_already_liked_items=False,
                )
                als_scores = np.zeros(n_courses, dtype=np.float64)
                for item_idx, val in zip(als_ids, als_vals):
                    if 0 <= int(item_idx) < n_courses:
                        als_scores[int(item_idx)] = max(float(val), 0.0)
                return 0.6 * _min_max_normalize(cooccurrence_scores) + 0.4 * _min_max_normalize(
                    als_scores
                )
            except Exception as exc:
                logger.warning("ALS inference skipped for user %s: %s", user_id, exc)

        return cooccurrence_scores

    def _rank_scores_excluding(
        self, scores: np.ndarray, exclude_ids: set[str], reason: str
    ) -> list[tuple[int, float, str]]:
        norm = _min_max_normalize(scores)
        candidates: list[tuple[int, float, str]] = []
        for idx in np.argsort(-norm):
            cid = self._course_ids[int(idx)]
            if cid in exclude_ids:
                continue
            score = round(float(norm[idx]), 4)
            if score <= 0:
                continue
            candidates.append((int(idx), score, reason))
        return candidates

    def _get_popular_courses(
        self, limit: int, exclude_ids: set[str], reason: str
    ) -> list[RecommendedCourse]:
        candidates: list[tuple[int, float, str]] = []
        for idx in np.argsort(-self._popularity_scores):
            cid = self._course_ids[int(idx)]
            if cid in exclude_ids:
                continue
            candidates.append(
                (int(idx), round(float(self._popularity_scores[idx]), 4), reason)
            )
        return self._apply_category_diversity(candidates, limit=limit)

    def _apply_category_diversity(
        self,
        candidates: list[tuple[int, float, str]],
        limit: int,
    ) -> list[RecommendedCourse]:
        """
        Enforce category diversity so the feed mixes categories rather than
        returning 5+ consecutive courses from the exact same category.
        """
        selected: list[RecommendedCourse] = []
        overflow: list[RecommendedCourse] = []
        category_counts: dict[str, int] = {}

        for idx, score, reason in candidates:
            cid = self._course_ids[idx]
            rec = self._course_records[cid]
            category = str(rec.get("category", "General"))
            item = RecommendedCourse(
                courseId=cid,
                title=str(rec["title"]),
                slug=str(rec["slug"]),
                category=category,
                level=str(rec["level"]),
                skills=list(rec.get("skills", []) or []),
                price=float(rec.get("price", 0.0)),
                rating=round(float(rec.get("rating", 0.0)), 2),
                enrollmentCount=int(rec.get("enrollmentCount", 0)),
                score=score,
                reason=reason,
            )

            if category_counts.get(category, 0) < settings.max_per_category:
                selected.append(item)
                category_counts[category] = category_counts.get(category, 0) + 1
            else:
                overflow.append(item)

            if len(selected) >= limit:
                break

        # Backfill only if catalog has too few distinct categories to fill `limit`
        if len(selected) < limit and overflow:
            selected.extend(overflow[: limit - len(selected)])

        return selected
