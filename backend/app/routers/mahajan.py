from datetime import date
from fastapi import APIRouter, Depends
from ..auth import AuthenticatedUser, get_current_user
from ..schemas import SupplierUpsert, SupplierEntryCreate, ExpenseCreate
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


@router.get("/api/suppliers/transactions")
async def list_supplier_transactions(user: AuthenticatedUser = Depends(get_current_user)):
    return await supabase_rest(
        "GET",
        "supplier_transactions",
        user.token,
        params={
            "shop_id": f"eq.{user.id}",
            "order": "created_at.desc",
            "limit": "500",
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


@router.get("/api/expenses")
async def list_expenses(user: AuthenticatedUser = Depends(get_current_user)):
    return await supabase_rest(
        "GET",
        "expenses",
        user.token,
        params={
            "shop_id": f"eq.{user.id}",
            "order": "expense_date.desc",
            "limit": "300",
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
