"""Weekly recap: a Sunday-evening push with your week's matches, rating change and city rank.

Runs from a tiny hourly loop inside the API process (see lifespan in main.py). `recap_runs` has one row per
ISO week, claimed BEFORE sending, so a restart or a second instance can never send the same week twice.
If that table is missing nothing is sent."""
import asyncio
import logging
from datetime import datetime, timedelta, timezone

import httpx
from fastapi import APIRouter, Header, Query

from app.routers.match_history import (START_RATING, _get, _team, _winner_side, compute_ratings, _rating_cache)
from app.routers.push import notify_profile
from app.services.auth import require_owner
from app.services.cities import city_params
from app.services.db import _headers, _ready, SUPABASE_URL

log = logging.getLogger("recap")
router = APIRouter()
IST = timezone(timedelta(hours=5, minutes=30))
BASE = f"{SUPABASE_URL}/rest/v1" if SUPABASE_URL else ""


async def build_recaps(days: int = 7, only: str = "", now: datetime = None) -> dict:
    """profile_id -> {title, body, url, matches, wins, losses}. Confirmed matches in the window only."""
    now = now or datetime.now(timezone.utc)
    since = (now - timedelta(days=days)).date().isoformat()
    await compute_ratings("singles")
    await compute_ratings("doubles")
    rows = await _get("match_history", {
        "status": "eq.confirmed",
        "select": "id,format,player1_profile_id,player1b_profile_id,player2_profile_id,player2b_profile_id,winner_profile_id,winner_side,played_at,created_at",
        "order": "played_at.asc,created_at.asc", "limit": "20000"})
    stats: dict = {}
    prev: dict = {}
    for r in rows:
        fmt = "doubles" if r.get("format") == "doubles" else "singles"
        side, t1, t2 = _winner_side(r), _team(r, "p1"), _team(r, "p2")
        if not side or not t1 or not t2:
            continue
        after = _rating_cache[fmt].get("after", {}).get(r["id"], {})
        in_window = (r.get("played_at") or r.get("created_at") or "")[:10] >= since
        for pid in t1 + t2:
            key = (pid, fmt)
            if in_window and (not only or pid == only):
                s = stats.setdefault(pid, {"w": 0, "l": 0, "fmts": {}})
                s["w" if (pid in t1) == (side == "p1") else "l"] += 1
                f = s["fmts"].setdefault(fmt, {"prior": prev.get(key, START_RATING)})
                f["last"] = after.get(pid, prev.get(key, START_RATING))
            if pid in after:
                prev[key] = after[pid]
    if not stats:
        return {}

    ids = list(stats)
    profs: dict = {}
    for i in range(0, len(ids), 60):
        for p in await _get("sparring_profiles", {"id": f"in.({','.join(ids[i:i+60])})", "select": "id,name,city"}):
            profs[p["id"]] = p
    singles = _rating_cache["singles"].get("data") or {}
    pools: dict = {}
    out: dict = {}
    for pid, s in stats.items():
        n = s["w"] + s["l"]
        fmt = "singles" if "singles" in s["fmts"] else "doubles"
        f = s["fmts"][fmt]
        delta = f["last"] - f["prior"]
        parts = [f"{n} match{'es' if n != 1 else ''}", f"{s['w']}W-{s['l']}L",
                 (f"rating {delta:+d} to {f['last']}" if delta else f"rating {f['last']}") + (" (doubles)" if fmt == "doubles" else "")]
        city = (profs.get(pid) or {}).get("city") or ""
        if fmt == "singles" and city:
            if city not in pools:
                peers = await _get("sparring_profiles", {**city_params(city), "select": "id", "limit": "1000"})
                pools[city] = [singles[p["id"]]["rating"] for p in peers if p["id"] in singles]
            if len(pools[city]) >= 2:
                parts.append(f"#{1 + sum(1 for x in pools[city] if x > singles[pid]['rating'])} in {city}")
        out[pid] = {"title": "Your week on TennisAce 🎾", "body": " · ".join(parts), "url": f"/sparring/{pid}?tab=history",
                    "matches": n, "wins": s["w"], "losses": s["l"]}
    return out


async def _claim_week(week_key: str) -> bool:
    if not _ready():
        return False
    async with httpx.AsyncClient() as c:
        r = await c.post(f"{BASE}/recap_runs", headers={**_headers(), "Prefer": "return=minimal"}, json={"week_key": week_key}, timeout=10)
    if r.status_code in (200, 201, 204):
        return True
    if r.status_code != 409:
        log.warning("recap: cannot claim week %s (%s), is recap_runs created?", week_key, r.status_code)
    return False


async def send_weekly_recaps(now: datetime = None) -> dict:
    now = (now or datetime.now(timezone.utc)).astimezone(IST)
    iso = now.isocalendar()
    week_key = f"{iso[0]}-W{iso[1]:02d}"
    if not await _claim_week(week_key):
        return {"week": week_key, "sent": 0, "skipped": True}
    recaps = await build_recaps(now=now)
    sent = 0
    for pid, r in recaps.items():
        try:
            if await notify_profile(pid, r["title"], r["body"], r["url"], "weekly-recap"):
                sent += 1
        except Exception:
            log.exception("recap push failed for %s", pid)
        await asyncio.sleep(0.2)
    async with httpx.AsyncClient() as c:
        await c.patch(f"{BASE}/recap_runs", headers=_headers(), params={"week_key": f"eq.{week_key}"}, json={"sent": sent}, timeout=10)
    log.info("recap: %s players, %s delivered", len(recaps), sent)
    return {"week": week_key, "players": len(recaps), "sent": sent}


async def recap_loop():
    """Check hourly; from Sunday 18:00 India time the first check of the week sends."""
    await asyncio.sleep(120)
    while True:
        try:
            if datetime.now(IST).weekday() == 6 and datetime.now(IST).hour >= 18:
                await send_weekly_recaps()
        except Exception:
            log.exception("recap loop")
        await asyncio.sleep(3600)


@router.get("/preview")
async def preview(profile_id: str = Query(...), authorization: str = Header(default="")):
    """What your recap would say right now (your own profile only)."""
    await require_owner(profile_id, authorization)
    got = (await build_recaps(only=profile_id)).get(profile_id)
    return {"has_recap": bool(got), **(got or {})}
