from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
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
    rpc_payload = {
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
    }
    if body.id:
        try:
            bill_id = await supabase_rpc(
                "create_bill_atomic",
                user.token,
                {**rpc_payload, "p_id": body.id},
            )
            return {"bill_id": bill_id}
        except HTTPException as exc:
            # Fallback if 6-arg create_bill_atomic SQL migration hasn't been applied yet
            err_text = str(exc.detail)
            if exc.status_code != 404 and "p_id" not in err_text:
                raise

    bill_id = await supabase_rpc("create_bill_atomic", user.token, rpc_payload)
    return {"bill_id": bill_id}


@router.delete("/{bill_id}")
async def cancel_bill(
    bill_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Cancel/void a bill, restoring deducted product stock and reversing added customer baki."""
    try:
        await supabase_rpc("cancel_bill_atomic", user.token, {"p_bill_id": bill_id})
        return {"cancelled": True, "bill_id": bill_id}
    except HTTPException as exc:
        # Fallback if cancel_bill_atomic RPC hasn't been applied to Supabase SQL Editor yet
        err_text = str(exc.detail)
        if exc.status_code != 404 and "cancel_bill_atomic" not in err_text:
            raise

    rows = await supabase_rest(
        "GET",
        "bills",
        user.token,
        params={
            "id": f"eq.{bill_id}",
            "shop_id": f"eq.{user.id}",
            "select": "*,bill_items(*)",
        },
    )
    if not rows:
        raise HTTPException(status_code=404, detail="Bill not found")

    bill = rows[0]
    items = bill.get("bill_items") or []

    # 1. Restore stock for each item
    for item in items:
        product_id = item.get("product_id")
        qty = float(item.get("qty") or 0)
        if not product_id or qty <= 0:
            continue
        prod_rows = await supabase_rest(
            "GET",
            "products",
            user.token,
            params={"id": f"eq.{product_id}", "shop_id": f"eq.{user.id}", "select": "id,stock_qty"},
        )
        if prod_rows:
            current_stock = float(prod_rows[0].get("stock_qty") or 0)
            await supabase_rest(
                "PATCH",
                "products",
                user.token,
                params={"id": f"eq.{product_id}", "shop_id": f"eq.{user.id}"},
                json_body={
                    "stock_qty": round(current_stock + qty, 3),
                    "updated_at": datetime.now(timezone.utc).isoformat(),
                },
            )

    # 2. Reverse customer Baki & remove khata transaction linked to this bill
    baki_amt = float(bill.get("baki_amount") or 0)
    cust_id = bill.get("customer_id")
    if baki_amt > 0 and cust_id:
        cust_rows = await supabase_rest(
            "GET",
            "customers",
            user.token,
            params={"id": f"eq.{cust_id}", "shop_id": f"eq.{user.id}", "select": "id,current_baki"},
        )
        if cust_rows:
            current_baki = float(cust_rows[0].get("current_baki") or 0)
            await supabase_rest(
                "PATCH",
                "customers",
                user.token,
                params={"id": f"eq.{cust_id}", "shop_id": f"eq.{user.id}"},
                json_body={"current_baki": max(0.0, round(current_baki - baki_amt, 2))},
            )
        await supabase_rest(
            "DELETE",
            "khata_transactions",
            user.token,
            params={"bill_id": f"eq.{bill_id}", "shop_id": f"eq.{user.id}"},
        )

    # 3. Delete the bill (cascades bill_items)
    await supabase_rest(
        "DELETE",
        "bills",
        user.token,
        params={"id": f"eq.{bill_id}", "shop_id": f"eq.{user.id}"},
    )
    return {"cancelled": True, "bill_id": bill_id}
