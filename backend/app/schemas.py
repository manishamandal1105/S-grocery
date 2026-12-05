from typing import Literal
from pydantic import BaseModel, Field


class ShopProfileUpsert(BaseModel):
    shop_name: str = Field(..., min_length=1, max_length=120)
    owner_name: str = Field(..., min_length=1, max_length=120)
    phone: str | None = Field(default="", max_length=20)
    upi_id: str | None = Field(default="", max_length=120)
    image_url: str | None = Field(default=None, max_length=1000)
    language: Literal["en", "bn", "banglish"] = "en"


class ProductUpsert(BaseModel):
    id: str | None = None
    name: str = Field(..., min_length=1, max_length=160)
    barcode: str | None = Field(default=None, max_length=80)
    image_url: str | None = Field(default=None, max_length=1000)
    unit: Literal["kg", "g", "L", "ml", "pcs", "pkt"] = "pcs"
    buying_price: float = Field(default=0, ge=0)
    selling_price: float = Field(..., ge=0)
    stock_qty: float = Field(default=0, ge=0)
    min_stock_alert: float = Field(default=5, ge=0)
    expiry_date: str | None = None


class CustomerUpsert(BaseModel):
    id: str | None = None
    name: str = Field(..., min_length=1, max_length=120)
    phone: str = Field(..., min_length=6, max_length=20)
    address: str | None = Field(default="", max_length=200)
    current_baki: float = Field(default=0, ge=0)
    last_baki_date: str | None = None


class KhataEntryCreate(BaseModel):
    customer_id: str
    type: Literal["DIYECHI", "PEYECHI"]
    amount: float = Field(..., gt=0)
    note: str | None = Field(default=None, max_length=250)


class BillItemInput(BaseModel):
    product_id: str
    qty: float = Field(..., gt=0)
    unit_price: float | None = Field(default=None, ge=0)


class BillCreate(BaseModel):
    customer_id: str | None = None
    cash_paid: float = Field(default=0, ge=0)
    upi_paid: float = Field(default=0, ge=0)
    baki_amount: float = Field(default=0, ge=0)
    items: list[BillItemInput] = Field(..., min_length=1)


class SupplierUpsert(BaseModel):
    id: str | None = None
    name: str = Field(..., min_length=1, max_length=160)
    phone: str | None = Field(default="", max_length=20)
    pending_payable: float = Field(default=0, ge=0)


class SupplierEntryCreate(BaseModel):
    supplier_id: str
    type: Literal["PURCHASE", "PAID"]
    amount: float = Field(..., gt=0)
    note: str | None = Field(default=None, max_length=250)


class ExpenseCreate(BaseModel):
    id: str | None = None
    title: str = Field(..., min_length=1, max_length=200)
    amount: float = Field(..., gt=0)
    expense_date: str | None = None
