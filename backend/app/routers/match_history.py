"""Match records with opponent confirmation, stats, Elo rating and city leaderboards.

Only CONFIRMED matches count for stats/ratings. A match is created 'pending' by player 1; the opponent
(an existing profile, or someone who joins through the claim link) confirms or disputes it.
"""
import asyncio
import re
import secrets
import time
from datetime import date, datetime, timezone
from typing import Optional

import httpx
from fastapi import APIRouter, Header, HTTPException, Query

from app.services.auth import require_owner
from app.services.db import _headers, _ready, SUPABASE_URL
from app.routers.push import notify_profile

router = APIRouter()
BASE = f"{SUPABASE_URL}/rest/v1" if SUPABASE_URL else ""

SURFACES = {"hard", "clay", "grass", "carpet", "indoor"}
START_RATING = 1000
K_FACTOR = 32
PROVISIONAL_GAMES = 5
MAX_LOGS_PER_DAY = 20


# ── db helpers ────────────────────────────────────────────────────────────────

async def _get(table: str, params: dict) -> list:
    if not _ready():
        return []
    async with httpx.AsyncClient() as c:
        r = await c.get(f"{BASE}/{table}", headers=_headers(), params=params, timeout=15)
        if r.status_code != 200:
            return []
        data = r.json()
        return data if isinstance(data, list) else []


async def _post(table: str, body: dict) -> dict:
    if not _ready():
        raise HTTPException(503, "Database unavailable")
    async with httpx.AsyncClient() as c:
        r = await c.post(f"{BASE}/{table}", headers={**_headers(), "Prefer": "return=representation"}, json=body, timeout=15)
        if r.status_code not in (200, 201):
            raise HTTPException(r.status_code, r.text)
        data = r.json()
        return data[0] if isinstance(data, list) and data else {}


async def _patch(table: str, match: dict, body: dict) -> None:
    async with httpx.AsyncClient() as c:
        r = await c.patch(f"{BASE}/{table}", headers=_headers(), params=match, json=body, timeout=15)
        if r.status_code not in (200, 204):
            raise HTTPException(r.status_code, r.text)


async def _profiles(ids) -> dict:
    ids = [i for i in set(ids) if i]
    out: dict = {}
    for i in range(0, len(ids), 60):
        rows = await _get("sparring_profiles", {
            "id": f"in.({','.join(ids[i:i+60])})",
            "select": "id,name,photo_url,city,country,level,handle",
        })
        out.update({p["id"]: p for p in rows})
    return out


# ── score parsing ─────────────────────────────────────────────────────────────

_SET_RE = re.compile(r"^(\d{1,2})-(\d{1,2})(?:\((\d{1,2})\))?$")


def parse_score(score: str):
    """'6-4 3-6 10-8' -> [(6,4),(3,6),(10,8)] from player 1's view, or None if it isn't a clean score."""
    if not score:
        return None
    parts = [p for p in re.split(r"[\s,;]+", score.strip()) if p]
    if not 1 <= len(parts) <= 5:
        return None
    sets = []
    for p in parts:
        m = _SET_RE.match(p)
        if not m:
            return None
        a, b = int(m.group(1)), int(m.group(2))
        if a == b:
            return None
        sets.append((a, b))
    return sets


def winner_side_from_sets(sets) -> Optional[str]:
    p1 = sum(1 for a, b in sets if a > b)
    p2 = sum(1 for a, b in sets if b > a)
    if p1 == p2:
        return None
    return "p1" if p1 > p2 else "p2"


def flip_score(score: str) -> str:
    """Show a score from the other player's point of view."""
    sets = parse_score(score)
    if not sets:
        return score or ""
    return " ".join(f"{b}-{a}" for a, b in sets)


# ── rating (Elo replay of confirmed matches) ──────────────────────────────────

_rating_cache: dict = {"at": 0.0, "data": {}, "after": {}}


def invalidate_ratings() -> None:
    _rating_cache["at"] = 0.0


async def compute_ratings() -> dict:
    """profile_id -> {rating, games}. Replays every confirmed decisive match in order; cached 60s."""
    if time.time() - _rating_cache["at"] < 60 and _rating_cache["data"]:
        return _rating_cache["data"]
    rows = await _get("match_history", {
        "status": "eq.confirmed",
        "select": "id,player1_profile_id,player2_profile_id,winner_profile_id,played_at,created_at",
        "order": "played_at.asc,created_at.asc",
        "limit": "20000",
    })
    ratings: dict = {}
    after: dict = {}   # match id -> each player's rating right after that match
    for r in rows:
        a, b, w = r.get("player1_profile_id"), r.get("player2_profile_id"), r.get("winner_profile_id")
        if not a or not b or w not in (a, b):
            continue
        ra = ratings.setdefault(a, {"rating": float(START_RATING), "games": 0})
        rb = ratings.setdefault(b, {"rating": float(START_RATING), "games": 0})
        ea = 1 / (1 + 10 ** ((rb["rating"] - ra["rating"]) / 400))
        sa = 1.0 if w == a else 0.0
        ra["rating"] += K_FACTOR * (sa - ea)
        rb["rating"] += K_FACTOR * ((1 - sa) - (1 - ea))
        ra["games"] += 1
        rb["games"] += 1
        after[r["id"]] = {a: int(round(ra["rating"])), b: int(round(rb["rating"]))}
    data = {k: {"rating": int(round(v["rating"])), "games": v["games"]} for k, v in ratings.items()}
    _rating_cache.update({"at": time.time(), "data": data, "after": after})
    return data


# ── POST /match-history : log a match (pending until the opponent confirms) ───

@router.post("", status_code=201)
async def log_match(body: dict, authorization: str = Header("")):
    p1 = body.get("player1_profile_id")
    p2 = body.get("player2_profile_id") or None
    if not p1:
        raise HTTPException(422, "player1_profile_id is required")
    await require_owner(p1, authorization)
    if p2 and p2 == p1:
        raise HTTPException(422, "Players must be different")
    opp_name = (body.get("opponent_name") or "").strip()[:60] or None
    if not p2 and not opp_name:
        raise HTTPException(422, "Pick an opponent or enter their name")

    score = (body.get("score") or "").strip()[:40]
    sets = parse_score(score)
    side = winner_side_from_sets(sets) if sets else None
    if not side:
        # fallback for retired/walkover/legacy clients: explicit winner
        w = body.get("winner_profile_id")
        if p2 and w in (p1, p2):
            side = "p1" if w == p1 else "p2"
        elif body.get("result") in ("win", "loss"):
            side = "p1" if body["result"] == "win" else "p2"
    if not side:
        raise HTTPException(422, "Enter a valid score like 6-4 3-6 10-8")

    played_at = str(body.get("played_at") or date.today().isoformat())
    try:
        if date.fromisoformat(played_at) > date.today():
            raise HTTPException(422, "Match date can't be in the future")
    except ValueError:
        raise HTTPException(422, "played_at must be YYYY-MM-DD")

    surface = (body.get("surface") or "").lower() or None
    if surface and surface not in SURFACES:
        raise HTTPException(422, "Unknown surface")

    # daily cap + duplicate guard
    today = datetime.now(timezone.utc).date().isoformat()
    todays = await _get("match_history", {"logged_by": f"eq.{p1}", "created_at": f"gte.{today}", "select": "id", "limit": str(MAX_LOGS_PER_DAY + 1)})
    if len(todays) >= MAX_LOGS_PER_DAY:
        raise HTTPException(429, "Too many matches logged today")
    if p2:
        dup = await _get("match_history", {
            "player1_profile_id": f"eq.{p1}", "player2_profile_id": f"eq.{p2}",
            "played_at": f"eq.{played_at}", "score": f"eq.{score}", "status": "neq.disputed", "select": "id", "limit": "1"})
        if dup:
            raise HTTPException(409, "You already logged this match")

    token = secrets.token_urlsafe(9)
    row = {
        "player1_profile_id": p1,
        "player2_profile_id": p2,
        "opponent_name":      None if p2 else opp_name,
        "logged_by":          p1,
        "status":             "pending",
        "claim_token":        token,
        "winner_side":        side,
        "winner_profile_id":  (p1 if side == "p1" else p2) if p2 else (p1 if side == "p1" else None),
        "score":              score or None,
        "surface":            surface,
        "format":             body.get("format") or "singles",
        "play_request_id":    body.get("play_request_id") or None,
        "played_at":          played_at,
        "notes":              (body.get("notes") or "").strip()[:300] or None,
    }
    saved = await _post("match_history", row)

    if p2:
        me = (await _profiles([p1])).get(p1, {})
        asyncio.create_task(notify_profile(
            p2, "Confirm your match 🎾",
            f"{me.get('name', 'A player')} logged {score or 'a match'} against you. Tap to confirm.",
            f"/m/{token}", "match"))
    return {"id": saved.get("id"), "status": "pending", "claim_token": token, "confirm_path": f"/m/{token}"}


# ── claim link (public summary, then confirm/dispute) ─────────────────────────

async def _match_by_token(token: str) -> dict:
    rows = await _get("match_history", {"claim_token": f"eq.{token}", "select": "*", "limit": "1"})
    if not rows:
        raise HTTPException(404, "This match link isn't valid any more")
    return rows[0]


@router.get("/claim/{token}")
async def claim_summary(token: str):
    m = await _match_by_token(token)
    profs = await _profiles([m.get("player1_profile_id"), m.get("player2_profile_id")])
    p1 = profs.get(m["player1_profile_id"], {})
    p2 = profs.get(m.get("player2_profile_id") or "", {}) or {"name": m.get("opponent_name") or "Opponent"}
    return {
        "id": m["id"], "status": m["status"], "score": m.get("score"), "surface": m.get("surface"),
        "played_at": m.get("played_at"), "winner_side": m.get("winner_side"),
        "player1": p1, "player2": p2,
        "invited_open": not m.get("player2_profile_id"),   # anyone (except p1) may claim it
        "player2_profile_id": m.get("player2_profile_id"),
    }


@router.post("/claim/{token}/respond")
async def respond(token: str, body: dict, authorization: str = Header("")):
    action = body.get("action")
    pid = body.get("profile_id")
    if action not in ("confirm", "dispute") or not pid:
        raise HTTPException(422, "action (confirm|dispute) and profile_id are required")
    await require_owner(pid, authorization)
    m = await _match_by_token(token)
    if m["status"] != "pending":
        raise HTTPException(409, f"This match is already {m['status']}")
    if pid == m["player1_profile_id"]:
        raise HTTPException(403, "You can't confirm your own match. Ask your opponent.")
    if m.get("player2_profile_id") and m["player2_profile_id"] != pid:
        raise HTTPException(403, "This match was logged against someone else")

    update: dict = {"player2_profile_id": pid, "opponent_name": None}
    side = m.get("winner_side")
    update["winner_profile_id"] = m["player1_profile_id"] if side == "p1" else pid
    if action == "confirm":
        update.update({"status": "confirmed", "confirmed_at": datetime.now(timezone.utc).isoformat(), "claim_token": None})
    else:
        update.update({"status": "disputed", "claim_token": None})
    await _patch("match_history", {"id": f"eq.{m['id']}"}, update)
    invalidate_ratings()

    me = (await _profiles([pid])).get(pid, {})
    asyncio.create_task(notify_profile(
        m["player1_profile_id"],
        "Match confirmed ✅" if action == "confirm" else "Match disputed ⚠️",
        f"{me.get('name', 'Your opponent')} {'confirmed' if action == 'confirm' else 'disputed'} your {m.get('score') or 'match'}.",
        f"/sparring/{m['player1_profile_id']}", "match"))
    return {"status": update["status"], "match_id": m["id"]}


@router.get("/pending")
async def pending(profile_id: str = Query(...), authorization: str = Header("")):
    """Matches waiting for this profile to confirm, and ones it logged that are still waiting."""
    await require_owner(profile_id, authorization)
    to_confirm = await _get("match_history", {"player2_profile_id": f"eq.{profile_id}", "status": "eq.pending",
                                              "select": "*", "order": "created_at.desc", "limit": "30"})
    waiting = await _get("match_history", {"logged_by": f"eq.{profile_id}", "status": "eq.pending",
                                           "select": "*", "order": "created_at.desc", "limit": "30"})
    profs = await _profiles([m["player1_profile_id"] for m in to_confirm] + [m.get("player2_profile_id") for m in waiting])
    for m in to_confirm:
        m["opponent"] = profs.get(m["player1_profile_id"], {})
    for m in waiting:
        m["opponent"] = profs.get(m.get("player2_profile_id") or "", {}) or {"name": m.get("opponent_name") or "Opponent"}
    return {"to_confirm": to_confirm, "waiting": waiting}


@router.delete("/{match_id}")
async def delete_pending(match_id: str, authorization: str = Header("")):
    rows = await _get("match_history", {"id": f"eq.{match_id}", "select": "id,logged_by,status", "limit": "1"})
    if not rows:
        raise HTTPException(404, "Match not found")
    await require_owner(rows[0]["logged_by"], authorization)
    if rows[0]["status"] == "confirmed":
        raise HTTPException(409, "Confirmed matches can't be deleted")
    async with httpx.AsyncClient() as c:
        await c.delete(f"{BASE}/match_history", headers=_headers(), params={"id": f"eq.{match_id}"}, timeout=15)
    return {"deleted": True}


# ── reads (confirmed matches only) ────────────────────────────────────────────

def _result_for(m: dict, pid: str) -> str:
    w = m.get("winner_profile_id")
    return "draw" if w is None else ("win" if w == pid else "loss")


@router.get("")
async def get_match_history(profile_id: str = Query(...)):
    rows = await _get("match_history", {
        "or": f"(player1_profile_id.eq.{profile_id},player2_profile_id.eq.{profile_id})",
        "status": "eq.confirmed",
        "select": "*", "order": "played_at.desc,created_at.desc", "limit": "100",
    })
    if not rows:
        return {"matches": [], "wins": 0, "losses": 0, "draws": 0}
    opp_ids = [r["player2_profile_id"] if r["player1_profile_id"] == profile_id else r["player1_profile_id"] for r in rows]
    profs = await _profiles(opp_ids)
    wins = losses = draws = 0
    for r, opp in zip(rows, opp_ids):
        r["opponent"] = profs.get(opp or "", {})
        r["result"] = _result_for(r, profile_id)
        # show the score from THIS profile's point of view
        if r["player2_profile_id"] == profile_id and r.get("score"):
            r["score"] = flip_score(r["score"])
        wins += r["result"] == "win"; losses += r["result"] == "loss"; draws += r["result"] == "draw"
        r.pop("claim_token", None)
    return {"matches": rows, "wins": wins, "losses": losses, "draws": draws}


@router.get("/stats")
async def stats(profile_id: str = Query(...)):
    rows = await _get("match_history", {
        "or": f"(player1_profile_id.eq.{profile_id},player2_profile_id.eq.{profile_id})",
        "status": "eq.confirmed", "select": "*", "order": "played_at.desc,created_at.desc", "limit": "500",
    })
    ratings = await compute_ratings()
    mine = ratings.get(profile_id, {"rating": START_RATING, "games": 0})

    results = [(m, _result_for(m, profile_id)) for m in rows]
    decisive = [(m, r) for m, r in results if r != "draw"]
    wins = sum(1 for _, r in decisive if r == "win")
    losses = sum(1 for _, r in decisive if r == "loss")

    streak = {"type": None, "count": 0}
    for _, r in decisive:
        if streak["type"] is None:
            streak = {"type": r, "count": 1}
        elif streak["type"] == r:
            streak["count"] += 1
        else:
            break

    by_surface: dict = {}
    for m, r in decisive:
        s = (m.get("surface") or "unknown").lower()
        d = by_surface.setdefault(s, {"wins": 0, "losses": 0})
        d["wins" if r == "win" else "losses"] += 1

    opp_ids = [m["player2_profile_id"] if m["player1_profile_id"] == profile_id else m["player1_profile_id"] for m, _ in decisive]
    rivals: dict = {}
    for (m, r), oid in zip(decisive, opp_ids):
        if not oid:
            continue
        d = rivals.setdefault(oid, {"wins": 0, "losses": 0})
        d["wins" if r == "win" else "losses"] += 1
    top = sorted(rivals.items(), key=lambda kv: -(kv[1]["wins"] + kv[1]["losses"]))[:5]
    profs = await _profiles([k for k, _ in top])
    rival_list = [{"profile": profs.get(k, {"id": k}), **v} for k, v in top]

    # city rank
    me = (await _profiles([profile_id])).get(profile_id, {})
    rank = None
    if me.get("city") and mine["games"] > 0:
        peers = await _get("sparring_profiles", {"city": f"ilike.{me['city']}", "select": "id", "limit": "1000"})
        peer_ids = {p["id"] for p in peers}
        board = sorted([(pid, v["rating"]) for pid, v in ratings.items() if pid in peer_ids], key=lambda x: -x[1])
        rank = next((i + 1 for i, (pid, _) in enumerate(board) if pid == profile_id), None)

    return {
        "rating": mine["rating"], "rated_games": mine["games"], "provisional": mine["games"] < PROVISIONAL_GAMES,
        "played": len(decisive), "wins": wins, "losses": losses,
        "win_pct": round(100 * wins / len(decisive)) if decisive else None,
        "streak": streak, "last5": ["W" if r == "win" else "L" for _, r in decisive[:5]],
        "surfaces": by_surface, "rivals": rival_list,
        "city": me.get("city"), "city_rank": rank,
    }


@router.get("/leaderboard")
async def leaderboard(city: Optional[str] = Query(None), limit: int = Query(25, le=100)):
    ratings = await compute_ratings()
    if not ratings:
        return {"players": []}
    if city:
        peers = await _get("sparring_profiles", {"city": f"ilike.{city.strip()}", "select": "id,name,photo_url,city,level,handle", "limit": "1000"})
        pool = {p["id"]: p for p in peers if p["id"] in ratings}
    else:
        top_ids = [k for k, _ in sorted(ratings.items(), key=lambda kv: -kv[1]["rating"])[:200]]
        pool = await _profiles(top_ids)
    ranked = sorted(pool.values(), key=lambda p: -ratings[p["id"]]["rating"])[:limit]
    return {"players": [
        {**p, "rating": ratings[p["id"]]["rating"], "games": ratings[p["id"]]["games"],
         "provisional": ratings[p["id"]]["games"] < PROVISIONAL_GAMES, "rank": i + 1}
        for i, p in enumerate(ranked)
    ]}


@router.get("/card/{match_id}")
async def card(match_id: str):
    """Everything the shareable scorecard image needs. Confirmed matches only."""
    rows = await _get("match_history", {"id": f"eq.{match_id}", "status": "eq.confirmed", "select": "*", "limit": "1"})
    if not rows:
        raise HTTPException(404, "Match not found")
    m = rows[0]
    profs = await _profiles([m["player1_profile_id"], m["player2_profile_id"]])
    ratings = await compute_ratings()
    at_match = _rating_cache.get("after", {}).get(match_id, {})   # rating right after THIS match, not today's
    def side(pid):
        p = profs.get(pid, {})
        return {"id": pid, "name": p.get("name", "Player"), "photo_url": p.get("photo_url"), "city": p.get("city"),
                "rating": at_match.get(pid, ratings.get(pid, {}).get("rating", START_RATING))}
    w = m.get("winner_profile_id")
    return {
        "id": m["id"], "score": m.get("score"), "sets": parse_score(m.get("score") or "") or [],
        "surface": m.get("surface"), "played_at": m.get("played_at"), "format": m.get("format"),
        "player1": side(m["player1_profile_id"]), "player2": side(m["player2_profile_id"]),
        "winner": "p1" if w == m["player1_profile_id"] else ("p2" if w == m["player2_profile_id"] else None),
    }


@router.get("/h2h")
async def get_h2h(player1: str = Query(...), player2: str = Query(...)):
    rows = await _get("match_history", {
        "or": f"(and(player1_profile_id.eq.{player1},player2_profile_id.eq.{player2}),and(player1_profile_id.eq.{player2},player2_profile_id.eq.{player1}))",
        "status": "eq.confirmed", "select": "*", "order": "played_at.desc", "limit": "50",
    })
    p1_wins = p2_wins = draws = 0
    for r in rows:
        w = r.get("winner_profile_id")
        if w is None: draws += 1
        elif w == player1: p1_wins += 1
        else: p2_wins += 1
        r.pop("claim_token", None)
    return {"total": len(rows), "player1_wins": p1_wins, "player2_wins": p2_wins, "draws": draws, "matches": rows}
