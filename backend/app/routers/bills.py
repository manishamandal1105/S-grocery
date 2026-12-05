from fastapi import APIRouter, Depends
from ..auth import AuthenticatedUser, get_current_user
from ..schemas import BillCreate
from ..supabase_client import supabase_rest, supabase_rpc

router = APIRouter(prefix="/api/bills", tags=["Billing"])


@router.get("")
async def list_bills(user: AuthenticatedUser = Depends(get_current_user)):
    return await supabase_rest(
        "GET",
        "bills",
        user.token,
        params={
            "shop_id": f"eq.{user.id}",
            "select": "*,bill_items(*)",
            "order": "created_at.desc",
            "limit": "300",
        },
    )


@router.post("")
async def create_bill(
    body: BillCreate,
    user: AuthenticatedUser = Depends(get_current_user),
):
    bill_id = await supabase_rpc(
        "create_bill_atomic",
        user.token,
        {
            "p_customer_id": body.customer_id,
            "p_cash_paid": round(body.cash_paid, 2),
            "p_upi_paid": round(body.upi_paid, 2),
            "p_baki_amount": round(body.baki_amount, 2),
            "p_items": [
                {
                    "product_id": item.product_id,
                    "qty": round(item.qty, 3),
                    "unit_price": round(item.unit_price, 2)
                    if item.unit_price is not None
                    else None,
                }
                for item in body.items
            ],
        },
    )
    return {"bill_id": bill_id}
