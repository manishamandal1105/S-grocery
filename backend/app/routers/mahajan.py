from datetime import date
from fastapi import APIRouter, Depends, HTTPException
from ..auth import AuthenticatedUser, get_current_user
from ..schemas import SupplierUpsert, SupplierUpdate, SupplierEntryCreate, ExpenseCreate
from ..supabase_client import supabase_rest, supabase_rpc

router = APIRouter(tags=["Mahajan & Expenses"])


@router.get("/api/suppliers")
async def list_suppliers(user: AuthenticatedUser = Depends(get_current_user)):
    return await supabase_rest(
        "GET",
        "suppliers",
        user.token,
        params={"shop_id": f"eq.{user.id}", "order": "name.asc"},
    )


@router.post("/api/suppliers")
async def upsert_supplier(
    body: SupplierUpsert,
    user: AuthenticatedUser = Depends(get_current_user),
):
    payload = {
        "shop_id": user.id,
        "name": body.name.strip(),
        "phone": (body.phone or "").strip(),
        "pending_payable": round(body.pending_payable, 2),
    }
    if body.id:
        payload["id"] = body.id

    rows = await supabase_rest(
        "POST",
        "suppliers",
        user.token,
        json_body=payload,
        prefer="resolution=merge-duplicates,return=representation",
    )
    return rows[0] if rows else payload


@router.patch("/api/suppliers/{supplier_id}")
async def update_supplier(
    supplier_id: str,
    body: SupplierUpdate,
    user: AuthenticatedUser = Depends(get_current_user),
):
    rows = await supabase_rest(
        "PATCH",
        "suppliers",
        user.token,
        params={"id": f"eq.{supplier_id}", "shop_id": f"eq.{user.id}"},
        json_body={
            "name": body.name.strip(),
            "phone": (body.phone or "").strip(),
        },
        prefer="return=representation",
    )
    if not rows:
        raise HTTPException(status_code=404, detail="Supplier not found")
    return rows[0]


@router.delete("/api/suppliers/{supplier_id}")
async def delete_supplier(
    supplier_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
):
    await supabase_rest(
        "DELETE",
        "suppliers",
        user.token,
        params={"id": f"eq.{supplier_id}", "shop_id": f"eq.{user.id}"},
    )
    return {"deleted": True, "id": supplier_id}


@router.get("/api/suppliers/transactions")
async def list_supplier_transactions(user: AuthenticatedUser = Depends(get_current_user)):
    return await supabase_rest(
        "GET",
        "supplier_transactions",
        user.token,
        params={
            "shop_id": f"eq.{user.id}",
            "order": "created_at.desc",
            "limit": "2000",
        },
    )


@router.post("/api/suppliers/entry")
async def create_supplier_entry(
    body: SupplierEntryCreate,
    user: AuthenticatedUser = Depends(get_current_user),
):
    await supabase_rpc(
        "add_supplier_entry",
        user.token,
        {
            "p_supplier_id": body.supplier_id,
            "p_type": body.type,
            "p_amount": round(body.amount, 2),
            "p_note": body.note.strip() if body.note else None,
        },
    )
    return {"status": "ok"}


@router.delete("/api/suppliers/transactions/{tx_id}")
async def delete_supplier_entry(
    tx_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
):
    try:
        await supabase_rpc("delete_supplier_entry_atomic", user.token, {"p_tx_id": tx_id})
        return {"deleted": True, "id": tx_id}
    except HTTPException as exc:
        err_text = str(exc.detail)
        if exc.status_code != 404 and "delete_supplier_entry_atomic" not in err_text:
            raise

    rows = await supabase_rest(
        "GET",
        "supplier_transactions",
        user.token,
        params={"id": f"eq.{tx_id}", "shop_id": f"eq.{user.id}"},
    )
    if not rows:
        raise HTTPException(status_code=404, detail="Supplier transaction not found")

    tx = rows[0]
    supp_rows = await supabase_rest(
        "GET",
        "suppliers",
        user.token,
        params={"id": f"eq.{tx['supplier_id']}", "shop_id": f"eq.{user.id}", "select": "id,pending_payable"},
    )
    if supp_rows:
        curr = float(supp_rows[0].get("pending_payable") or 0)
        amt = float(tx.get("amount") or 0)
        next_payable = max(0.0, round(curr - amt, 2)) if tx["type"] == "PURCHASE" else round(curr + amt, 2)
        await supabase_rest(
            "PATCH",
            "suppliers",
            user.token,
            params={"id": f"eq.{tx['supplier_id']}", "shop_id": f"eq.{user.id}"},
            json_body={"pending_payable": next_payable},
        )

    await supabase_rest(
        "DELETE",
        "supplier_transactions",
        user.token,
        params={"id": f"eq.{tx_id}", "shop_id": f"eq.{user.id}"},
    )
    return {"deleted": True, "id": tx_id}


@router.get("/api/expenses")
async def list_expenses(user: AuthenticatedUser = Depends(get_current_user)):
    return await supabase_rest(
        "GET",
        "expenses",
        user.token,
        params={
            "shop_id": f"eq.{user.id}",
            "order": "expense_date.desc",
            "limit": "2000",
        },
    )


@router.post("/api/expenses")
async def create_expense(
    body: ExpenseCreate,
    user: AuthenticatedUser = Depends(get_current_user),
):
    payload = {
        "shop_id": user.id,
        "title": body.title.strip(),
        "amount": round(body.amount, 2),
        "expense_date": body.expense_date or date.today().isoformat(),
    }
    if body.id:
        payload["id"] = body.id

    rows = await supabase_rest(
        "POST",
        "expenses",
        user.token,
        json_body=payload,
        prefer="resolution=merge-duplicates,return=representation",
    )
    return rows[0] if rows else payload


@router.delete("/api/expenses/{expense_id}")
async def delete_expense(
    expense_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
):
    await supabase_rest(
        "DELETE",
        "expenses",
        user.token,
        params={"id": f"eq.{expense_id}", "shop_id": f"eq.{user.id}"},
    )
    return {"deleted": True, "id": expense_id}
