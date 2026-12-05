from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from ..auth import AuthenticatedUser, get_current_user
from ..schemas import ProductUpsert
from ..supabase_client import supabase_rest

router = APIRouter(prefix="/api/products", tags=["Products"])


@router.get("")
async def list_products(user: AuthenticatedUser = Depends(get_current_user)):
    return await supabase_rest(
        "GET",
        "products",
        user.token,
        params={"shop_id": f"eq.{user.id}", "order": "name.asc"},
    )


@router.post("")
async def upsert_product(
    body: ProductUpsert,
    user: AuthenticatedUser = Depends(get_current_user),
):
    payload = {
        "shop_id": user.id,
        "name": body.name.strip(),
        "barcode": body.barcode.strip() if body.barcode else None,
        "unit": body.unit,
        "buying_price": round(body.buying_price, 2),
        "selling_price": round(body.selling_price, 2),
        "stock_qty": round(body.stock_qty, 3),
        "min_stock_alert": round(body.min_stock_alert, 3),
        "expiry_date": body.expiry_date or None,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    if body.id:
        payload["id"] = body.id

    try:
        rows = await supabase_rest(
            "POST",
            "products",
            user.token,
            json_body=payload,
            prefer="resolution=merge-duplicates,return=representation",
        )
        return rows[0] if rows else payload
    except HTTPException as exc:
        # Backwards-compatible fallback if ALTER TABLE products ADD COLUMN barcode hasn't been run yet
        if "barcode" in str(exc.detail):
            payload.pop("barcode", None)
            rows = await supabase_rest(
                "POST",
                "products",
                user.token,
                json_body=payload,
                prefer="resolution=merge-duplicates,return=representation",
            )
            return rows[0] if rows else payload
        raise


@router.delete("/{product_id}")
async def delete_product(
    product_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
):
    await supabase_rest(
        "DELETE",
        "products",
        user.token,
        params={"id": f"eq.{product_id}", "shop_id": f"eq.{user.id}"},
    )
    return {"deleted": True, "id": product_id}
