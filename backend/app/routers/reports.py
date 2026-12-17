import asyncio
from datetime import date, datetime, time, timedelta, timezone
from fastapi import APIRouter, Depends, Query
from ..auth import AuthenticatedUser, get_current_user
from ..supabase_client import supabase_rest

router = APIRouter(prefix="/api/reports", tags=["Reports"])
IST = timezone(timedelta(hours=5, minutes=30))


@router.get("/summary")
async def get_profit_loss_summary(
    period: str = Query(default="today", pattern="^(today|week|month)$"),
    user: AuthenticatedUser = Depends(get_current_user),
):
    now_ist = datetime.now(IST)
    today_dt = now_ist.date()
    if period == "today":
        cutoff_date = today_dt
    elif period == "week":
        cutoff_date = today_dt - timedelta(days=6)
    else:
        cutoff_date = today_dt.replace(day=1)

    cutoff_ist_iso = datetime.combine(cutoff_date, time.min, tzinfo=IST).isoformat()

    bills, expenses, products, customers = await asyncio.gather(
        supabase_rest(
            "GET",
            "bills",
            user.token,
            params={
                "shop_id": f"eq.{user.id}",
                "created_at": f"gte.{cutoff_ist_iso}",
                "order": "created_at.desc",
                "limit": "5000",
            },
        ),
        supabase_rest(
            "GET",
            "expenses",
            user.token,
            params={
                "shop_id": f"eq.{user.id}",
                "expense_date": f"gte.{cutoff_date.isoformat()}",
                "order": "expense_date.desc",
                "limit": "5000",
            },
        ),
        supabase_rest(
            "GET",
            "products",
            user.token,
            params={"shop_id": f"eq.{user.id}"},
        ),
        supabase_rest(
            "GET",
            "customers",
            user.token,
            params={"shop_id": f"eq.{user.id}"},
        ),
    )

    filtered_bills = [
        b
        for b in bills
        if datetime.fromisoformat(b["created_at"].replace("Z", "+00:00"))
        .astimezone(IST)
        .date()
        >= cutoff_date
    ]
    filtered_expenses = [
        e for e in expenses if date.fromisoformat(e["expense_date"]) >= cutoff_date
    ]

    total_sales = round(sum(float(b.get("total_amount") or 0) for b in filtered_bills), 2)
    cash_sales = round(sum(float(b.get("cash_paid") or 0) for b in filtered_bills), 2)
    upi_sales = round(sum(float(b.get("upi_paid") or 0) for b in filtered_bills), 2)
    baki_sales = round(sum(float(b.get("baki_amount") or 0) for b in filtered_bills), 2)
    gross_profit = round(sum(float(b.get("total_profit") or 0) for b in filtered_bills), 2)
    total_expenses = round(sum(float(e.get("amount") or 0) for e in filtered_expenses), 2)
    net_profit = round(gross_profit - total_expenses, 2)

    low_stock_count = sum(
        1
        for p in products
        if float(p.get("stock_qty") or 0)
        <= float(p.get("min_stock_alert") if p.get("min_stock_alert") is not None else 5)
    )
    expiry_cutoff = today_dt + timedelta(days=15)
    expiring_soon_count = sum(
        1
        for p in products
        if p.get("expiry_date") and date.fromisoformat(p["expiry_date"]) <= expiry_cutoff
    )
    total_market_baki = round(sum(float(c.get("current_baki") or 0) for c in customers), 2)

    return {
        "period": period,
        "bill_count": len(filtered_bills),
        "total_sales": total_sales,
        "cash_sales": cash_sales,
        "upi_sales": upi_sales,
        "baki_sales": baki_sales,
        "gross_profit": gross_profit,
        "total_expenses": total_expenses,
        "net_profit": net_profit,
        "low_stock_count": low_stock_count,
        "expiring_soon_count": expiring_soon_count,
        "total_market_baki": total_market_baki,
    }
