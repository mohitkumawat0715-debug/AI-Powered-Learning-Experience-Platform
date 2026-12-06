# Recommender Microservice (`services/recommender`)

Python 3.11 + FastAPI + scikit-learn Hybrid Course Recommendation Engine.

## Models Implemented
1. **Content-Based Filtering (TF-IDF + Cosine Similarity):** Vectorizes `title + description + category + skills + level` (`max_features=5000`, `stop_words='english'`) and caches the item-item similarity matrix in memory.
2. **Collaborative Filtering (Item-Item Co-Occurrence + Optional ALS):** Builds a weighted `user x course` matrix (`VIEW=1`, `CLICK=2`, `WISHLIST=3`, `ENROLL=5`, `COMPLETE=8`, `RATING=rating*2`), computes item-item cosine similarity, and optionally trains `implicit` ALS when installed. Falls back to popular courses on cold start.
3. **Popularity & Hybrid Ranking:** `0.4 * Content + 0.4 * Collaborative + 0.2 * Popularity`, excludes already-enrolled courses, and enforces category diversity (`MAX_PER_CATEGORY=2`).
4. **Skill-Gap & 7-Day Trending:** Compares `user_skills` vs `course_skills` for upskilling suggestions, and aggregates weighted interactions over the last 7 days for trending feeds.

## Local Setup & Run

```bash
cd services/recommender
python -m venv .venv
# Windows: .venv\Scripts\activate  |  macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

If PostgreSQL is unreachable or has no published courses, the service automatically falls back to a deterministic sample dataset so all endpoints remain functional.

## Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Service health, active data source, loaded course count |
| `GET` | `/recommend/for-user/{user_id}?limit=12` | Hybrid personalized home feed with category diversity |
| `GET` | `/recommend/similar/{course_id}?limit=8` | "Because You Watched This" similar courses |
| `GET` | `/recommend/skill-gap/{user_id}?limit=10` | Courses closing missing or low-proficiency skills |
| `POST` | `/recommend/refresh` | Force reload data from PostgreSQL and rebuild matrices |
| `GET` | `/recommend/trending?limit=10` | Top trending courses over the last 7 days |
