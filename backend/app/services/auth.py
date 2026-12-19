"""Caller identity for profile-owned actions.

Two kinds of bearer token are accepted:
  1. Session token minted by the Next.js verify-otp route after an email code is verified
     ("ta1.<payload>.<hmac>"), signed with a key derived from SUPABASE_SERVICE_ROLE_KEY
     (already present on both Vercel and Render, so no new secret to manage).
  2. A Supabase Auth access token (Google login etc.), verified against Supabase itself.
"""
import base64, hashlib, hmac, json, time
from typing import Optional
import httpx
from fastapi import HTTPException
from app.services.db import _headers, SUPABASE_URL, SUPABASE_KEY

TOKEN_PREFIX = "ta1"


def _signing_key() -> bytes:
    return hashlib.sha256(("tennisace-session|" + SUPABASE_KEY).encode()).digest()


def _b64d(s: str) -> bytes:
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


def mint_token(email: str, days: int = 60) -> str:
    payload = base64.urlsafe_b64encode(
        json.dumps({"email": email.lower(), "exp": int(time.time()) + days * 86400}).encode()
    ).decode().rstrip("=")
    sig = hmac.new(_signing_key(), f"{TOKEN_PREFIX}.{payload}".encode(), hashlib.sha256).hexdigest()
    return f"{TOKEN_PREFIX}.{payload}.{sig}"


def _verify_session_token(token: str) -> Optional[str]:
    try:
        prefix, payload, sig = token.split(".")
        if prefix != TOKEN_PREFIX:
            return None
        good = hmac.new(_signing_key(), f"{prefix}.{payload}".encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, good):
            return None
        data = json.loads(_b64d(payload))
        if data.get("exp", 0) < time.time():
            return None
        return (data.get("email") or "").lower() or None
    except Exception:
        return None


async def caller_email(authorization: str) -> str:
    """Return the verified email of the caller or raise 401."""
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(401, "Sign in required")
    token = authorization[7:].strip()
    if token.startswith(TOKEN_PREFIX + "."):
        email = _verify_session_token(token)
        if email:
            return email
        raise HTTPException(401, "Session expired, please sign in again")
    # Supabase access token
    try:
        async with httpx.AsyncClient() as c:
            r = await c.get(f"{SUPABASE_URL}/auth/v1/user",
                            headers={"apikey": _headers()["apikey"], "Authorization": f"Bearer {token}"}, timeout=10)
        if r.status_code == 200:
            email = (r.json().get("email") or "").lower()
            if email:
                return email
    except Exception:
        pass
    raise HTTPException(401, "Session expired, please sign in again")


async def require_owner(profile_id: str, authorization: str) -> str:
    """401 if not signed in, 403 if the signed-in email doesn't own this profile. Returns the email."""
    email = await caller_email(authorization)
    async with httpx.AsyncClient() as c:
        r = await c.get(f"{SUPABASE_URL}/rest/v1/sparring_profiles", headers=_headers(),
                        params={"id": f"eq.{profile_id}", "select": "email", "limit": 1}, timeout=10)
    rows = r.json() if r.status_code == 200 else []
    if not rows:
        raise HTTPException(404, "Profile not found")
    if (rows[0].get("email") or "").lower() != email:
        raise HTTPException(403, "You can only change your own profile")
    return email
