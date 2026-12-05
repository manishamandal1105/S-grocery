from fastapi import APIRouter, Depends, HTTPException
from ..auth import AuthenticatedUser, get_current_user
from ..schemas import ShopProfileUpsert
from ..supabase_client import supabase_rest

router = APIRouter(prefix="/api/shop", tags=["Shop"])


@router.get("")
async def get_shop_profile(user: AuthenticatedUser = Depends(get_current_user)):
    rows = await supabase_rest(
        "GET",
        "shops",
        user.token,
        params={"id": f"eq.{user.id}", "select": "*"},
    )
    return rows[0] if rows else None


@router.put("")
async def upsert_shop_profile(
    body: ShopProfileUpsert,
    user: AuthenticatedUser = Depends(get_current_user),
):
    payload = {
        "id": user.id,
        "shop_name": body.shop_name.strip(),
        "owner_name": body.owner_name.strip(),
        "phone": (body.phone or "").strip(),
        "upi_id": (body.upi_id or "").strip(),
        "image_url": body.image_url.strip() if body.image_url else None,
        "language": body.language,
    }

    for _ in range(2):
        try:
            rows = await supabase_rest(
                "POST",
                "shops",
                user.token,
                json_body=payload,
                prefer="resolution=merge-duplicates,return=representation",
            )
            return rows[0] if rows else payload
        except HTTPException as exc:
            err_msg = str(exc.detail)
            if "shops_language_check" in err_msg and payload.get("language") != "en":
                payload["language"] = "en"
                continue
            if "image_url" in err_msg and "image_url" in payload:
                payload.pop("image_url", None)
                continue
            raise
    return payload
