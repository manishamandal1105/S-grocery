import asyncio
from datetime import datetime, timezone
from typing import Any
import httpx
from fastapi import APIRouter, Depends, HTTPException
from ..auth import AuthenticatedUser, get_current_user
from ..schemas import ProductUpsert
from ..supabase_client import supabase_rest

router = APIRouter(prefix="/api/products", tags=["Products"])

# Curated GS1 India (890) company prefixes for common kirana & personal care brands
GS1_INDIA_BRANDS: dict[str, str] = {
    "8906087": "Mamaearth",
    "8904417": "Mamaearth",
    "8901030": "HUL",
    "8901063": "Britannia",
    "8901719": "Parle",
    "8901725": "ITC Sunfeast / Aashirvaad",
    "8901058": "Nestle / Maggi",
    "8901491": "Haldiram",
    "8904063": "Haldiram",
    "8904004": "Dabur",
    "8901207": "Dabur",
    "8901262": "Amul",
    "8901430": "Mother Dairy",
    "8901023": "Godrej",
    "8901157": "Marico / Saffola",
    "8901396": "Patanjali",
    "8901088": "Tata Consumer",
    "8901314": "Colgate-Palmolive",
    "8901248": "Cadbury",
    "8901808": "Cadbury / Oreo",
    "8901595": "Emami",
    "8901425": "Dettol / Reckitt",
    "8901764": "Coca-Cola",
    "8902080": "Lays / PepsiCo",
    "8901138": "Himalaya",
    "8901012": "Himalaya / L'Oreal",
    "8901526": "Garnier / L'Oreal",
    "8901542": "Nivea",
    "8906007": "WOW Skin Science",
    "8901450": "Bajaj",
    "8901786": "Bikaji",
    "8901042": "P&G / Tide / Ariel",
    "8901072": "Pidilite / Fevicol",
    "8901233": "Wipro / Santoor",
    "8901277": "Kissan / HUL",
    "8901499": "Paper Boat",
    "8901512": "MTR Foods",
    "8901052": "Everest Spices",
    "8904022": "MDH Spices",
    "8901117": "Bournvita / Mondelez",
    "8906010": "Plum / Sugar Cosmetics",
}


def _gs1_brand_for(barcode: str) -> str:
    for prefix_len in (7, 6):
        prefix = barcode[:prefix_len]
        if prefix in GS1_INDIA_BRANDS:
            return GS1_INDIA_BRANDS[prefix]
    return ""


def _format_openfacts_result(data: dict[str, Any], source: str, barcode: str) -> dict[str, Any] | None:
    if data.get("status") != 1:
        return None
    prod = data.get("product") or {}
    raw_name = (prod.get("product_name") or prod.get("product_name_en") or "").strip()
    brand = (prod.get("brands") or "").split(",")[0].strip() or _gs1_brand_for(barcode)
    qty = (prod.get("quantity") or "").strip()
    image_url = (prod.get("image_front_small_url") or prod.get("image_small_url") or "").strip()

    if not raw_name and not brand:
        return None

    parts = []
    if brand and brand.lower() not in raw_name.lower():
        parts.append(brand)
    if raw_name:
        parts.append(raw_name)
    if qty and qty.lower() not in raw_name.lower():
        parts.append(qty)

    full_name = " ".join(parts).strip()
    return {
        "found": bool(raw_name),
        "partial": not bool(raw_name),
        "name": full_name,
        "brand": brand,
        "image_url": image_url or None,
        "source": source,
    }


async def _fetch_openfacts(client: httpx.AsyncClient, domain: str, barcode: str, source: str) -> dict[str, Any] | None:
    url = f"https://{domain}/api/v2/product/{barcode}.json?fields=product_name,product_name_en,brands,quantity,image_front_small_url"
    try:
        resp = await client.get(
            url,
            headers={"User-Agent": "GraminDokan-POS/1.0 (https://gramin-dokan-wb26.web.app)"},
        )
        if resp.status_code == 200:
            return _format_openfacts_result(resp.json(), source, barcode)
    except Exception:
        return None
    return None


async def _fetch_upcitemdb(client: httpx.AsyncClient, barcode: str) -> dict[str, Any] | None:
    url = f"https://api.upcitemdb.com/prod/trial/lookup?upc={barcode}"
    try:
        resp = await client.get(
            url,
            headers={"User-Agent": "GraminDokan-POS/1.0 (https://gramin-dokan-wb26.web.app)"},
        )
        if resp.status_code == 200:
            data = resp.json()
            items = data.get("items") or []
            if items:
                item = items[0]
                title = (item.get("title") or "").strip()
                brand = (item.get("brand") or "").strip() or _gs1_brand_for(barcode)
                images = item.get("images") or []
                if title:
                    return {
                        "found": True,
                        "partial": False,
                        "name": title,
                        "brand": brand,
                        "image_url": images[0] if images else None,
                        "source": "upcitemdb",
                    }
    except Exception:
        return None
    return None


@router.get("/lookup/{barcode}")
async def lookup_barcode_metadata(
    barcode: str,
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Lookup product name, brand & image from free public barcode databases + GS1 India prefix hints."""
    clean = "".join(ch for ch in barcode.strip() if ch.isalnum())
    if not clean:
        raise HTTPException(status_code=400, detail="Invalid barcode")

    async with httpx.AsyncClient(timeout=6.5) as client:
        results = await asyncio.gather(
            _fetch_openfacts(client, "in.openfoodfacts.org", clean, "openfoodfacts_in"),
            _fetch_openfacts(client, "world.openfoodfacts.org", clean, "openfoodfacts"),
            _fetch_openfacts(client, "in.openbeautyfacts.org", clean, "openbeautyfacts_in"),
            _fetch_openfacts(client, "world.openbeautyfacts.org", clean, "openbeautyfacts"),
            _fetch_openfacts(client, "world.openproductsfacts.org", clean, "openproductsfacts"),
            _fetch_openfacts(client, "world.openpetfoodfacts.org", clean, "openpetfoodfacts"),
            _fetch_upcitemdb(client, clean),
        )

    for res in results:
        if res and res.get("found"):
            return {"barcode": clean, **res}

    for res in results:
        if res and res.get("name"):
            return {"barcode": clean, **res}

    # Fallback: Check GS1 India company prefix
    brand = _gs1_brand_for(clean)
    if brand:
        return {
            "barcode": clean,
            "found": False,
            "partial": True,
            "name": f"{brand} ",
            "brand": brand,
            "image_url": None,
            "source": "gs1_brand_hint",
        }

    return {
        "barcode": clean,
        "found": False,
        "partial": False,
        "name": "",
        "brand": "",
        "image_url": None,
        "source": "not_found",
    }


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
        "image_url": body.image_url.strip() if body.image_url else None,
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

    for _ in range(3):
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
            err_msg = str(exc.detail)
            if "barcode" in err_msg and "barcode" in payload:
                payload.pop("barcode", None)
                continue
            if "image_url" in err_msg and "image_url" in payload:
                payload.pop("image_url", None)
                continue
            raise
    return payload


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
