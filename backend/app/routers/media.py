"""Profile photos/videos. Uploads go straight to storage via a short-lived signed URL
that is only issued to the profile's verified owner."""
import re, time, uuid
import httpx
from fastapi import APIRouter, Header, HTTPException
from app.services.auth import require_owner
from app.services.db import _headers, _ready, SUPABASE_URL

router = APIRouter()
BASE = f"{SUPABASE_URL}/rest/v1" if SUPABASE_URL else ""
BUCKET = "sparring-photos"
KINDS = {"media", "avatar", "cover"}
EXT_OK = {"jpg", "jpeg", "png", "webp", "gif", "heic", "mp4", "mov", "webm", "m4v"}
MAX_ITEMS = 60


def _public_url(path: str) -> str:
    return f"{SUPABASE_URL}/storage/v1/object/public/{BUCKET}/{path}"


@router.post("/sign")
async def sign_upload(body: dict, authorization: str = Header(default="")):
    if not _ready():
        raise HTTPException(503, "Database unavailable")
    pid, kind = body.get("profile_id"), body.get("kind", "media")
    ext = re.sub(r"[^a-z0-9]", "", str(body.get("ext", "jpg")).lower())
    if not pid or kind not in KINDS or ext not in EXT_OK:
        raise HTTPException(422, "profile_id, kind and a supported ext are required")
    await require_owner(pid, authorization)
    folder = {"media": "media", "avatar": "avatars", "cover": "covers"}[kind]
    path = f"{folder}/{pid}/{int(time.time())}-{uuid.uuid4().hex[:6]}.{ext}"
    async with httpx.AsyncClient() as c:
        r = await c.post(f"{SUPABASE_URL}/storage/v1/object/upload/sign/{BUCKET}/{path}",
                         headers=_headers(), json={}, timeout=10)
    if r.status_code != 200:
        raise HTTPException(500, "Could not start upload")
    token = (r.json().get("url", "").split("token=") + [""])[1]
    return {"path": path, "token": token, "public_url": _public_url(path)}


@router.post("", status_code=201)
async def add_media(body: dict, authorization: str = Header(default="")):
    pid, path, kind = body.get("profile_id"), body.get("path", ""), body.get("kind")
    if not pid or kind not in ("image", "video") or not path.startswith(f"media/{pid}/"):
        raise HTTPException(422, "Invalid media")
    await require_owner(pid, authorization)
    async with httpx.AsyncClient() as c:
        cnt = await c.get(f"{BASE}/profile_media", headers={**_headers(), "Prefer": "count=exact"},
                          params={"profile_id": f"eq.{pid}", "select": "id", "limit": 1}, timeout=10)
        total = int(cnt.headers.get("content-range", "0/0").split("/")[-1] or 0)
        if total >= MAX_ITEMS:
            raise HTTPException(409, f"Limit is {MAX_ITEMS} items")
        r = await c.post(f"{BASE}/profile_media", headers={**_headers(), "Prefer": "return=representation"},
                         json={"profile_id": pid, "kind": kind, "url": _public_url(path), "path": path}, timeout=10)
    if r.status_code not in (200, 201):
        raise HTTPException(500, "Could not save media")
    return r.json()[0]


@router.delete("/{media_id}")
async def delete_media(media_id: str, authorization: str = Header(default="")):
    async with httpx.AsyncClient() as c:
        r = await c.get(f"{BASE}/profile_media", headers=_headers(),
                        params={"id": f"eq.{media_id}", "select": "profile_id,path", "limit": 1}, timeout=10)
        rows = r.json() if r.status_code == 200 else []
        if not rows:
            raise HTTPException(404, "Not found")
        await require_owner(rows[0]["profile_id"], authorization)
        await c.delete(f"{BASE}/profile_media", headers=_headers(), params={"id": f"eq.{media_id}"}, timeout=10)
        await c.request("DELETE", f"{SUPABASE_URL}/storage/v1/object/{BUCKET}",
                        headers=_headers(), json={"prefixes": [rows[0]["path"]]}, timeout=15)
    return {"ok": True}
