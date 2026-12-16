from datetime import date, datetime, timedelta, timezone
import json
from typing import Any
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from ..auth import AuthenticatedUser, get_current_user
from ..config import settings
from ..supabase_client import supabase_rest

try:
    from pywebpush import webpush, WebPushException
except ImportError:
    webpush = None
    WebPushException = Exception

router = APIRouter(prefix="/api/notifications", tags=["Notifications"])


class PushSubscriptionIn(BaseModel):
    endpoint: str
    p256dh: str
    auth: str
    user_agent: str | None = None


class PushUnsubscribeIn(BaseModel):
    endpoint: str


class PushTestIn(BaseModel):
    title: str | None = None
    body: str | None = None


def _is_vapid_configured() -> bool:
    return bool(settings.VAPID_PUBLIC_KEY and settings.VAPID_PRIVATE_KEY and webpush)


async def send_push_to_shop(
    token: str,
    shop_id: str,
    *,
    title: str,
    body: str,
    url: str = "/",
    tag: str = "gramin-alert",
) -> dict[str, int]:
    """Send a Web Push notification to every subscribed browser/device of this shop."""
    if not _is_vapid_configured():
        return {"sent": 0, "failed": 0, "removed": 0}

    try:
        subs = await supabase_rest(
            "GET",
            "push_subscriptions",
            token,
            params={"shop_id": f"eq.{shop_id}", "select": "id,endpoint,p256dh,auth"},
        )
    except HTTPException:
        return {"sent": 0, "failed": 0, "removed": 0}

    payload = json.dumps({
        "title": title,
        "body": body,
        "url": url,
        "tag": tag,
        "icon": "/icon-192.svg",
    })

    sent = 0
    failed = 0
    removed = 0
    for sub in subs or []:
        endpoint = sub.get("endpoint")
        if not endpoint or not sub.get("p256dh") or not sub.get("auth"):
            continue
        try:
            webpush(
                subscription_info={
                    "endpoint": endpoint,
                    "keys": {"p256dh": sub["p256dh"], "auth": sub["auth"]},
                },
                data=payload,
                vapid_private_key=settings.VAPID_PRIVATE_KEY,
                vapid_claims={"sub": settings.VAPID_SUBJECT},
                ttl=3600,
            )
            sent += 1
        except WebPushException as exc:
            status_code = getattr(getattr(exc, "response", None), "status_code", None)
            if status_code in (404, 410):
                removed += 1
                try:
                    await supabase_rest(
                        "DELETE",
                        "push_subscriptions",
                        token,
                        params={"endpoint": f"eq.{endpoint}", "shop_id": f"eq.{shop_id}"},
                    )
                except Exception:
                    pass
            else:
                failed += 1
        except Exception:
            failed += 1

    return {"sent": sent, "failed": failed, "removed": removed}


@router.get("/vapid-public-key")
async def get_vapid_public_key():
    """Return the public VAPID key needed by browsers to subscribe to free Web Push."""
    return {
        "public_key": settings.VAPID_PUBLIC_KEY,
        "configured": _is_vapid_configured(),
    }


@router.post("/subscribe")
async def subscribe_push(
    body: PushSubscriptionIn,
    user: AuthenticatedUser = Depends(get_current_user),
):
    payload: dict[str, Any] = {
        "shop_id": user.id,
        "endpoint": body.endpoint.strip(),
        "p256dh": body.p256dh.strip(),
        "auth": body.auth.strip(),
        "user_agent": (body.user_agent or "")[:240] or None,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    try:
        rows = await supabase_rest(
            "POST",
            "push_subscriptions",
            user.token,
            params={"on_conflict": "shop_id,endpoint"},
            json_body=payload,
            prefer="resolution=merge-duplicates,return=representation",
        )
    except HTTPException:
        rows = await supabase_rest(
            "POST",
            "push_subscriptions",
            user.token,
            params={"on_conflict": "endpoint"},
            json_body=payload,
            prefer="resolution=merge-duplicates,return=representation",
        )
    return {"subscribed": True, "record": rows[0] if rows else payload}


@router.post("/unsubscribe")
async def unsubscribe_push(
    body: PushUnsubscribeIn,
    user: AuthenticatedUser = Depends(get_current_user),
):
    await supabase_rest(
        "DELETE",
        "push_subscriptions",
        user.token,
        params={"endpoint": f"eq.{body.endpoint.strip()}", "shop_id": f"eq.{user.id}"},
    )
    return {"unsubscribed": True}


@router.post("/test")
async def test_push_notification(
    body: PushTestIn | None = None,
    user: AuthenticatedUser = Depends(get_current_user),
):
    if not _is_vapid_configured():
        raise HTTPException(
            status_code=503,
            detail="VAPID keys or pywebpush not configured on backend",
        )
    result = await send_push_to_shop(
        user.token,
        user.id,
        title=(body.title if body and body.title else "Gramin Dokan Alerts Active"),
        body=(
            body.body
            if body and body.body
            else "Background alerts for low stock, expiry & due reminders are working."
        ),
        url="/",
        tag="gramin-test",
    )
    return result


@router.post("/check-alerts")
async def check_and_push_alerts(
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Evaluate low-stock, expiry, and 15+ day overdue credit and push a summary."""
    if not _is_vapid_configured():
        return {"sent": 0, "skipped": "vapid_not_configured"}

    products = await supabase_rest(
        "GET",
        "products",
        user.token,
        params={"shop_id": f"eq.{user.id}", "select": "name,stock_qty,min_stock_alert,expiry_date"},
    )
    customers = await supabase_rest(
        "GET",
        "customers",
        user.token,
        params={"shop_id": f"eq.{user.id}", "select": "name,current_baki,last_baki_date"},
    )

    low_count = 0
    exp_count = 0
    today = datetime.now(timezone(timedelta(hours=5, minutes=30))).date()
    for p in products or []:
        qty = float(p.get("stock_qty") or 0)
        min_alert = float(p.get("min_stock_alert") if p.get("min_stock_alert") is not None else 5)
        if qty <= min_alert:
            low_count += 1
        exp_str = p.get("expiry_date")
        if exp_str:
            try:
                exp_d = date.fromisoformat(str(exp_str)[:10])
                if (exp_d - today).days <= 15:
                    exp_count += 1
            except ValueError:
                pass

    overdue_count = 0
    cutoff = datetime.now(timezone.utc) - timedelta(days=15)
    for c in customers or []:
        if float(c.get("current_baki") or 0) > 0 and c.get("last_baki_date"):
            try:
                last_dt = datetime.fromisoformat(str(c["last_baki_date"]).replace("Z", "+00:00"))
                if last_dt <= cutoff:
                    overdue_count += 1
            except ValueError:
                pass

    parts = []
    if low_count:
        parts.append(f"{low_count} low stock")
    if exp_count:
        parts.append(f"{exp_count} expiring soon")
    if overdue_count:
        parts.append(f"{overdue_count} overdue credit")

    if not parts:
        return {"sent": 0, "alerts": 0}

    summary = ", ".join(parts)
    push_res = await send_push_to_shop(
        user.token,
        user.id,
        title="Gramin Dokan Daily Alert",
        body=f"Attention needed: {summary}. Tap to review.",
        url="/",
        tag="gramin-daily-alerts",
    )
    return {"alerts": low_count + exp_count + overdue_count, **push_res}
