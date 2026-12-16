import asyncio
from fastapi import APIRouter, Depends
from ..auth import AuthenticatedUser, get_current_user
from ..supabase_client import supabase_rest

router = APIRouter(prefix="/api/sync", tags=["Sync"])


@router.get("/bundle")
async def get_full_shop_bundle(user: AuthenticatedUser = Depends(get_current_user)):
    """Fetch the complete shop snapshot in parallel for offline IndexedDB caching."""
    (
        shops,
        products,
        customers,
        bills,
        khata_transactions,
        suppliers,
        supplier_transactions,
        expenses,
    ) = await asyncio.gather(
        supabase_rest("GET", "shops", user.token, params={"id": f"eq.{user.id}"}),
        supabase_rest(
            "GET", "products", user.token, params={"shop_id": f"eq.{user.id}", "order": "name.asc"}
        ),
        supabase_rest(
            "GET", "customers", user.token, params={"shop_id": f"eq.{user.id}", "order": "name.asc"}
        ),
        supabase_rest(
            "GET",
            "bills",
            user.token,
            params={
                "shop_id": f"eq.{user.id}",
                "select": "*,bill_items(*)",
                "order": "created_at.desc",
                "limit": "2000",
            },
        ),
        supabase_rest(
            "GET",
            "khata_transactions",
            user.token,
            params={"shop_id": f"eq.{user.id}", "order": "created_at.desc", "limit": "2000"},
        ),
        supabase_rest(
            "GET", "suppliers", user.token, params={"shop_id": f"eq.{user.id}", "order": "name.asc"}
        ),
        supabase_rest(
            "GET",
            "supplier_transactions",
            user.token,
            params={"shop_id": f"eq.{user.id}", "order": "created_at.desc", "limit": "2000"},
        ),
        supabase_rest(
            "GET",
            "expenses",
            user.token,
            params={"shop_id": f"eq.{user.id}", "order": "expense_date.desc", "limit": "2000"},
        ),
    )

    return {
        "shop": shops[0] if shops else None,
        "products": products,
        "customers": customers,
        "bills": bills,
        "khata_transactions": khata_transactions,
        "suppliers": suppliers,
        "supplier_transactions": supplier_transactions,
        "expenses": expenses,
    }
