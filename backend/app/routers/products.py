import asyncio
from datetime import datetime, timezone
from typing import Any
import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from ..auth import AuthenticatedUser, get_current_user
from ..gs1_india import gs1_brand_for
from ..schemas import ProductUpsert
from ..supabase_client import supabase_rest

router = APIRouter(prefix="/api/products", tags=["Products"])

OPENFACTS_FIELDS = (
    "code,product_name,product_name_en,brands,quantity,"
    "image_front_small_url,image_small_url,image_front_url,image_thumb_url,image_url"
)


def _extract_image_url(prod: dict[str, Any]) -> str:
    for key in (
        "image_front_small_url",
        "image_small_url",
        "image_front_url",
        "image_thumb_url",
        "image_url",
    ):
        val = (prod.get(key) or "").strip()
        if val:
            return val
    return ""


def _format_openfacts_result(data: dict[str, Any], source: str, barcode: str) -> dict[str, Any] | None:
    if data.get("status") != 1:
        return None
    prod = data.get("product") or {}
    return _extract_openfacts_product(prod, source, barcode)


def _extract_openfacts_product(prod: dict[str, Any], source: str, barcode: str) -> dict[str, Any] | None:
    raw_name = (prod.get("product_name") or prod.get("product_name_en") or "").strip()
    brand = (prod.get("brands") or "").split(",")[0].strip() or gs1_brand_for(barcode)
    qty = (prod.get("quantity") or "").strip()
    image_url = _extract_image_url(prod)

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
    url = f"https://{domain}/api/v2/product/{barcode}.json?fields={OPENFACTS_FIELDS}"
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


async def _fetch_openfacts_search(client: httpx.AsyncClient, domain: str, barcode: str, source: str) -> dict[str, Any] | None:
    url = f"https://{domain}/api/v2/search?code={barcode}&fields={OPENFACTS_FIELDS}"
    try:
        resp = await client.get(
            url,
            headers={"User-Agent": "GraminDokan-POS/1.0 (https://gramin-dokan-wb26.web.app)"},
        )
        if resp.status_code == 200:
            products = resp.json().get("products") or []
            if products:
                return _extract_openfacts_product(products[0], source, barcode)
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
                brand = (item.get("brand") or "").strip() or gs1_brand_for(barcode)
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


async def _lookup_master_products_by_barcode(token: str, candidates: list[str]) -> dict[str, Any] | None:
    if not candidates:
        return None
    try:
        rows = await supabase_rest(
            "GET",
            "master_products",
            token,
            params={
                "barcode": f"in.({','.join(candidates)})",
                "select": "name,barcode,brand,unit,image_url",
                "limit": "1",
            },
        )
        if rows:
            row = rows[0]
            return {
                "found": True,
                "partial": False,
                "name": row.get("name") or "",
                "brand": row.get("brand") or "",
                "unit": row.get("unit") or "pkt",
                "image_url": row.get("image_url") or None,
                "source": "master_catalog",
            }
    except Exception:
        return None
    return None


async def _save_master_product_safe(
    token: str,
    user_id: str,
    *,
    name: str,
    barcode: str | None = None,
    brand: str | None = None,
    unit: str = "pkt",
    image_url: str | None = None,
) -> None:
    clean_name = (name or "").strip()
    if len(clean_name) < 2:
        return
    clean_barcode = "".join(ch for ch in (barcode or "").strip() if ch.isalnum()) or None
    payload: dict[str, Any] = {
        "name": clean_name,
        "unit": unit or "pkt",
        "created_by": user_id,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    if clean_barcode:
        payload["barcode"] = clean_barcode
    if brand and brand.strip():
        payload["brand"] = brand.strip()
    if image_url and image_url.strip():
        payload["image_url"] = image_url.strip()

    try:
        if clean_barcode:
            await supabase_rest(
                "POST",
                "master_products",
                token,
                params={"on_conflict": "barcode"},
                json_body=payload,
                prefer="resolution=ignore-duplicates,return=minimal",
            )
            return

        existing = await supabase_rest(
            "GET",
            "master_products",
            token,
            params={"name": f"ilike.{clean_name}", "select": "id", "limit": "1"},
        )
        if not existing:
            await supabase_rest(
                "POST",
                "master_products",
                token,
                json_body=payload,
                prefer="return=minimal",
            )
    except Exception:
        pass


async def _search_master_catalog_db(token: str, q: str) -> list[dict[str, Any]]:
    safe_q = "".join(ch for ch in q if ch not in "*,()%\\")
    if len(safe_q.strip()) < 2:
        return []
    try:
        rows = await supabase_rest(
            "GET",
            "master_products",
            token,
            params={
                "name": f"ilike.*{safe_q.strip()}*",
                "select": "name,barcode,brand,unit,image_url",
                "order": "name.asc",
                "limit": "12",
            },
        )
        return [
            {
                "name": r.get("name") or "",
                "barcode": r.get("barcode") or "",
                "brand": r.get("brand") or "",
                "unit": r.get("unit") or "pcs",
                "image_url": r.get("image_url") or None,
                "source": "master_catalog",
            }
            for r in (rows or [])
            if r.get("name")
        ]
    except Exception:
        return []


async def _query_openfacts_domain_name(
    client: httpx.AsyncClient,
    domain: str,
    q: str,
    source_label: str,
) -> list[dict[str, Any]]:
    url = f"https://{domain}/cgi/search.pl"
    params = {
        "search_terms": q,
        "search_simple": 1,
        "action": "process",
        "json": 1,
        "page_size": 8,
        "fields": OPENFACTS_FIELDS,
    }
    try:
        resp = await client.get(
            url,
            params=params,
            headers={"User-Agent": "GraminDokan-POS/1.0 (https://gramin-dokan-wb26.web.app)"},
        )
        if resp.status_code != 200:
            return []
        items = []
        for prod in resp.json().get("products") or []:
            code = str(prod.get("code") or "").strip()
            extracted = _extract_openfacts_product(prod, source_label, code)
            if extracted and extracted.get("found") and extracted.get("name"):
                items.append({
                    "name": extracted["name"],
                    "barcode": code,
                    "brand": extracted.get("brand") or "",
                    "unit": "pkt",
                    "image_url": extracted.get("image_url"),
                    "source": source_label,
                })
        return items
    except Exception:
        return []


async def _search_openfacts_by_name(q: str) -> list[dict[str, Any]]:
    try:
        async with httpx.AsyncClient(timeout=6.0) as client:
            food_rows, beauty_rows = await asyncio.gather(
                _query_openfacts_domain_name(client, "in.openfoodfacts.org", q, "openfoodfacts_in"),
                _query_openfacts_domain_name(client, "world.openbeautyfacts.org", q, "openbeautyfacts"),
            )
        combined = [*food_rows, *beauty_rows]
        combined.sort(key=lambda item: 0 if item.get("image_url") else 1)
        return combined
    except Exception:
        return []


@router.get("/catalog/search")
async def search_catalog_products(
    q: str = Query(..., min_length=2, max_length=80),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Search global master_products + OpenFoodFacts India by product name."""
    clean_q = q.strip()
    if len(clean_q) < 2:
        return {"items": []}

    master_task = _search_master_catalog_db(user.token, clean_q)
    off_task = _search_openfacts_by_name(clean_q) if len(clean_q) >= 3 else asyncio.sleep(0, result=[])
    master_rows, off_rows = await asyncio.gather(master_task, off_task)

    seen: set[str] = set()
    merged: list[dict[str, Any]] = []
    for item in [*master_rows, *(off_rows or [])]:
        key = item["name"].strip().lower()
        if not key or key in seen:
            continue
        seen.add(key)
        merged.append(item)

    return {"items": merged[:15]}


@router.get("/lookup/{barcode}")
async def lookup_barcode_metadata(
    barcode: str,
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Lookup product name, brand & image from master_products first, then free public APIs + GS1 India prefixes."""
    clean = "".join(ch for ch in barcode.strip() if ch.isalnum())
    if not clean:
        raise HTTPException(status_code=400, detail="Invalid barcode")

    # Normalize 12-digit UPC-A to 13-digit EAN-13 too
    candidates = [clean]
    if len(clean) == 12 and clean.isdigit():
        candidates.append(f"0{clean}")

    # 1. Fastest & crowdsourced: check shared master_products catalog first
    master_hit = await _lookup_master_products_by_barcode(user.token, candidates)
    if master_hit:
        return {"barcode": clean, **master_hit}

    async with httpx.AsyncClient(timeout=6.5) as client:
        tasks = []
        for code in candidates:
            tasks.extend([
                _fetch_openfacts(client, "in.openfoodfacts.org", code, "openfoodfacts_in"),
                _fetch_openfacts(client, "world.openfoodfacts.org", code, "openfoodfacts"),
                _fetch_openfacts(client, "in.openbeautyfacts.org", code, "openbeautyfacts_in"),
                _fetch_openfacts(client, "world.openbeautyfacts.org", code, "openbeautyfacts"),
                _fetch_openfacts(client, "world.openproductsfacts.org", code, "openproductsfacts"),
                _fetch_openfacts(client, "world.openpetfoodfacts.org", code, "openpetfoodfacts"),
                _fetch_openfacts_search(client, "world.openfoodfacts.org", code, "openfoodfacts_search"),
                _fetch_upcitemdb(client, code),
            ])
        results = await asyncio.gather(*tasks)

    for res in results:
        if res and res.get("found"):
            await _save_master_product_safe(
                user.token,
                user.id,
                name=res.get("name") or "",
                barcode=clean,
                brand=res.get("brand"),
                unit="pkt",
                image_url=res.get("image_url"),
            )
            return {"barcode": clean, **res}

    for res in results:
        if res and res.get("name"):
            return {"barcode": clean, **res}

    # Fallback: Check verified GS1 India company prefix
    brand = gs1_brand_for(clean)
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
            await _save_master_product_safe(
                user.token,
                user.id,
                name=payload["name"],
                barcode=payload.get("barcode"),
                unit=payload.get("unit") or "pcs",
                image_url=payload.get("image_url"),
            )
            return rows[0] if rows else payload
        except HTTPException as exc:
            err_msg = str(exc.detail)
            is_missing_col = "does not exist" in err_msg or "Could not find the" in err_msg
            if is_missing_col and "barcode" in err_msg and "barcode" in payload:
                payload.pop("barcode", None)
                continue
            if is_missing_col and "image_url" in err_msg and "image_url" in payload:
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
