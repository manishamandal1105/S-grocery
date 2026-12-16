from fastapi import APIRouter, Depends, HTTPException
from ..auth import AuthenticatedUser, get_current_user
from ..schemas import CustomerUpsert, CustomerUpdate, KhataEntryCreate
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
    saved = rows[0] if rows else payload

    # Ensure opening baki on a newly created customer is recorded in khata_transactions
    if not body.id and body.current_baki > 0 and saved.get("id"):
        await supabase_rest(
            "POST",
            "khata_transactions",
            user.token,
            json_body={
                "shop_id": user.id,
                "customer_id": saved["id"],
                "bill_id": None,
                "type": "DIYECHI",
                "amount": round(body.current_baki, 2),
                "note": "Opening Baki",
            },
            prefer="return=minimal",
        )
    return saved


@router.patch("/api/customers/{customer_id}")
async def update_customer(
    customer_id: str,
    body: CustomerUpdate,
    user: AuthenticatedUser = Depends(get_current_user),
):
    rows = await supabase_rest(
        "PATCH",
        "customers",
        user.token,
        params={"id": f"eq.{customer_id}", "shop_id": f"eq.{user.id}"},
        json_body={
            "name": body.name.strip(),
            "phone": body.phone.strip(),
            "address": (body.address or "").strip(),
        },
        prefer="return=representation",
    )
    if not rows:
        raise HTTPException(status_code=404, detail="Customer not found")
    return rows[0]


@router.delete("/api/customers/{customer_id}")
async def delete_customer(
    customer_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
):
    await supabase_rest(
        "DELETE",
        "customers",
        user.token,
        params={"id": f"eq.{customer_id}", "shop_id": f"eq.{user.id}"},
    )
    return {"deleted": True, "id": customer_id}


@router.get("/api/khata")
async def list_khata_transactions(user: AuthenticatedUser = Depends(get_current_user)):
    return await supabase_rest(
        "GET",
        "khata_transactions",
        user.token,
        params={
            "shop_id": f"eq.{user.id}",
            "order": "created_at.desc",
            "limit": "2000",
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


@router.delete("/api/khata/{tx_id}")
async def delete_khata_entry(
    tx_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
):
    try:
        await supabase_rpc("delete_khata_entry_atomic", user.token, {"p_tx_id": tx_id})
        return {"deleted": True, "id": tx_id}
    except HTTPException as exc:
        err_text = str(exc.detail)
        if exc.status_code != 404 and "delete_khata_entry_atomic" not in err_text:
            raise

    rows = await supabase_rest(
        "GET",
        "khata_transactions",
        user.token,
        params={"id": f"eq.{tx_id}", "shop_id": f"eq.{user.id}"},
    )
    if not rows:
        raise HTTPException(status_code=404, detail="Khata transaction not found")

    tx = rows[0]
    cust_rows = await supabase_rest(
        "GET",
        "customers",
        user.token,
        params={"id": f"eq.{tx['customer_id']}", "shop_id": f"eq.{user.id}", "select": "id,current_baki"},
    )
    if cust_rows:
        curr = float(cust_rows[0].get("current_baki") or 0)
        amt = float(tx.get("amount") or 0)
        next_baki = max(0.0, round(curr - amt, 2)) if tx["type"] == "DIYECHI" else round(curr + amt, 2)
        await supabase_rest(
            "PATCH",
            "customers",
            user.token,
            params={"id": f"eq.{tx['customer_id']}", "shop_id": f"eq.{user.id}"},
            json_body={"current_baki": next_baki},
        )

    await supabase_rest(
        "DELETE",
        "khata_transactions",
        user.token,
        params={"id": f"eq.{tx_id}", "shop_id": f"eq.{user.id}"},
    )
    return {"deleted": True, "id": tx_id}
