"""In-app chat between two people once an invite has been ACCEPTED, plus the city waitlist."""
import asyncio
import httpx
from fastapi import APIRouter, Header, HTTPException, Query
from app.services.auth import caller_email
from app.routers.push import notify_profile, notify_email
from app.services.db import _headers, _ready, SUPABASE_URL

router = APIRouter()
BASE = f"{SUPABASE_URL}/rest/v1" if SUPABASE_URL else ""


async def _rows(c: httpx.AsyncClient, table: str, params: dict) -> list:
    r = await c.get(f"{BASE}/{table}", headers=_headers(), params=params, timeout=10)
    d = r.json() if r.status_code == 200 else []
    return d if isinstance(d, list) else []


async def _participant(c: httpx.AsyncClient, request_id: str, email: str) -> dict:
    """Return {request, me, other} if `email` is one of the two people on an ACCEPTED request, else 403/404."""
    reqs = await _rows(c, "sparring_requests", {"id": f"eq.{request_id}", "select": "*", "limit": 1})
    if not reqs:
        raise HTTPException(404, "Conversation not found")
    req = reqs[0]
    if req.get("status") != "accepted":
        raise HTTPException(403, "Chat opens once the invite is accepted")
    owner = (await _rows(c, "sparring_profiles", {"id": f"eq.{req['to_profile_id']}", "select": "id,name,photo_url,email", "limit": 1}) or [{}])[0]
    sender = None
    if req.get("from_profile_id"):
        sender = (await _rows(c, "sparring_profiles", {"id": f"eq.{req['from_profile_id']}", "select": "id,name,photo_url,email", "limit": 1}) or [None])[0]
    if not sender:
        sender = {"id": None, "name": req.get("requester_name"), "photo_url": None, "email": req.get("from_email")}
    people = {(owner.get("email") or "").lower(): owner, (sender.get("email") or "").lower(): sender}
    if email not in people or email == "":
        raise HTTPException(403, "Not your conversation")
    me = people[email]
    other = owner if me is sender else sender
    return {"request": req, "me": me, "other": other}


@router.get("/threads")
async def threads(authorization: str = Header(default="")):
    email = await caller_email(authorization)
    if not _ready():
        return {"threads": []}
    async with httpx.AsyncClient() as c:
        mine = await _rows(c, "sparring_profiles", {"email": f"eq.{email}", "select": "id"})
        ids = ",".join(p["id"] for p in mine)
        clauses = [f"from_email.eq.{email}"] + ([f"to_profile_id.in.({ids})"] if ids else [])
        reqs = await _rows(c, "sparring_requests", {"or": f"({','.join(clauses)})", "status": "eq.accepted", "select": "id", "order": "created_at.desc", "limit": 50})
        out = []
        for r in reqs:
            try:
                p = await _participant(c, r["id"], email)
            except HTTPException:
                continue
            last = await _rows(c, "messages", {"request_id": f"eq.{r['id']}", "select": "body,created_at,sender_email", "order": "created_at.desc", "limit": 1})
            out.append({"request_id": r["id"], "other": {"id": p["other"].get("id"), "name": p["other"].get("name"), "photo_url": p["other"].get("photo_url")},
                        "last": last[0] if last else None})
    out.sort(key=lambda t: (t["last"] or {}).get("created_at") or "", reverse=True)
    return {"threads": out}


@router.get("/{request_id}")
async def get_messages(request_id: str, after: str = Query(default=""), authorization: str = Header(default="")):
    email = await caller_email(authorization)
    async with httpx.AsyncClient() as c:
        p = await _participant(c, request_id, email)
        params = {"request_id": f"eq.{request_id}", "select": "id,body,created_at,sender_email", "order": "created_at.asc", "limit": 200}
        if after:
            params["created_at"] = f"gt.{after}"
        msgs = await _rows(c, "messages", params)
    return {
        "other": {"id": p["other"].get("id"), "name": p["other"].get("name"), "photo_url": p["other"].get("photo_url")},
        "messages": [{"id": m["id"], "body": m["body"], "created_at": m["created_at"], "mine": (m["sender_email"] or "").lower() == email} for m in msgs],
    }


@router.post("/{request_id}", status_code=201)
async def send_message(request_id: str, body: dict, authorization: str = Header(default="")):
    email = await caller_email(authorization)
    text = (body.get("body") or "").strip()
    if not text or len(text) > 1000:
        raise HTTPException(422, "Message must be 1–1000 characters")
    async with httpx.AsyncClient() as c:
        p = await _participant(c, request_id, email)
        # refuse if either side has blocked the other
        a, b = p["me"].get("id"), p["other"].get("id")
        if a and b:
            hit = await _rows(c, "blocks", {"or": f"(and(blocker_id.eq.{a},blocked_id.eq.{b}),and(blocker_id.eq.{b},blocked_id.eq.{a}))", "select": "blocker_id", "limit": 1})
            if hit:
                raise HTTPException(403, "You can't message this person")
        r = await c.post(f"{BASE}/messages", headers={**_headers(), "Prefer": "return=representation"},
                         json={"request_id": request_id, "sender_profile_id": a, "sender_email": email, "body": text}, timeout=10)
    if r.status_code not in (200, 201):
        raise HTTPException(500, "Could not send")
    m = r.json()[0]
    snippet = text if len(text) <= 80 else text[:77] + "…"
    title = f"{p['me'].get('name') or 'New message'}"
    other_email = (p["other"].get("email") or "").lower()
    asyncio.create_task(notify_email(other_email, title, snippet, f"/sparring/chat/{request_id}", f"chat-{request_id}"))
    return {"id": m["id"], "body": m["body"], "created_at": m["created_at"], "mine": True}


# ── Waitlist ─────────────────────────────────────────────────────────────────

@router.post("/waitlist/join", status_code=201)
async def join_waitlist(body: dict):
    email = (body.get("email") or "").strip().lower()
    city = (body.get("city") or "").strip()[:80]
    if "@" not in email or "." not in email or not city or len(email) > 200:
        raise HTTPException(422, "A valid email and city are required")
    if not _ready():
        raise HTTPException(503, "Database unavailable")
    async with httpx.AsyncClient() as c:
        await c.post(f"{BASE}/waitlist", headers={**_headers(), "Prefer": "resolution=ignore-duplicates,return=minimal"},
                     json={"email": email, "city": city, "country": (body.get("country") or "")[:80] or None}, timeout=10)
    return {"ok": True}
