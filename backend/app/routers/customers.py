from fastapi import APIRouter, Depends
from ..auth import AuthenticatedUser, get_current_user
from ..schemas import CustomerUpsert, KhataEntryCreate
from ..supabase_client import supabase_rest, supabase_rpc

router = APIRouter(tags=["Customers & Baki Khata"])


@router.get("/api/customers")
async def list_customers(user: AuthenticatedUser = Depends(get_current_user)):
    return await supabase_rest(
        "GET",
        "customers",
        user.token,
        params={"shop_id": f"eq.{user.id}", "order": "name.asc"},
    )


@router.post("/api/customers")
async def upsert_customer(
    body: CustomerUpsert,
    user: AuthenticatedUser = Depends(get_current_user),
):
    payload = {
        "shop_id": user.id,
        "name": body.name.strip(),
        "phone": body.phone.strip(),
        "address": (body.address or "").strip(),
        "current_baki": round(body.current_baki, 2),
        "last_baki_date": body.last_baki_date,
    }
    if body.id:
        payload["id"] = body.id

    rows = await supabase_rest(
        "POST",
        "customers",
        user.token,
        json_body=payload,
        prefer="resolution=merge-duplicates,return=representation",
    )
    return rows[0] if rows else payload


@router.get("/api/khata")
async def list_khata_transactions(user: AuthenticatedUser = Depends(get_current_user)):
    return await supabase_rest(
        "GET",
        "khata_transactions",
        user.token,
        params={
            "shop_id": f"eq.{user.id}",
            "order": "created_at.desc",
            "limit": "500",
        },
    )


@router.post("/api/khata/entry")
async def create_khata_entry(
    body: KhataEntryCreate,
    user: AuthenticatedUser = Depends(get_current_user),
):
    await supabase_rpc(
        "add_khata_entry",
        user.token,
        {
            "p_customer_id": body.customer_id,
            "p_type": body.type,
            "p_amount": round(body.amount, 2),
            "p_note": body.note.strip() if body.note else None,
        },
    )
    return {"status": "ok"}
