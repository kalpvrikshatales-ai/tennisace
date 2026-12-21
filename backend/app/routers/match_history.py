"""Match records with opponent confirmation, stats, Elo rating and city leaderboards.

Only CONFIRMED matches count for stats/ratings. A match is created 'pending' by player 1; the opponent
(an existing profile, or someone who joins through the claim link) confirms or disputes it.
"""
import asyncio
import re
import secrets
import time
from datetime import date, datetime, timedelta, timezone
from typing import Optional

import httpx
from fastapi import APIRouter, Header, HTTPException, Query

from app.services.auth import caller_email, require_owner
from app.services.cities import city_params
from app.services.db import _headers, _ready, SUPABASE_URL
from app.routers.push import notify_profile, notify_email
from app.services import badges as badge_rules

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


# ── teams / sides (singles and doubles share the same columns) ───────────────

def _winner_side(m: dict) -> Optional[str]:
    side = m.get("winner_side")
    if side in ("p1", "p2"):
        return side
    w = m.get("winner_profile_id")          # legacy rows
    if w and w == m.get("player1_profile_id"):
        return "p1"
    if w and w == m.get("player2_profile_id"):
        return "p2"
    return None


def _team(m: dict, side: str) -> list:
    ids = (m.get("player1_profile_id"), m.get("player1b_profile_id")) if side == "p1" \
        else (m.get("player2_profile_id"), m.get("player2b_profile_id"))
    return [x for x in ids if x]


def _my_side(m: dict, pid: str) -> Optional[str]:
    if pid in _team(m, "p1"):
        return "p1"
    if pid in _team(m, "p2"):
        return "p2"
    return None


def _result_for(m: dict, pid: str) -> str:
    ws, me = _winner_side(m), _my_side(m, pid)
    if not ws or not me:
        return "draw"
    return "win" if ws == me else "loss"


def _involved(pid: str) -> str:
    return (f"(player1_profile_id.eq.{pid},player1b_profile_id.eq.{pid},"
            f"player2_profile_id.eq.{pid},player2b_profile_id.eq.{pid})")


def _fmt_filter(fmt: str) -> dict:
    return {"format": "eq.doubles"} if fmt == "doubles" else {"or": "(format.is.null,format.neq.doubles)"}


def _people(m: dict, profs: dict, side: str) -> list:
    """The people on one side, registered (with profile) or guest (name only)."""
    if side == "p1":
        slots = [(m.get("player1_profile_id"), None), (m.get("player1b_profile_id"), m.get("partner_name"))]
    else:
        slots = [(m.get("player2_profile_id"), m.get("opponent_name")), (m.get("player2b_profile_id"), m.get("opponent2_name"))]
    out = []
    for pid, guest in slots:
        if pid:
            out.append(profs.get(pid) or {"id": pid, "name": "Player"})
        elif guest:
            out.append({"id": None, "name": guest})
    return out


def _all_ids(m: dict) -> list:
    return [m.get(k) for k in ("player1_profile_id", "player1b_profile_id", "player2_profile_id", "player2b_profile_id")]


# ── rating (Elo replay of confirmed matches; doubles has its own pool) ────────

_rating_cache: dict = {f: {"at": 0.0, "data": {}, "after": {}, "before": {}} for f in ("singles", "doubles")}


def invalidate_ratings() -> None:
    for c in _rating_cache.values():
        c["at"] = 0.0


async def compute_ratings(fmt: str = "singles") -> dict:
    """profile_id -> {rating, games}. Replays every confirmed decisive match in order; cached 60s per format.
    A team's strength is the average of its players' ratings; every registered player moves by the same delta."""
    fmt = "doubles" if fmt == "doubles" else "singles"
    cache = _rating_cache[fmt]
    if time.time() - cache["at"] < 60 and cache["data"]:
        return cache["data"]
    rows = await _get("match_history", {
        **_fmt_filter(fmt),
        "status": "eq.confirmed",
        "select": "id,player1_profile_id,player1b_profile_id,player2_profile_id,player2b_profile_id,winner_profile_id,winner_side,played_at,created_at",
        "order": "played_at.asc,created_at.asc",
        "limit": "20000",
    })
    ratings: dict = {}
    after: dict = {}   # match id -> each player's rating right after that match
    before: dict = {}  # match id -> each player's rating right before that match
    for r in rows:
        side = _winner_side(r)
        t1, t2 = _team(r, "p1"), _team(r, "p2")
        if not side or not t1 or not t2:
            continue
        for pid in t1 + t2:
            ratings.setdefault(pid, {"rating": float(START_RATING), "games": 0})
        r1 = sum(ratings[p]["rating"] for p in t1) / len(t1)
        r2 = sum(ratings[p]["rating"] for p in t2) / len(t2)
        before[r["id"]] = {pid: int(round(ratings[pid]["rating"])) for pid in t1 + t2}
        e1 = 1 / (1 + 10 ** ((r2 - r1) / 400))
        s1 = 1.0 if side == "p1" else 0.0
        for pid in t1:
            ratings[pid]["rating"] += K_FACTOR * (s1 - e1)
            ratings[pid]["games"] += 1
        for pid in t2:
            ratings[pid]["rating"] += K_FACTOR * ((1 - s1) - (1 - e1))
            ratings[pid]["games"] += 1
        after[r["id"]] = {pid: int(round(ratings[pid]["rating"])) for pid in t1 + t2}
    data = {k: {"rating": int(round(v["rating"])), "games": v["games"]} for k, v in ratings.items()}
    cache.update({"at": time.time(), "data": data, "after": after, "before": before})
    return data


# ── POST /match-history : log a match (pending until the opponent confirms) ───

@router.post("", status_code=201)
async def log_match(body: dict, authorization: str = Header("")):
    p1 = body.get("player1_profile_id")
    if not p1:
        raise HTTPException(422, "player1_profile_id is required")
    await require_owner(p1, authorization)

    fmt = "doubles" if body.get("format") == "doubles" else "singles"
    p2 = body.get("player2_profile_id") or None
    p1b = (body.get("player1b_profile_id") or None) if fmt == "doubles" else None
    p2b = (body.get("player2b_profile_id") or None) if fmt == "doubles" else None
    partner_name = ((body.get("partner_name") or "").strip()[:60] or None) if fmt == "doubles" else None
    opp_name = (body.get("opponent_name") or "").strip()[:60] or None
    opp2_name = ((body.get("opponent2_name") or "").strip()[:60] or None) if fmt == "doubles" else None

    if not p2 and not opp_name:
        raise HTTPException(422, "Pick an opponent or enter their name")
    if fmt == "doubles":
        if not (p1b or partner_name):
            raise HTTPException(422, "Add your partner")
        if not (p2b or opp2_name):
            raise HTTPException(422, "Add both opponents")
    ids = [x for x in (p1, p1b, p2, p2b) if x]
    if len(set(ids)) != len(ids):
        raise HTTPException(422, "Each player can only appear once")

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

    comp_id = body.get("competition_id") or None
    fixture_id = body.get("fixture_id") or None
    if comp_id:
        if fmt != "singles":
            raise HTTPException(422, "Competitions are singles for now")
        from app.routers import competitions as comp   # local import: competitions also imports this module
        await comp.validate_for_match(comp_id, fixture_id, p1, p2)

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
        "player1_profile_id": p1, "player1b_profile_id": p1b,
        "player2_profile_id": p2, "player2b_profile_id": p2b,
        "partner_name":       partner_name,
        "opponent_name":      None if p2 else opp_name,
        "opponent2_name":     None if p2b else opp2_name,
        "logged_by":          p1,
        "status":             "pending",
        "claim_token":        token,
        "winner_side":        side,
        "winner_profile_id":  (p1 if side == "p1" else p2) if p2 else (p1 if side == "p1" else None),
        "score":              score or None,
        "surface":            surface,
        "format":             fmt,
        "play_request_id":    body.get("play_request_id") or None,
        "competition_id":     comp_id,
        "fixture_id":         fixture_id,
        "played_at":          played_at,
        "notes":              (body.get("notes") or "").strip()[:300] or None,
    }
    saved = await _post("match_history", row)

    me = (await _profiles([p1])).get(p1, {})
    for target in (p2, p2b):
        if target:
            asyncio.create_task(notify_profile(
                target, "Confirm your match 🎾",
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
    profs = await _profiles(_all_ids(m))
    team1, team2 = _people(m, profs, "p1"), _people(m, profs, "p2")
    return {
        "id": m["id"], "status": m["status"], "score": m.get("score"), "surface": m.get("surface"),
        "format": m.get("format") or "singles", "played_at": m.get("played_at"), "winner_side": m.get("winner_side"),
        "team1": team1, "team2": team2,
        "player1": team1[0] if team1 else {}, "player2": team2[0] if team2 else {"name": m.get("opponent_name") or "Opponent"},
        "invited_open": not m.get("player2_profile_id"),   # anyone (except team 1) may claim it
        "player2_profile_id": m.get("player2_profile_id"),
        "competition_id": m.get("competition_id"),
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
    if pid in _team(m, "p1"):
        raise HTTPException(403, "You can't confirm your own side. Ask your opponent.")
    if m.get("player2_profile_id") and pid not in _team(m, "p2"):
        raise HTTPException(403, "This match was logged against someone else")

    update: dict = {}
    if not m.get("player2_profile_id"):
        # open invite: the person confirming takes the opponent-1 slot
        update["player2_profile_id"] = pid
        update["opponent_name"] = None
        if pid == m.get("player2b_profile_id"):          # they were already opponent 2: shift the guest over
            update["player2b_profile_id"] = None
            update["opponent2_name"] = m.get("opponent_name")
    side = m.get("winner_side")
    p2rep = update.get("player2_profile_id") or m.get("player2_profile_id")
    update["winner_profile_id"] = m["player1_profile_id"] if side == "p1" else p2rep

    merged = {**m, **update}
    if action == "confirm":
        if m.get("fixture_id"):
            from app.routers import competitions as comp
            await comp.ensure_fixture_open(m["fixture_id"])
        update.update({"status": "confirmed", "confirmed_at": datetime.now(timezone.utc).isoformat(), "claim_token": None})
    else:
        update.update({"status": "disputed", "claim_token": None})
    await _patch("match_history", {"id": f"eq.{m['id']}"}, update)
    invalidate_ratings()

    if action == "confirm" and m.get("fixture_id"):
        from app.routers import competitions as comp
        await comp.on_match_confirmed({**merged, **update})

    if action == "confirm":
        asyncio.create_task(_announce_badges({**m, **update}))

    me = (await _profiles([pid])).get(pid, {})
    asyncio.create_task(notify_profile(
        m["player1_profile_id"],
        "Match confirmed ✅" if action == "confirm" else "Match disputed ⚠️",
        f"{me.get('name', 'Your opponent')} {'confirmed' if action == 'confirm' else 'disputed'} your {m.get('score') or 'match'}.",
        f"/sparring/{m['player1_profile_id']}", "match"))
    return {"status": update["status"], "match_id": m["id"]}


@router.get("/pending/count")
async def pending_count(profile_id: str = Query(...), authorization: str = Header("")):
    await require_owner(profile_id, authorization)
    rows = await _get("match_history", {
        "or": f"(player2_profile_id.eq.{profile_id},player2b_profile_id.eq.{profile_id})",
        "status": "eq.pending", "select": "id", "limit": "50"})
    return {"count": len(rows)}


@router.get("/pending")
async def pending(profile_id: str = Query(...), authorization: str = Header("")):
    """Matches waiting for this profile to confirm, and ones it logged that are still waiting."""
    await require_owner(profile_id, authorization)
    to_confirm = await _get("match_history", {
        "or": f"(player2_profile_id.eq.{profile_id},player2b_profile_id.eq.{profile_id})",
        "status": "eq.pending", "select": "*", "order": "created_at.desc", "limit": "30"})
    waiting = await _get("match_history", {"logged_by": f"eq.{profile_id}", "status": "eq.pending",
                                           "select": "*", "order": "created_at.desc", "limit": "30"})
    ids = [i for m in to_confirm + waiting for i in _all_ids(m)]
    profs = await _profiles(ids)
    for m in to_confirm:
        m["opponent"] = profs.get(m["player1_profile_id"], {})
        m["team1"] = _people(m, profs, "p1")
        m["team2"] = _people(m, profs, "p2")
    for m in waiting:
        m["team1"] = _people(m, profs, "p1")
        m["team2"] = _people(m, profs, "p2")
        m["opponent"] = (m["team2"] or [{"name": "Opponent"}])[0]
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

@router.get("")
async def get_match_history(profile_id: str = Query(...)):
    rows = await _get("match_history", {
        "or": _involved(profile_id), "status": "eq.confirmed",
        "select": "*", "order": "played_at.desc,created_at.desc", "limit": "100",
    })
    if not rows:
        return {"matches": [], "wins": 0, "losses": 0, "draws": 0}
    profs = await _profiles([i for m in rows for i in _all_ids(m)])
    wins = losses = draws = 0
    for r in rows:
        me = _my_side(r, profile_id)
        mine = _team(r, me) if me else []
        other = "p2" if me == "p1" else "p1"
        r["result"] = _result_for(r, profile_id)
        r["format"] = r.get("format") or "singles"
        r["partner"] = next((x for x in _people(r, profs, me or "p1") if x.get("id") != profile_id), None) if r["format"] == "doubles" else None
        r["opponents"] = _people(r, profs, other)
        r["opponent"] = (r["opponents"] or [{}])[0]
        if me == "p2" and r.get("score"):
            r["score"] = flip_score(r["score"])
        wins += r["result"] == "win"; losses += r["result"] == "loss"; draws += r["result"] == "draw"
        r.pop("claim_token", None)
    return {"matches": rows, "wins": wins, "losses": losses, "draws": draws}


@router.get("/stats")
async def stats(profile_id: str = Query(...), fmt: str = Query("singles", alias="format")):
    fmt = "doubles" if fmt == "doubles" else "singles"
    rows = await _get("match_history", {
        "or": _involved(profile_id), "status": "eq.confirmed",
        "select": "*", "order": "played_at.desc,created_at.desc", "limit": "500",
    })
    # one `or` filter per request, so the format split happens here
    rows = [r for r in rows if ((r.get("format") or "singles") == "doubles") == (fmt == "doubles")]
    ratings = await compute_ratings(fmt)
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
        sfc = (m.get("surface") or "unknown").lower()
        d = by_surface.setdefault(sfc, {"wins": 0, "losses": 0})
        d["wins" if r == "win" else "losses"] += 1

    # rivals (singles) / partners (doubles)
    tally: dict = {}
    for m, r in decisive:
        me = _my_side(m, profile_id)
        if fmt == "doubles":
            others = [x for x in _team(m, me) if x != profile_id]
        else:
            others = _team(m, "p2" if me == "p1" else "p1")
        for oid in others:
            d = tally.setdefault(oid, {"wins": 0, "losses": 0})
            d["wins" if r == "win" else "losses"] += 1
    top = sorted(tally.items(), key=lambda kv: -(kv[1]["wins"] + kv[1]["losses"]))[:5]
    profs = await _profiles([k for k, _ in top])
    people = [{"profile": profs.get(k, {"id": k}), **v} for k, v in top]

    me_p = (await _profiles([profile_id])).get(profile_id, {})
    rank = None
    if me_p.get("city") and mine["games"] > 0:
        peers = await _get("sparring_profiles", {**city_params(me_p["city"]), "select": "id", "limit": "1000"})
        peer_ids = {p["id"] for p in peers}
        board = sorted([(pid, v["rating"]) for pid, v in ratings.items() if pid in peer_ids], key=lambda x: -x[1])
        rank = next((i + 1 for i, (pid, _) in enumerate(board) if pid == profile_id), None)

    return {
        "format": fmt,
        "rating": mine["rating"], "rated_games": mine["games"], "provisional": mine["games"] < PROVISIONAL_GAMES,
        "played": len(decisive), "wins": wins, "losses": losses,
        "win_pct": round(100 * wins / len(decisive)) if decisive else None,
        "streak": streak, "last5": ["W" if r == "win" else "L" for _, r in decisive[:5]],
        "surfaces": by_surface,
        "rivals": people if fmt == "singles" else [], "partners": people if fmt == "doubles" else [],
        "city": me_p.get("city"), "city_rank": rank,
    }


@router.get("/leaderboard")
async def leaderboard(city: Optional[str] = Query(None), limit: int = Query(25, le=100), fmt: str = Query("singles", alias="format")):
    fmt = "doubles" if fmt == "doubles" else "singles"
    ratings = await compute_ratings(fmt)
    if not ratings:
        return {"players": [], "format": fmt}
    if city:
        peers = await _get("sparring_profiles", {**city_params(city), "select": "id,name,photo_url,city,level,handle", "limit": "1000"})
        pool = {p["id"]: p for p in peers if p["id"] in ratings}
    else:
        top_ids = [k for k, _ in sorted(ratings.items(), key=lambda kv: -kv[1]["rating"])[:200]]
        pool = await _profiles(top_ids)
    ranked = sorted(pool.values(), key=lambda p: -ratings[p["id"]]["rating"])[:limit]
    return {"format": fmt, "players": [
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
    fmt = m.get("format") or "singles"
    profs = await _profiles(_all_ids(m))
    await compute_ratings(fmt)
    at_match = _rating_cache[fmt if fmt == "doubles" else "singles"].get("after", {}).get(match_id, {})   # rating right after THIS match

    def dress(people):
        return [{**p, "rating": at_match.get(p["id"]) if p.get("id") else None} for p in people]

    team1, team2 = dress(_people(m, profs, "p1")), dress(_people(m, profs, "p2"))
    ws = _winner_side(m)
    return {
        "id": m["id"], "score": m.get("score"), "sets": parse_score(m.get("score") or "") or [],
        "surface": m.get("surface"), "played_at": m.get("played_at"), "format": fmt,
        "team1": team1, "team2": team2,
        "player1": team1[0] if team1 else {}, "player2": team2[0] if team2 else {},
        "winner": ws,
    }


@router.get("/h2h")
async def get_h2h(player1: str = Query(...), player2: str = Query(...)):
    rows = await _get("match_history", {
        "or": f"(and(player1_profile_id.eq.{player1},player2_profile_id.eq.{player2}),and(player1_profile_id.eq.{player2},player2_profile_id.eq.{player1}))",
        "status": "eq.confirmed", "select": "*", "order": "played_at.desc", "limit": "50",
    })
    rows = [r for r in rows if (r.get("format") or "singles") != "doubles"]
    p1_wins = p2_wins = draws = 0
    for r in rows:
        res = _result_for(r, player1)
        if res == "draw": draws += 1
        elif res == "win": p1_wins += 1
        else: p2_wins += 1
        r.pop("claim_token", None)
    return {"total": len(rows), "player1_wins": p1_wins, "player2_wins": p2_wins, "draws": draws, "matches": rows}


# ── POST /match-history/rematch/{id} : one tap "play again" ──────────────────

@router.post("/rematch/{match_id}")
async def rematch(match_id: str, authorization: str = Header("")):
    """Ask the opponent of a confirmed singles match to play again.
    If you two already have an open chat the ask goes there; otherwise it is a normal invite."""
    me_email = await caller_email(authorization)
    rows = await _get("match_history", {"id": f"eq.{match_id}", "status": "eq.confirmed", "select": "*", "limit": "1"})
    if not rows:
        raise HTTPException(404, "Match not found")
    m = rows[0]
    if (m.get("format") or "singles") != "singles":
        raise HTTPException(422, "Rematch is for singles matches")
    p1, p2 = m.get("player1_profile_id"), m.get("player2_profile_id")
    if not p1 or not p2:
        raise HTTPException(422, "Your opponent isn't on TennisAce yet, share the match card instead")
    people = {p["id"]: p for p in await _get("sparring_profiles", {"id": f"in.({p1},{p2})", "select": "id,name,city,email"})}
    mine = next((p for p in people.values() if (p.get("email") or "").lower() == me_email), None)
    if not mine or len(people) != 2:
        raise HTTPException(403, "Only the two players can ask for a rematch")
    other = people[p2 if mine["id"] == p1 else p1]
    me_id, other_id = mine["id"], other["id"]

    if await _get("blocks", {"or": f"(and(blocker_id.eq.{me_id},blocked_id.eq.{other_id}),and(blocker_id.eq.{other_id},blocked_id.eq.{me_id}))", "select": "blocker_id", "limit": "1"}):
        raise HTTPException(403, "You can't send this person a rematch")

    pair = f"(and(from_profile_id.eq.{me_id},to_profile_id.eq.{other_id}),and(from_profile_id.eq.{other_id},to_profile_id.eq.{me_id}))"
    open_chat = await _get("sparring_requests", {"or": pair, "status": "eq.accepted", "select": "id", "order": "created_at.desc", "limit": "1"})
    first = (mine.get("name") or "Someone").split(" ")[0]

    if open_chat:
        rid = open_chat[0]["id"]
        day_ago = (datetime.now(timezone.utc) - timedelta(days=1)).strftime("%Y-%m-%dT%H:%M:%SZ")
        recent = await _get("messages", {"request_id": f"eq.{rid}", "sender_email": f"eq.{me_email}", "body": "like.*Rematch?*",
                                         "created_at": f"gt.{day_ago}", "select": "id", "limit": "1"})
        if recent:
            raise HTTPException(409, "You already asked today")
        await _post("messages", {"request_id": rid, "sender_profile_id": me_id, "sender_email": me_email,
                                 "body": f"🎾 Rematch? {m.get('score') or ''} was a good one, same again?".replace("  ", " ")})
        asyncio.create_task(notify_email((other.get("email") or "").lower(), f"{first} wants a rematch 🎾", "Open the chat to pick a time", f"/sparring/chat/{rid}", f"rematch-{rid}"))
        return {"mode": "chat", "request_id": rid}

    waiting = await _get("sparring_requests", {"from_profile_id": f"eq.{me_id}", "to_profile_id": f"eq.{other_id}", "status": "eq.pending", "select": "id", "limit": "1"})
    if waiting:
        raise HTTPException(409, "Your invite is already waiting for a reply")
    req = await _post("sparring_requests", {"to_profile_id": other_id, "from_profile_id": me_id,
                                            "requester_name": mine.get("name") or "A player",
                                            "requester_city": mine.get("city") or "", "from_email": me_email})
    asyncio.create_task(notify_profile(other_id, f"{first} wants a rematch 🎾", f"Accept to open the chat ({m.get('score') or 'last match'})", "/sparring/my-requests", "rematch"))
    return {"mode": "invite", "request_id": req.get("id")}


# ── Badges & streaks (derived on the fly from confirmed matches, nothing stored) ──

async def _badge_events(profile_id: str) -> list:
    """This player's confirmed decisive matches, oldest first, as badge events."""
    rows = await _get("match_history", {
        "or": _involved(profile_id), "status": "eq.confirmed", "select": "*",
        "order": "played_at.asc,created_at.asc", "limit": "2000"})
    await compute_ratings("singles")
    await compute_ratings("doubles")
    events = []
    for r in rows:
        side, t1, t2 = _winner_side(r), _team(r, "p1"), _team(r, "p2")
        mine = _my_side(r, profile_id)
        if not side or not mine or not t1 or not t2:
            continue
        fmt = "doubles" if r.get("format") == "doubles" else "singles"
        cache = _rating_cache[fmt]
        before = cache.get("before", {}).get(r["id"], {})
        own, opp = (t1, t2) if mine == "p1" else (t2, t1)
        won = mine == side
        avg = lambda team: sum(before.get(x, START_RATING) for x in team) / len(team)
        events.append({"id": r["id"], "fmt": fmt, "won": won, "surface": r.get("surface"),
                       "competition": bool(r.get("competition_id")),
                       "upset": won and (avg(opp) - avg(own)) >= badge_rules.UPSET_GAP,
                       "rating_after": cache.get("after", {}).get(r["id"], {}).get(profile_id)})
    return events


async def _titles(profile_id: str) -> int:
    return len(await _get("competitions", {"winner_id": f"eq.{profile_id}", "status": "eq.completed", "select": "id", "limit": "100"}))


@router.get("/badges")
async def badges(profile_id: str = Query(...)):
    return badge_rules.compute(await _badge_events(profile_id), await _titles(profile_id))


async def _announce_badges(match: dict) -> None:
    """After a match is confirmed, tell each registered player about any badge it just earned."""
    try:
        for pid in {x for x in (match.get("player1_profile_id"), match.get("player1b_profile_id"),
                                match.get("player2_profile_id"), match.get("player2b_profile_id")) if x}:
            events = await _badge_events(pid)
            new = badge_rules.newly_earned(
                badge_rules.compute([e for e in events if e["id"] != match["id"]]), badge_rules.compute(events))
            if new:
                first = new[-1]      # the catalog runs roughly easy -> rare, so lead with the most impressive
                extra = f" (+{len(new) - 1} more)" if len(new) > 1 else ""
                await notify_profile(pid, f"New badge {first['emoji']} {first['name']}{extra}", first["desc"],
                                     f"/sparring/{pid}?tab=history", "badge")
    except Exception:
        pass
