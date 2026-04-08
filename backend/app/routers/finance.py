# Finance router for payments and summary
from datetime import datetime, date
from fastapi import APIRouter, HTTPException, Depends
from pymongo.database import Database
from app.database import get_db, _doc_to_response, _next_id, doc_for_mongo
from app.schemas import PaymentOut, PaymentCreate, PaymentUpdate
from typing import List

router = APIRouter()

# List payments with optional filters

@router.get("/payments", response_model=List[PaymentOut])
def list_payments(skip: int = 0, limit: int = 500, db: Database = Depends(get_db)):
    cursor = db["payments"].find({}).sort("id", 1).skip(skip).limit(limit)
    return [PaymentOut(**_doc_to_response(d)) for d in cursor]


@router.post("/payments", response_model=PaymentOut)
def create_payment(data: PaymentCreate, db: Database = Depends(get_db)):
    coll = db["payments"]
    pid = _next_id(coll)
    raw = {
        "id": pid,
        "payment_ref": f"PAY{40000 + pid}",
        "policy_id": data.policy_id,
        "customer_id": data.customer_id,
        "amount": data.amount,
        "payment_type": data.payment_type,
        "method": data.method,
        "status": data.status,
        "due_date": data.due_date,
        "paid_date": data.paid_date,
        "created_at": datetime.utcnow(),
    }
    doc = doc_for_mongo(raw)
    coll.insert_one(doc)
    return PaymentOut(**_doc_to_response(doc))


@router.put("/payments/{payment_id}", response_model=PaymentOut)
def update_payment(payment_id: int, data: PaymentUpdate, db: Database = Depends(get_db)):
    p = db["payments"].find_one({"id": payment_id})
    if not p:
        raise HTTPException(status_code=404, detail="Payment not found")
    payload = {k: v for k, v in data.dict().items() if v is not None}
    if not payload:
        return PaymentOut(**_doc_to_response(p))
    # Serialize dates for MongoDB
    payload = doc_for_mongo(payload)
    db["payments"].update_one({"id": payment_id}, {"$set": payload})
    updated = db["payments"].find_one({"id": payment_id})
    return PaymentOut(**_doc_to_response(updated))


@router.delete("/payments/{payment_id}")
def delete_payment(payment_id: int, db: Database = Depends(get_db)):
    r = db["payments"].delete_one({"id": payment_id})
    if r.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Payment not found")
    return {"id": payment_id, "deleted": True}


INCOME_TYPES = ("Premium", "Other Income")
EXPENSE_TYPES = ("Claim Settlement", "Expense", "Commission")

# Summary from payments and active policies for finance dashboard


@router.get("/summary")
def finance_summary(db: Database = Depends(get_db)):
    payments = list(db["payments"].find({}))
    policies = list(db["policies"].find({"status": "Active"}))

    def _amt(p: dict) -> float:
        return float(p.get("amount") or 0)

    total_premium = sum(float(p.get("premium_amount") or 0) for p in policies)
    total_income = sum(_amt(p) for p in payments if p.get("status") == "Completed" and p.get("payment_type") in INCOME_TYPES)
    total_expense = sum(_amt(p) for p in payments if p.get("status") == "Completed" and p.get("payment_type") in EXPENSE_TYPES)
    total_collected = total_income
    total_pending = sum(_amt(p) for p in payments if p.get("status") in ("Pending", "Overdue") and p.get("payment_type") in INCOME_TYPES)
    total_claims_paid = sum(_amt(p) for p in payments if p.get("status") == "Completed" and p.get("payment_type") == "Claim Settlement")
    total_commission = sum(float(p.get("premium_amount") or 0) * 0.10 for p in policies)
    loss_ratio = (total_claims_paid / total_income * 100) if total_income > 0 else 0.0

    by_method = {}
    monthly_raw = {}
    for p in payments:
        if p.get("status") != "Completed" or p.get("payment_type") not in INCOME_TYPES:
            continue
        method_key = p.get("method") or "Other"
        by_method[method_key] = by_method.get(method_key, 0.0) + _amt(p)
        pd = p.get("paid_date")
        if not pd:
            continue
        if hasattr(pd, "year") and hasattr(pd, "month"):
            key = (pd.year, pd.month)
        else:
            s = str(pd)[:10]
            try:
                key = (int(s[:4]), int(s[5:7]))
            except (ValueError, IndexError):
                continue
        monthly_raw[key] = monthly_raw.get(key, 0.0) + _amt(p)

    monthly_collections = {}
    for (y, m), v in sorted(monthly_raw.items()):
        monthly_collections[datetime(y, m, 1).strftime("%b %Y")] = round(v, 2)

    return {
        "total_premium_due": round(total_premium, 2),
        "total_collected": round(total_collected, 2),
        "total_income": round(total_income, 2),
        "total_expense": round(total_expense, 2),
        "total_pending": round(total_pending, 2),
        "total_claims_paid": round(total_claims_paid, 2),
        "total_commission": round(total_commission, 2),
        "loss_ratio_pct": round(loss_ratio, 2),
        "collection_rate_pct": round(total_collected / (total_collected + total_pending) * 100, 2) if (total_collected + total_pending) > 0 else 0,
        "by_payment_method": {k: round(v, 2) for k, v in by_method.items()},
        "monthly_collections": monthly_collections,
    }
