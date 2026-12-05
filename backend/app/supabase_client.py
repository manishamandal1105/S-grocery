from typing import Any
import httpx
from fastapi import HTTPException
from .config import settings


def _base_headers(access_token: str | None = None, extra: dict[str, str] | None = None) -> dict[str, str]:
    if not settings.SUPABASE_URL or not settings.SUPABASE_ANON_KEY:
        raise HTTPException(
            status_code=500,
            detail="SUPABASE_URL and SUPABASE_ANON_KEY must be configured on the backend.",
        )
    headers = {
        "apikey": settings.SUPABASE_ANON_KEY,
        "Content-Type": "application/json",
    }
    if access_token:
        headers["Authorization"] = f"Bearer {access_token}"
    if extra:
        headers.update(extra)
    return headers


async def supabase_get_user(access_token: str) -> dict[str, Any]:
    """Validate Supabase JWT and return user profile from Supabase Auth."""
    url = f"{settings.SUPABASE_URL}/auth/v1/user"
    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.get(url, headers=_base_headers(access_token))
    if resp.status_code != 200:
        raise HTTPException(status_code=401, detail="Invalid or expired Supabase auth token")
    return resp.json()


async def supabase_rest(
    method: str,
    path: str,
    access_token: str,
    *,
    params: dict[str, str] | None = None,
    json_body: Any = None,
    prefer: str | None = None,
) -> Any:
    """Execute a PostgREST query against Supabase with the caller's JWT (preserves RLS)."""
    url = f"{settings.SUPABASE_URL}/rest/v1/{path.lstrip('/')}"
    extra = {"Prefer": prefer} if prefer else None
    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.request(
            method=method.upper(),
            url=url,
            headers=_base_headers(access_token, extra),
            params=params,
            json=json_body,
        )
    if resp.status_code >= 400:
        detail = resp.text
        try:
            err_json = resp.json()
            detail = err_json.get("message") or err_json.get("hint") or detail
        except Exception:
            pass
        raise HTTPException(status_code=resp.status_code, detail=detail)
    if not resp.text:
        return None
    return resp.json()


async def supabase_rpc(fn_name: str, access_token: str, payload: dict[str, Any]) -> Any:
    """Call a PostgreSQL RPC function in Supabase with the caller's JWT."""
    url = f"{settings.SUPABASE_URL}/rest/v1/rpc/{fn_name}"
    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.post(
            url,
            headers=_base_headers(access_token),
            json=payload,
        )
    if resp.status_code >= 400:
        detail = resp.text
        try:
            err_json = resp.json()
            detail = err_json.get("message") or detail
        except Exception:
            pass
        raise HTTPException(status_code=resp.status_code, detail=detail)
    if not resp.text:
        return None
    return resp.json()
