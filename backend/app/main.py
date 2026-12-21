from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.gzip import GZipMiddleware
from contextlib import asynccontextmanager
from app.routers import matches, players, tournaments, results, push, news, votes, admin, sparring, play_requests, match_history, coach_inquiries, social, safety, media, chat, competitions, recap
from app.routers.referrals import router as referrals_router, redirect_router as referral_redirect_router
from app.services.notifier import start_notifier
import asyncio
import os
import time
import logging
import sentry_sdk
from sentry_sdk.integrations.fastapi import FastApiIntegration
from sentry_sdk.integrations.starlette import StarletteIntegration

logger = logging.getLogger("tennisace")

sentry_dsn = os.getenv("SENTRY_DSN")
if sentry_dsn:
    sentry_sdk.init(
        dsn=sentry_dsn,
        environment=os.getenv("ENVIRONMENT", "development"),
        integrations=[
            FastApiIntegration(),
            StarletteIntegration(),
        ],
        traces_sample_rate=0.0,
        # profiles_sample_rate removed — profiling uses too much memory on free tier
    )

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Notifier disabled — was spawning DB write tasks every 5 min causing OOM on free tier
    # Weekly recap: sleeps almost all the time (one cheap check an hour), safe on the free tier
    recap_task = asyncio.create_task(recap.recap_loop())
    try:
        yield
    finally:
        recap_task.cancel()

app = FastAPI(title="TennisAce API", description="tennisace.live", version="1.0.0", lifespan=lifespan)

@app.middleware("http")
async def timing_middleware(request: Request, call_next):
    start_time = time.time()
    response = await call_next(request)
    process_time = time.time() - start_time
    if process_time > 0.5:  # Log slow requests (> 500ms)
        logger.warning(f"{request.method} {request.url.path} took {process_time:.2f}s")
    response.headers["X-Process-Time"] = str(process_time)
    return response

app.add_middleware(GZipMiddleware, minimum_size=1000)
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:3000","https://tennisace.live","https://www.tennisace.live","https://tennisace.vercel.app"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

app.include_router(matches.router, prefix="/matches", tags=["matches"])
app.include_router(players.router, prefix="/players", tags=["players"])
app.include_router(tournaments.router, prefix="/tournaments", tags=["tournaments"])
app.include_router(results.router, prefix="/feed", tags=["feed"])
app.include_router(push.router, prefix="/push", tags=["push"])
app.include_router(news.router, prefix="/feed", tags=["news"])
app.include_router(votes.router, prefix="/votes", tags=["votes"])
app.include_router(admin.router, prefix="/admin", tags=["admin"])
app.include_router(sparring.router, prefix="/sparring", tags=["sparring"])
app.include_router(play_requests.router, prefix="/play-requests", tags=["play-requests"])
app.include_router(match_history.router, prefix="/match-history", tags=["match-history"])
app.include_router(coach_inquiries.router, prefix="/coach-inquiries", tags=["coach-inquiries"])
app.include_router(social.router, prefix="/social", tags=["social"])
app.include_router(safety.router, prefix="/safety", tags=["safety"])
app.include_router(media.router, prefix="/media", tags=["media"])
app.include_router(chat.router, prefix="/chat", tags=["chat"])
app.include_router(competitions.router, prefix="/competitions", tags=["competitions"])
app.include_router(recap.router, prefix="/recap", tags=["recap"])
app.include_router(referrals_router, prefix="/referrals", tags=["referrals"])
app.include_router(referral_redirect_router, prefix="/r", tags=["referrals"])

@app.get("/")
def root(): return {"app":"TennisAce","domain":"tennisace.live","status":"live"}

@app.get("/health")
def health(): return {"status":"ok"}

@app.get("/health/live")
async def health_live():
    """Diagnostic endpoint: live pipeline status, key health, cache state."""
    from app.services import tennis_api as _ta
    from app.services.redis_cache import get_cached

    raw_key = os.getenv("TENNIS_API_KEY", "")
    if not raw_key:
        key_status = "NOT_SET"
        masked = "—"
    elif len(raw_key) < 12:
        key_status = "TOO_SHORT"
        masked = raw_key[:4] + "..."
    else:
        key_status = "SET"
        masked = f"{raw_key[:8]}...{raw_key[-4:]}"

    cache = _ta._live_matches_cache
    cache_age = round(time.time() - cache["timestamp"], 1) if cache["timestamp"] else None
    mem_count = len(cache["data"]) if cache["data"] is not None else -1

    redis_fallback = await get_cached(_ta._REDIS_LIVE_KEY)
    redis_count = len(redis_fallback) if redis_fallback else 0

    return {
        "api_key_status": key_status,
        "api_key_masked": masked,
        "in_memory": {
            "match_count": mem_count,
            "age_seconds": cache_age,
            "source": cache.get("source", "none"),
        },
        "redis_fallback": {
            "match_count": redis_count,
        },
        "live_matches_total": max(mem_count, 0),
    }
