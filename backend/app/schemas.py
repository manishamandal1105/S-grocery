import re
from typing import Literal
from pydantic import BaseModel, Field, field_validator, model_validator

INDIAN_MOBILE_RE = re.compile(r"^[6-9]\d{9}$")


def _clean_indian_phone(raw: str | None, *, required: bool = False) -> str:
    val = (raw or "").strip()
    if not val:
        if required:
            raise ValueError("Mobile number is required")
        return ""
    digits = re.sub(r"\D", "", val)
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    if not INDIAN_MOBILE_RE.match(digits):
        raise ValueError("Enter a valid 10-digit Indian mobile number starting with 6-9")
    return digits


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
    selling_price: float = Field(..., gt=0)
    stock_qty: float = Field(default=0)
    min_stock_alert: float = Field(default=5, ge=0)
    expiry_date: str | None = None


class CustomerUpsert(BaseModel):
    id: str | None = None
    name: str = Field(..., min_length=1, max_length=120)
    phone: str = Field(..., min_length=10, max_length=20)
    address: str | None = Field(default="", max_length=200)
    current_baki: float = Field(default=0, ge=0)
    last_baki_date: str | None = None

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: str) -> str:
        return _clean_indian_phone(v, required=True)


class CustomerUpdate(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    phone: str = Field(..., min_length=10, max_length=20)
    address: str | None = Field(default="", max_length=200)

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: str) -> str:
        return _clean_indian_phone(v, required=True)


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
    id: str | None = None
    customer_id: str | None = None
    cash_paid: float = Field(default=0, ge=0)
    upi_paid: float = Field(default=0, ge=0)
    baki_amount: float = Field(default=0, ge=0)
    items: list[BillItemInput] = Field(..., min_length=1)

    @model_validator(mode="after")
    def validate_payment_and_customer(self):
        if self.baki_amount > 0 and not self.customer_id:
            raise ValueError("Customer is required when baki_amount is greater than zero")
        if all(item.unit_price is not None for item in self.items):
            items_total = round(
                sum(round(item.qty * float(item.unit_price), 2) for item in self.items),
                2,
            )
            pay_total = round(self.cash_paid + self.upi_paid + self.baki_amount, 2)
            if abs(pay_total - items_total) > 0.01:
                raise ValueError(
                    f"Payment sum ({pay_total:.2f}) must equal items total ({items_total:.2f})"
                )
        return self


class SupplierUpsert(BaseModel):
    id: str | None = None
    name: str = Field(..., min_length=1, max_length=160)
    phone: str | None = Field(default="", max_length=20)
    pending_payable: float = Field(default=0, ge=0)

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: str | None) -> str:
        return _clean_indian_phone(v, required=False)


class SupplierUpdate(BaseModel):
    name: str = Field(..., min_length=1, max_length=160)
    phone: str | None = Field(default="", max_length=20)

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: str | None) -> str:
        return _clean_indian_phone(v, required=False)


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
