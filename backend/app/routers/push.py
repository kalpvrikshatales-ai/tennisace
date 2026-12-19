import asyncio
from fastapi import APIRouter, BackgroundTasks, Header, HTTPException
from pydantic import BaseModel
import httpx, os, json
from dotenv import load_dotenv
from app.services.db import _headers, _ready, SUPABASE_URL
from app.services.auth import caller_email

load_dotenv()

router = APIRouter()

VAPID_PUBLIC  = os.getenv("VAPID_PUBLIC_KEY", "")
VAPID_PRIVATE = os.getenv("VAPID_PRIVATE_KEY", "")
VAPID_EMAIL   = os.getenv("VAPID_EMAIL", "mailto:admin@tennisace.live")


class PushSubscription(BaseModel):
    endpoint: str
    keys: dict
    expirationTime: float = None


@router.post("/test")
async def test_push(authorization: str = Header(default="")):
    """Send a test notification to the CALLER's own devices only."""
    email = await caller_email(authorization)
    sent = await notify_email(email, "🎾 TennisAce", "Notifications are on. You'll hear about invites, accepts, follows and messages.", "/")
    return {"ok": True, "devices": sent}


@router.post("/register")
async def register(sub: PushSubscription, authorization: str = Header(default="")):
    """Store this device's push subscription against the signed-in user."""
    email = await caller_email(authorization)
    if not _ready():
        raise HTTPException(503, "Database unavailable")
    async with httpx.AsyncClient() as c:
        r = await c.post(
            f"{SUPABASE_URL}/rest/v1/push_subscriptions?on_conflict=endpoint",
            headers={**_headers(), "Prefer": "resolution=merge-duplicates,return=minimal"},
            json={"endpoint": sub.endpoint, "subscription": sub.dict(), "email": email},
            timeout=10,
        )
    if r.status_code not in (200, 201, 204):
        raise HTTPException(500, "Could not save subscription")
    return {"ok": True}


@router.post("/subscribe")
async def subscribe(sub: PushSubscription):
    if not _ready():
        return {"ok": False, "reason": "db not configured"}
    try:
        async with httpx.AsyncClient() as c:
            await c.post(
                f"{SUPABASE_URL}/rest/v1/push_subscriptions",
                headers={**_headers(), "Prefer": "resolution=merge-duplicates"},
                json={"endpoint": sub.endpoint, "subscription": sub.dict()},
                timeout=5,
            )
        return {"ok": True}
    except Exception as e:
        return {"ok": False, "reason": str(e)}


async def send_push(endpoint: str, sub_data: dict, title: str, body: str, url: str = "/"):
    """Send a single push notification using pywebpush."""
    try:
        from pywebpush import webpush, WebPushException
        webpush(
            subscription_info=sub_data,
            data=json.dumps({"title": title, "body": body, "url": url}),
            vapid_private_key=VAPID_PRIVATE,
            vapid_claims={"sub": VAPID_EMAIL},
        )
    except Exception:
        pass


async def broadcast_push(title: str, body: str, url: str = "/"):
    """Send a push to all stored subscriptions."""
    if not _ready() or not VAPID_PRIVATE:
        return
    try:
        async with httpx.AsyncClient() as c:
            r = await c.get(
                f"{SUPABASE_URL}/rest/v1/push_subscriptions",
                headers=_headers(),
                params={"select": "subscription"},
                timeout=5,
            )
            subs = r.json() if r.status_code == 200 else []
            for s in subs:
                await send_push(
                    s["subscription"]["endpoint"],
                    s["subscription"],
                    title, body, url
                )
    except Exception:
        pass


def _send_sync(sub_data: dict, payload: dict) -> int:
    """Blocking web-push send. Returns HTTP status (0 = failed before sending)."""
    try:
        from pywebpush import webpush, WebPushException
        try:
            webpush(subscription_info=sub_data, data=json.dumps(payload),
                    vapid_private_key=VAPID_PRIVATE, vapid_claims={"sub": VAPID_EMAIL})
            return 201
        except WebPushException as e:
            return getattr(e.response, "status_code", 0) or 0
    except Exception:
        return 0


async def notify_email(email: str, title: str, body: str, url: str = "/", tag: str = "tennisace") -> int:
    """Push to every device registered by this user. Never raises; dead devices are cleaned up."""
    if not email or not _ready() or not VAPID_PRIVATE:
        return 0
    delivered = 0
    try:
        async with httpx.AsyncClient() as c:
            r = await c.get(f"{SUPABASE_URL}/rest/v1/push_subscriptions", headers=_headers(),
                            params={"email": f"eq.{email.lower()}", "select": "endpoint,subscription"}, timeout=8)
            subs = r.json() if r.status_code == 200 else []
            for s in subs if isinstance(subs, list) else []:
                status = await asyncio.to_thread(_send_sync, s["subscription"],
                                                 {"title": title, "body": body, "url": url, "tag": tag})
                if status in (404, 410):      # subscription expired/unsubscribed
                    await c.delete(f"{SUPABASE_URL}/rest/v1/push_subscriptions", headers=_headers(),
                                   params={"endpoint": f"eq.{s['endpoint']}"}, timeout=8)
                elif status in (200, 201, 202):
                    delivered += 1
    except Exception:
        pass
    return delivered


async def notify_profile(profile_id: str, title: str, body: str, url: str = "/", tag: str = "tennisace") -> int:
    """Look up a profile's owner email, then push to their devices."""
    if not profile_id or not _ready():
        return 0
    try:
        async with httpx.AsyncClient() as c:
            r = await c.get(f"{SUPABASE_URL}/rest/v1/sparring_profiles", headers=_headers(),
                            params={"id": f"eq.{profile_id}", "select": "email", "limit": 1}, timeout=8)
            rows = r.json() if r.status_code == 200 else []
        email = rows[0].get("email") if rows else None
    except Exception:
        return 0
    return await notify_email(email or "", title, body, url, tag)
