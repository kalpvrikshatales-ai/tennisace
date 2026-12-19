"""Ladders, leagues and knockout tournaments.

An organizer creates a competition, players join, the organizer starts it. Results are ordinary
opponent-confirmed matches (see match_history) that carry a competition_id (and a fixture_id for leagues
and knockouts), so they also count toward ratings, stats and the leaderboard.

  ladder    open table: any two members can log a match against each other, any time while it is running
  league    round robin: every pair plays once; table by points, then set and game difference
  knockout  single elimination, seeded by rating, byes for the top seeds, winners advance automatically
"""
import asyncio
import math
import random
import uuid
from datetime import date, datetime, timezone
from typing import Optional

import httpx
from fastapi import APIRouter, Header, HTTPException, Query

from app.routers import match_history as mh
from app.routers.push import notify_profile
from app.services.auth import require_owner
from app.services.cities import city_params
from app.services.db import _headers, SUPABASE_URL

router = APIRouter()
BASE = f"{SUPABASE_URL}/rest/v1" if SUPABASE_URL else ""

FORMATS = {"ladder", "league", "knockout"}
MIN_TO_START = {"ladder": 2, "league": 3, "knockout": 2}
POINTS_PER_WIN = 3
MAX_ACTIVE_PER_ORGANIZER = 5


# ── small db helpers (mh already has _get/_post/_patch) ───────────────────────

async def _post_many(table: str, rows: list) -> None:
    if not rows:
        return
    async with httpx.AsyncClient() as c:
        r = await c.post(f"{BASE}/{table}", headers={**_headers(), "Prefer": "return=minimal"}, json=rows, timeout=20)
        if r.status_code not in (200, 201, 204):
            raise HTTPException(r.status_code, r.text)


async def _delete(table: str, params: dict) -> None:
    async with httpx.AsyncClient() as c:
        await c.delete(f"{BASE}/{table}", headers=_headers(), params=params, timeout=15)


async def _comp(cid: str) -> dict:
    rows = await mh._get("competitions", {"id": f"eq.{cid}", "select": "*", "limit": "1"})
    if not rows:
        raise HTTPException(404, "Competition not found")
    return rows[0]


async def _members(cid: str) -> list:
    """Joined player profile ids, in the order they joined."""
    rows = await mh._get("competition_players", {
        "competition_id": f"eq.{cid}", "status": "eq.joined", "select": "profile_id,seed,joined_at",
        "order": "joined_at.asc", "limit": "200"})
    return rows


def _clean(v, n: int) -> Optional[str]:
    v = (v or "").strip()
    return v[:n] if v else None


# ── pure logic: brackets, round robin, standings (unit-tested) ────────────────

def bracket_order(size: int) -> list:
    """Standard seeding order for a bracket of `size` (a power of two): [1,8,4,5,2,7,3,6] for 8.
    Adjacent entries meet in round 1, and seeds 1 and 2 can only meet in the final."""
    order = [1]
    while len(order) < size:
        n = len(order) * 2
        order = [x for s in order for x in (s, n + 1 - s)]
    return order


def round_name(rounds_left: int) -> str:
    """rounds_left = how many rounds remain including this one (1 = the final)."""
    return {1: "Final", 2: "Semi-final", 3: "Quarter-final"}.get(rounds_left, f"Round of {2 ** rounds_left}")


def build_knockout(seeded_ids: list) -> list:
    """seeded_ids: player ids, best seed first. Returns fixture dicts (with ids and links), byes pre-resolved."""
    n = len(seeded_ids)
    size = 1
    while size < n:
        size *= 2
    total_rounds = int(math.log2(size))
    order = bracket_order(size)

    # create every fixture up front so the next_fixture links can point forward
    rounds: list = []
    for r in range(1, total_rounds + 1):
        count = size // (2 ** r)
        rounds.append([{"id": str(uuid.uuid4()), "round": r, "round_name": round_name(total_rounds - r + 1),
                        "slot": i, "player1_id": None, "player2_id": None, "winner_id": None, "match_id": None,
                        "status": "scheduled", "next_fixture_id": None, "next_slot": None} for i in range(count)])
    for r in range(total_rounds - 1):
        for i, fx in enumerate(rounds[r]):
            nxt = rounds[r + 1][i // 2]
            fx["next_fixture_id"], fx["next_slot"] = nxt["id"], ("p1" if i % 2 == 0 else "p2")

    def player_for(seed: int):
        return seeded_ids[seed - 1] if seed <= n else None

    for i, fx in enumerate(rounds[0]):
        a, b = player_for(order[2 * i]), player_for(order[2 * i + 1])
        fx["player1_id"], fx["player2_id"] = a, b
        if a and not b or b and not a:           # a bye: the lone player advances straight away
            winner = a or b
            fx["status"], fx["winner_id"] = "bye", winner
            nxt = next(f for f in rounds[1] if f["id"] == fx["next_fixture_id"]) if total_rounds > 1 else None
            if nxt:
                nxt["player1_id" if fx["next_slot"] == "p1" else "player2_id"] = winner
    return [fx for rnd in rounds for fx in rnd]


def build_round_robin(ids: list) -> list:
    """Circle method. Every pair plays exactly once; returns fixture dicts."""
    players = list(ids)
    if len(players) % 2:
        players.append(None)
    n = len(players)
    fixtures, slot = [], 0
    for r in range(n - 1):
        for i in range(n // 2):
            a, b = players[i], players[n - 1 - i]
            if a and b:
                fixtures.append({"id": str(uuid.uuid4()), "round": r + 1, "round_name": f"Round {r + 1}", "slot": slot,
                                 "player1_id": a, "player2_id": b, "winner_id": None, "match_id": None,
                                 "status": "scheduled", "next_fixture_id": None, "next_slot": None})
                slot += 1
        players = [players[0]] + [players[-1]] + players[1:-1]
    return fixtures


def build_standings(player_ids: list, matches: list) -> list:
    """Table from confirmed competition matches. Points: 3 per win. Ties: set difference, game difference."""
    t = {pid: {"profile_id": pid, "played": 0, "wins": 0, "losses": 0, "points": 0,
               "sets_for": 0, "sets_against": 0, "games_for": 0, "games_against": 0} for pid in player_ids}
    for m in matches:
        p1, p2 = m.get("player1_profile_id"), m.get("player2_profile_id")
        side = mh._winner_side(m)
        if not side or p1 not in t or p2 not in t:
            continue
        sets = mh.parse_score(m.get("score") or "") or []
        for pid, mine, theirs in ((p1, 0, 1), (p2, 1, 0)):
            row = t[pid]
            row["played"] += 1
            won = (side == "p1") == (pid == p1)
            row["wins" if won else "losses"] += 1
            if won:
                row["points"] += POINTS_PER_WIN
            for s in sets:
                row["games_for"] += s[mine]
                row["games_against"] += s[theirs]
                if s[mine] > s[theirs]:
                    row["sets_for"] += 1
                elif s[theirs] > s[mine]:
                    row["sets_against"] += 1
    return sorted(t.values(), key=lambda r: (-r["points"], -(r["sets_for"] - r["sets_against"]),
                                             -(r["games_for"] - r["games_against"]), -r["wins"]))


# ── create / list / read ──────────────────────────────────────────────────────

@router.post("", status_code=201)
async def create_competition(body: dict, authorization: str = Header("")):
    org = body.get("organizer_id")
    if not org:
        raise HTTPException(422, "organizer_id is required")
    await require_owner(org, authorization)

    name = _clean(body.get("name"), 80)
    if not name or len(name) < 3:
        raise HTTPException(422, "Give your competition a name (at least 3 characters)")
    fmt = body.get("format")
    if fmt not in FORMATS:
        raise HTTPException(422, "format must be ladder, league or knockout")
    surface = (body.get("surface") or "").lower() or None
    if surface and surface not in mh.SURFACES:
        raise HTTPException(422, "Unknown surface")
    try:
        max_players = int(body.get("max_players") or (64 if fmt == "ladder" else 16))
    except (TypeError, ValueError):
        raise HTTPException(422, "max_players must be a number")
    if not 2 <= max_players <= 64:
        raise HTTPException(422, "Players must be between 2 and 64")
    starts_on = _clean(body.get("starts_on"), 10)
    if starts_on:
        try:
            date.fromisoformat(starts_on)
        except ValueError:
            raise HTTPException(422, "starts_on must be YYYY-MM-DD")

    mine = await mh._get("competitions", {"organizer_id": f"eq.{org}", "status": "in.(open,active)", "select": "id", "limit": str(MAX_ACTIVE_PER_ORGANIZER + 1)})
    if len(mine) >= MAX_ACTIVE_PER_ORGANIZER:
        raise HTTPException(429, f"You already have {MAX_ACTIVE_PER_ORGANIZER} running competitions. Finish or cancel one first.")

    me = (await mh._profiles([org])).get(org, {})
    saved = await mh._post("competitions", {
        "organizer_id": org, "name": name, "description": _clean(body.get("description"), 500),
        "format": fmt, "city": _clean(body.get("city"), 60) or me.get("city"), "country": _clean(body.get("country"), 60) or me.get("country"),
        "surface": surface, "max_players": max_players, "starts_on": starts_on, "status": "open"})
    if body.get("organizer_plays", True):
        await mh._post("competition_players", {"competition_id": saved["id"], "profile_id": org})
    return saved


@router.get("")
async def list_competitions(city: Optional[str] = Query(None), fmt: Optional[str] = Query(None, alias="format"),
                            status: Optional[str] = Query(None), limit: int = Query(30, le=100)):
    params = {"select": "*", "order": "created_at.desc", "limit": str(limit),
              "status": f"eq.{status}" if status in ("open", "active", "completed") else "in.(open,active,completed)"}
    if city:
        params.update(city_params(city))
    if fmt in FORMATS:
        params["format"] = f"eq.{fmt}"
    rows = await mh._get("competitions", params)
    if not rows:
        return {"competitions": []}
    ids = [r["id"] for r in rows]
    members = await mh._get("competition_players", {"competition_id": f"in.({','.join(ids)})", "status": "eq.joined", "select": "competition_id", "limit": "5000"})
    count: dict = {}
    for m in members:
        count[m["competition_id"]] = count.get(m["competition_id"], 0) + 1
    orgs = await mh._profiles([r.get("organizer_id") for r in rows])
    for r in rows:
        r["player_count"] = count.get(r["id"], 0)
        r["organizer"] = orgs.get(r.get("organizer_id"))
    return {"competitions": rows}


@router.get("/mine")
async def my_competitions(profile_id: str = Query(...), authorization: str = Header("")):
    """Competitions I'm in or run, plus the fixtures I still have to play."""
    await require_owner(profile_id, authorization)
    joined = await mh._get("competition_players", {"profile_id": f"eq.{profile_id}", "status": "eq.joined", "select": "competition_id", "limit": "100"})
    organized = await mh._get("competitions", {"organizer_id": f"eq.{profile_id}", "select": "id", "limit": "100"})
    ids = list({r["competition_id"] for r in joined} | {r["id"] for r in organized})
    if not ids:
        return {"competitions": [], "todo": []}
    rows = await mh._get("competitions", {"id": f"in.({','.join(ids)})", "status": "neq.cancelled", "select": "*", "order": "created_at.desc", "limit": "100"})
    for r in rows:
        r["role"] = "organizer" if r.get("organizer_id") == profile_id else "player"
    todo = await mh._get("competition_fixtures", {
        "competition_id": f"in.({','.join(ids)})", "status": "eq.scheduled",
        "or": f"(player1_id.eq.{profile_id},player2_id.eq.{profile_id})", "select": "*", "order": "round.asc", "limit": "50"})
    todo = [f for f in todo if f.get("player1_id") and f.get("player2_id")]
    names = {r["id"]: r["name"] for r in rows}
    profs = await mh._profiles([i for f in todo for i in (f["player1_id"], f["player2_id"])])
    for f in todo:
        f["competition_name"] = names.get(f["competition_id"])
        f["player1"], f["player2"] = profs.get(f["player1_id"]), profs.get(f["player2_id"])
    return {"competitions": rows, "todo": todo}


@router.get("/{cid}")
async def competition_detail(cid: str):
    comp = await _comp(cid)
    members = await _members(cid)
    ids = [m["profile_id"] for m in members]
    fixtures = await mh._get("competition_fixtures", {"competition_id": f"eq.{cid}", "select": "*", "order": "round.asc,slot.asc", "limit": "400"})
    matches = await mh._get("match_history", {"competition_id": f"eq.{cid}", "status": "eq.confirmed",
                                              "select": "id,player1_profile_id,player2_profile_id,winner_profile_id,winner_side,score,played_at", "order": "played_at.desc", "limit": "2000"})
    pending = await mh._get("match_history", {"competition_id": f"eq.{cid}", "status": "eq.pending", "select": "fixture_id", "limit": "500"})
    profs = await mh._profiles(ids + [comp.get("organizer_id"), comp.get("winner_id")] + [i for f in fixtures for i in (f.get("player1_id"), f.get("player2_id"), f.get("winner_id"))])
    standings = build_standings(ids, matches)
    for row in standings:
        row["profile"] = profs.get(row["profile_id"], {"id": row["profile_id"], "name": "Player"})
    pending_fx = {p["fixture_id"] for p in pending if p.get("fixture_id")}
    for f in fixtures:
        f["player1"], f["player2"], f["winner"] = profs.get(f.get("player1_id")), profs.get(f.get("player2_id")), profs.get(f.get("winner_id"))
        f["awaiting_confirmation"] = f["id"] in pending_fx
    score_by_match = {m["id"]: m for m in matches}
    for f in fixtures:
        m = score_by_match.get(f.get("match_id"))
        f["score"] = m.get("score") if m else None
    comp["organizer"] = profs.get(comp.get("organizer_id"))
    comp["winner"] = profs.get(comp.get("winner_id"))
    comp["player_count"] = len(ids)
    return {"competition": comp, "players": [profs.get(i, {"id": i}) for i in ids], "standings": standings,
            "fixtures": fixtures, "recent": [{"id": m["id"], "score": m["score"], "played_at": m["played_at"],
                                              "player1": profs.get(m["player1_profile_id"]), "player2": profs.get(m["player2_profile_id"]),
                                              "winner_side": mh._winner_side(m)} for m in matches[:15]]}


# ── membership ────────────────────────────────────────────────────────────────

@router.post("/{cid}/join")
async def join(cid: str, body: dict, authorization: str = Header("")):
    pid = body.get("profile_id")
    if not pid:
        raise HTTPException(422, "profile_id is required")
    await require_owner(pid, authorization)
    comp = await _comp(cid)
    joinable = comp["status"] == "open" or (comp["format"] == "ladder" and comp["status"] == "active")
    if not joinable:
        raise HTTPException(409, "This competition is no longer taking players")
    members = await _members(cid)
    if any(m["profile_id"] == pid for m in members):
        raise HTTPException(409, "You've already joined")
    if len(members) >= comp["max_players"]:
        raise HTTPException(409, "This competition is full")
    existing = await mh._get("competition_players", {"competition_id": f"eq.{cid}", "profile_id": f"eq.{pid}", "select": "profile_id", "limit": "1"})
    if existing:
        await mh._patch("competition_players", {"competition_id": f"eq.{cid}", "profile_id": f"eq.{pid}"}, {"status": "joined"})
    else:
        await mh._post("competition_players", {"competition_id": cid, "profile_id": pid})
    me = (await mh._profiles([pid])).get(pid, {})
    if comp.get("organizer_id") and comp["organizer_id"] != pid:
        asyncio.create_task(notify_profile(comp["organizer_id"], "New player joined 🎾",
                                           f"{me.get('name', 'Someone')} joined {comp['name']} ({len(members) + 1}/{comp['max_players']}).",
                                           f"/competitions/{cid}", "competition"))
    return {"joined": True, "player_count": len(members) + 1}


@router.post("/{cid}/leave")
async def leave(cid: str, body: dict, authorization: str = Header("")):
    pid = body.get("profile_id")
    if not pid:
        raise HTTPException(422, "profile_id is required")
    await require_owner(pid, authorization)
    comp = await _comp(cid)
    if comp["status"] == "open":
        await _delete("competition_players", {"competition_id": f"eq.{cid}", "profile_id": f"eq.{pid}"})
    elif comp["status"] == "active" and comp["format"] == "ladder":
        await mh._patch("competition_players", {"competition_id": f"eq.{cid}", "profile_id": f"eq.{pid}"}, {"status": "withdrawn"})
    else:
        raise HTTPException(409, "This competition has started. Ask the organizer if you need to drop out.")
    return {"left": True}


# ── organizer actions ─────────────────────────────────────────────────────────

@router.post("/{cid}/start")
async def start(cid: str, authorization: str = Header("")):
    comp = await _comp(cid)
    if not comp.get("organizer_id"):
        raise HTTPException(409, "This competition has no organizer")
    await require_owner(comp["organizer_id"], authorization)
    if comp["status"] != "open":
        raise HTTPException(409, f"This competition is already {comp['status']}")
    members = await _members(cid)
    need = MIN_TO_START[comp["format"]]
    if len(members) < need:
        raise HTTPException(409, f"You need at least {need} players to start (you have {len(members)})")

    ids = [m["profile_id"] for m in members]
    fixtures: list = []
    if comp["format"] == "knockout":
        ratings = await mh.compute_ratings("singles")
        shuffled = ids[:]
        random.shuffle(shuffled)                                     # fair order among equal ratings
        seeded = sorted(shuffled, key=lambda p: -ratings.get(p, {}).get("rating", mh.START_RATING))
        for i, pid in enumerate(seeded):
            await mh._patch("competition_players", {"competition_id": f"eq.{cid}", "profile_id": f"eq.{pid}"}, {"seed": i + 1})
        fixtures = build_knockout(seeded)
    elif comp["format"] == "league":
        fixtures = build_round_robin(ids)
    for f in fixtures:
        f["competition_id"] = cid
    await _post_many("competition_fixtures", fixtures)
    await mh._patch("competitions", {"id": f"eq.{cid}"}, {"status": "active", "started_at": datetime.now(timezone.utc).isoformat()})

    kind = {"ladder": "ladder is live", "league": "league has started", "knockout": "draw is out"}[comp["format"]]
    for pid in ids:
        asyncio.create_task(notify_profile(pid, f"{comp['name']} 🏆", f"The {kind}. Tap to see your matches.", f"/competitions/{cid}", "competition"))
    return {"status": "active", "fixtures": len(fixtures)}


@router.post("/{cid}/cancel")
async def cancel(cid: str, authorization: str = Header("")):
    comp = await _comp(cid)
    if not comp.get("organizer_id"):
        raise HTTPException(409, "This competition has no organizer")
    await require_owner(comp["organizer_id"], authorization)
    if comp["status"] in ("completed", "cancelled"):
        raise HTTPException(409, f"This competition is already {comp['status']}")
    await mh._patch("competitions", {"id": f"eq.{cid}"}, {"status": "cancelled"})
    for m in await _members(cid):
        if m["profile_id"] != comp["organizer_id"]:
            asyncio.create_task(notify_profile(m["profile_id"], "Competition cancelled", f"{comp['name']} was cancelled by the organizer.", f"/competitions/{cid}", "competition"))
    return {"status": "cancelled"}


@router.post("/{cid}/finish")
async def finish_ladder(cid: str, authorization: str = Header("")):
    """Ladders have no natural end. The organizer closes them and the table leader wins."""
    comp = await _comp(cid)
    if comp["format"] != "ladder":
        raise HTTPException(409, "Only ladders are closed by hand")
    await require_owner(comp["organizer_id"], authorization)
    if comp["status"] != "active":
        raise HTTPException(409, "This ladder isn't running")
    await _complete(comp)
    return {"status": "completed"}


# ── hooks called by match_history ─────────────────────────────────────────────

async def validate_for_match(comp_id: str, fixture_id: Optional[str], p1: str, p2: Optional[str]) -> None:
    comp = await _comp(comp_id)
    if comp["status"] != "active":
        raise HTTPException(409, "This competition isn't running")
    if not p2:
        raise HTTPException(422, "Competition matches need a registered opponent from the competition")
    member_ids = {m["profile_id"] for m in await _members(comp_id)}
    if p1 not in member_ids or p2 not in member_ids:
        raise HTTPException(422, "Both players must be in this competition")
    if comp["format"] == "ladder":
        if fixture_id:
            raise HTTPException(422, "Ladders don't have fixtures")
        return
    if not fixture_id:
        raise HTTPException(422, "Pick the fixture you're playing")
    rows = await mh._get("competition_fixtures", {"id": f"eq.{fixture_id}", "competition_id": f"eq.{comp_id}", "select": "*", "limit": "1"})
    if not rows:
        raise HTTPException(404, "Fixture not found")
    fx = rows[0]
    if fx["status"] != "scheduled":
        raise HTTPException(409, "This fixture already has a result")
    if {fx.get("player1_id"), fx.get("player2_id")} != {p1, p2}:
        raise HTTPException(422, "This fixture is between other players")
    waiting = await mh._get("match_history", {"fixture_id": f"eq.{fixture_id}", "status": "eq.pending", "select": "id", "limit": "1"})
    if waiting:
        raise HTTPException(409, "A result for this match is already waiting for confirmation")


async def ensure_fixture_open(fixture_id: str) -> None:
    rows = await mh._get("competition_fixtures", {"id": f"eq.{fixture_id}", "select": "status", "limit": "1"})
    if rows and rows[0]["status"] != "scheduled":
        raise HTTPException(409, "This fixture already has a confirmed result")


async def _complete(comp: dict, winner_id: Optional[str] = None) -> None:
    cid = comp["id"]
    members = [m["profile_id"] for m in await _members(cid)]
    if winner_id is None:
        matches = await mh._get("match_history", {"competition_id": f"eq.{cid}", "status": "eq.confirmed",
                                                  "select": "player1_profile_id,player2_profile_id,winner_profile_id,winner_side,score", "limit": "2000"})
        table = build_standings(members, matches)
        winner_id = table[0]["profile_id"] if table and table[0]["played"] else None
    await mh._patch("competitions", {"id": f"eq.{cid}"}, {"status": "completed", "winner_id": winner_id,
                                                           "completed_at": datetime.now(timezone.utc).isoformat()})
    winner = (await mh._profiles([winner_id])).get(winner_id, {}) if winner_id else {}
    for pid in members:
        title = "You won! 🏆" if pid == winner_id else f"{comp['name']} is over"
        body = f"You are the champion of {comp['name']}." if pid == winner_id else (
            f"{winner.get('name', 'The winner')} won {comp['name']}." if winner_id else f"{comp['name']} has finished.")
        asyncio.create_task(notify_profile(pid, title, body, f"/competitions/{cid}", "competition"))


async def on_match_confirmed(match: dict) -> None:
    """A confirmed match belonging to a fixture: record the result, advance the bracket, finish the competition."""
    fixture_id = match.get("fixture_id")
    if not fixture_id:
        return
    side = match.get("winner_side")
    winner = match.get("player1_profile_id") if side == "p1" else match.get("player2_profile_id")
    rows = await mh._get("competition_fixtures", {"id": f"eq.{fixture_id}", "select": "*", "limit": "1"})
    if not rows or not winner:
        return
    fx = rows[0]
    await mh._patch("competition_fixtures", {"id": f"eq.{fixture_id}"}, {"winner_id": winner, "match_id": match.get("id"), "status": "completed"})
    comp = await _comp(fx["competition_id"])

    if comp["format"] == "knockout":
        if fx.get("next_fixture_id"):
            col = "player1_id" if fx["next_slot"] == "p1" else "player2_id"
            await mh._patch("competition_fixtures", {"id": f"eq.{fx['next_fixture_id']}"}, {col: winner})
            nxt = (await mh._get("competition_fixtures", {"id": f"eq.{fx['next_fixture_id']}", "select": "*", "limit": "1"}))[0]
            if nxt.get("player1_id") and nxt.get("player2_id"):
                names = await mh._profiles([nxt["player1_id"], nxt["player2_id"]])
                for me, other in ((nxt["player1_id"], nxt["player2_id"]), (nxt["player2_id"], nxt["player1_id"])):
                    asyncio.create_task(notify_profile(me, f"Your next match: {nxt.get('round_name', '')}",
                                                       f"You play {names.get(other, {}).get('name', 'your opponent')} in {comp['name']}.",
                                                       f"/competitions/{comp['id']}", "competition"))
        else:
            await _complete(comp, winner)
    elif comp["format"] == "league":
        left = await mh._get("competition_fixtures", {"competition_id": f"eq.{comp['id']}", "status": "eq.scheduled", "select": "id", "limit": "1"})
        if not left:
            await _complete(comp)
