"""Safety: report, block, and verified account deletion (Google Play UGC policy)."""
import httpx
from fastapi import APIRouter, Header, HTTPException, Query
from app.services.auth import require_owner
from app.services.db import _headers, _ready, SUPABASE_URL

router = APIRouter()
BASE = f"{SUPABASE_URL}/rest/v1" if SUPABASE_URL else ""
REASONS = {"spam", "harassment", "inappropriate", "fake", "underage", "other"}
BUCKET = "sparring-photos"


def _need_db():
    if not _ready():
        raise HTTPException(503, "Database unavailable")


async def _get(c: httpx.AsyncClient, table: str, params: dict) -> list:
    r = await c.get(f"{BASE}/{table}", headers=_headers(), params=params, timeout=10)
    data = r.json() if r.status_code == 200 else []
    return data if isinstance(data, list) else []


# ── Report ───────────────────────────────────────────────────────────────────

@router.post("/report", status_code=201)
async def report(body: dict):
    _need_db()
    target = body.get("target_profile_id")
    reason = body.get("reason")
    if not target or reason not in REASONS:
        raise HTTPException(422, "target_profile_id and a valid reason are required")
    row = {
        "reporter_id": body.get("reporter_id") or None,
        "target_profile_id": target,
        "target_media_id": body.get("target_media_id") or None,
        "reason": reason,
        "details": (body.get("details") or "")[:1000] or None,
    }
    async with httpx.AsyncClient() as c:
        r = await c.post(f"{BASE}/reports", headers={**_headers(), "Prefer": "return=minimal"}, json=row, timeout=10)
        if r.status_code not in (200, 201, 204):
            raise HTTPException(500, "Could not save report")
    return {"ok": True}


# ── Block / unblock ──────────────────────────────────────────────────────────

@router.post("/block", status_code=201)
async def block(body: dict, authorization: str = Header(default="")):
    _need_db()
    blocker, blocked = body.get("blocker_id"), body.get("blocked_id")
    if not blocker or not blocked or blocker == blocked:
        raise HTTPException(422, "blocker_id and a different blocked_id are required")
    await require_owner(blocker, authorization)
    async with httpx.AsyncClient() as c:
        r = await c.post(
            f"{BASE}/blocks",
            headers={**_headers(), "Prefer": "resolution=merge-duplicates,return=minimal"},
            json={"blocker_id": blocker, "blocked_id": blocked}, timeout=10,
        )
        if r.status_code not in (200, 201, 204):
            raise HTTPException(500, "Could not block")
        # blocking also removes any follow relationship, both directions
        for a, b in ((blocker, blocked), (blocked, blocker)):
            await c.delete(f"{BASE}/follows", headers=_headers(),
                           params={"follower_id": f"eq.{a}", "following_id": f"eq.{b}"}, timeout=10)
    return {"ok": True}


@router.post("/unblock")
async def unblock(body: dict, authorization: str = Header(default="")):
    _need_db()
    blocker, blocked = body.get("blocker_id"), body.get("blocked_id")
    if not blocker or not blocked:
        raise HTTPException(422, "blocker_id and blocked_id are required")
    await require_owner(blocker, authorization)
    async with httpx.AsyncClient() as c:
        await c.delete(f"{BASE}/blocks", headers=_headers(),
                       params={"blocker_id": f"eq.{blocker}", "blocked_id": f"eq.{blocked}"}, timeout=10)
    return {"ok": True}


@router.get("/blocked/{profile_id}")
async def blocked(profile_id: str):
    """Ids hidden from this viewer: people they blocked + people who blocked them."""
    if not _ready():
        return {"hidden": []}
    async with httpx.AsyncClient() as c:
        mine = await _get(c, "blocks", {"blocker_id": f"eq.{profile_id}", "select": "blocked_id"})
        theirs = await _get(c, "blocks", {"blocked_id": f"eq.{profile_id}", "select": "blocker_id"})
    hidden = {r["blocked_id"] for r in mine} | {r["blocker_id"] for r in theirs}
    return {"hidden": sorted(hidden), "blocked_by_me": sorted(r["blocked_id"] for r in mine)}


# ── Verified account deletion ────────────────────────────────────────────────

@router.delete("/account")
async def delete_account(authorization: str = Header(default="")):
    """Deletes the caller's profile + media + login. Identity comes from their Supabase
    access token (verified with Supabase), never from a client-supplied id."""
    _need_db()
    if not authorization.lower().startswith("bearer "):
        raise HTTPException(401, "Sign in to delete your account")
    token = authorization[7:]
    async with httpx.AsyncClient() as c:
        ur = await c.get(f"{SUPABASE_URL}/auth/v1/user",
                         headers={"apikey": _headers()["apikey"], "Authorization": f"Bearer {token}"}, timeout=10)
        if ur.status_code != 200:
            raise HTTPException(401, "Invalid or expired session")
        user = ur.json()
        uid, email = user.get("id"), (user.get("email") or "").lower()
        if not uid:
            raise HTTPException(401, "Invalid session")

        # storage files for this user's profile(s)
        profiles = await _get(c, "sparring_profiles", {"email": f"eq.{email}", "select": "id"}) if email else []
        paths = []
        for p in profiles:
            media = await _get(c, "profile_media", {"profile_id": f"eq.{p['id']}", "select": "path"})
            paths += [m["path"] for m in media]
        if paths:
            await c.request("DELETE", f"{SUPABASE_URL}/storage/v1/object/{BUCKET}",
                            headers=_headers(), json={"prefixes": paths}, timeout=20)

        # profile rows (cascades: media rows, follows, blocks, availability, requests…)
        if email:
            await c.delete(f"{BASE}/sparring_profiles", headers=_headers(), params={"email": f"eq.{email}"}, timeout=15)
        await c.delete(f"{BASE}/profiles", headers=_headers(), params={"id": f"eq.{uid}"}, timeout=10)

        # finally the login itself
        dr = await c.delete(f"{SUPABASE_URL}/auth/v1/admin/users/{uid}", headers=_headers(), timeout=10)
        if dr.status_code not in (200, 204):
            raise HTTPException(500, "Profile removed but login deletion failed; contact support")
    return {"ok": True}
