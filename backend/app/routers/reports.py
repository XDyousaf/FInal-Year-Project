# Dashboard report aggregated from all collections
from datetime import datetime, timedelta
from fastapi import APIRouter, Depends
from pymongo.database import Database
from app.database import get_db
from typing import Dict, Any

router = APIRouter()

INCOME_TYPES = ("Premium", "Other Income")
EXPENSE_TYPES = ("Claim Settlement", "Expense", "Commission")


# Aggregate stats for dashboard from all collections
@router.get("/dashboard")
def dashboard_stats(db: Database = Depends(get_db)) -> Dict[str, Any]:
    policies = list(db["policies"].find({}))
    claims = list(db["claims"].find({}))
    payments = list(db["payments"].find({}))
    customers = list(db["customers"].find({}))
    agents = list(db["agents"].find({}))
    leads = list(db["leads"].find({}))

    active_policies = [p for p in policies if p.get("status") == "Active"]
    open_claims = [c for c in claims if c.get("status") in ("Submitted", "Under Review")]
    settled_claims = [c for c in claims if c.get("status") == "Settled"]

    total_income = sum(float(p.get("amount") or 0) for p in payments if p.get("status") == "Completed" and p.get("payment_type") in INCOME_TYPES)
    total_expense = sum(float(p.get("amount") or 0) for p in payments if p.get("status") == "Completed" and p.get("payment_type") in EXPENSE_TYPES)
    total_collected = total_income
    total_pending = sum(float(p.get("amount") or 0) for p in payments if p.get("status") in ("Pending", "Overdue") and p.get("payment_type") in INCOME_TYPES)
    total_commission = sum((p.get("premium_amount") or 0) * 0.10 for p in active_policies)
    claims_paid = sum(float(p.get("amount") or 0) for p in payments if p.get("status") == "Completed" and p.get("payment_type") == "Claim Settlement")
    loss_ratio = round(claims_paid / total_collected * 100, 1) if total_collected > 0 else 0.0

    income_by_type = {}
    for p in payments:
        if p.get("status") == "Completed" and p.get("payment_type") in INCOME_TYPES:
            t = p.get("payment_type") or "Other"
            income_by_type[t] = income_by_type.get(t, 0) + float(p.get("amount") or 0)
    expense_by_type = {}
    for p in payments:
        if p.get("status") == "Completed" and p.get("payment_type") in EXPENSE_TYPES:
            t = p.get("payment_type") or "Other"
            expense_by_type[t] = expense_by_type.get(t, 0) + float(p.get("amount") or 0)

    by_product = {}
    for p in policies:
        by_product[p["product_type"]] = by_product.get(p["product_type"], 0) + 1

    by_risk = {}
    for p in active_policies:
        by_risk[p["risk_level"]] = by_risk.get(p["risk_level"], 0) + 1

    claims_by_status = {}
    for c in claims:
        claims_by_status[c["status"]] = claims_by_status.get(c["status"], 0) + 1

    recent_claims = sorted(claims, key=lambda c: c.get("created_at") or "", reverse=True)[:5]
    recent_claims_out = [
        {
            "id": c["id"],
            "claim_number": c["claim_number"],
            "status": c["status"],
            "claimed_amount": c.get("claimed_amount"),
            "severity": c.get("severity"),
        }
        for c in recent_claims
    ]

    monthly = {}
    for p in payments:
        if p.get("status") == "Completed" and p.get("payment_type") in INCOME_TYPES and p.get("paid_date"):
            pd = p["paid_date"]
            key = pd.strftime("%b") if hasattr(pd, "strftime") else str(pd)[:3]
            monthly[key] = monthly.get(key, 0) + float(p.get("amount") or 0)

    top_products = [
        {"name": k, "count": v}
        for k, v in sorted(by_product.items(), key=lambda x: x[1], reverse=True)[:5]
    ]

    try:
        today = datetime.utcnow().date()
    except Exception:
        today = datetime.utcnow()
    if hasattr(today, "date"):
        today = today.date()
    expiry_cutoff = today + timedelta(days=30)
    policies_expiring_soon = 0
    for p in policies:
        ed = p.get("end_date")
        if not ed:
            continue
        end = ed.date() if hasattr(ed, "date") else (datetime.strptime(str(ed)[:10], "%Y-%m-%d").date() if isinstance(ed, str) else ed)
        if not hasattr(end, "year"):
            continue
        if today <= end <= expiry_cutoff:
            policies_expiring_soon += 1
    leads_to_follow_up = sum(1 for l in leads if l.get("status") in ("new", "contacted"))
    claims_awaiting_approval = claims_by_status.get("Under Review", 0)
    overdue_payments = [x for x in payments if x.get("status") in ("Overdue", "Pending") and x.get("due_date")]
    overdue_count = 0
    overdue_amount = 0.0
    for pay in overdue_payments:
        due = pay.get("due_date")
        if not due:
            continue
        due_d = due.date() if hasattr(due, "date") else (datetime.strptime(str(due)[:10], "%Y-%m-%d").date() if isinstance(due, str) else due)
        if not hasattr(due_d, "year") or due_d >= today:
            continue
        overdue_count += 1
        overdue_amount += pay.get("amount") or 0

    return {
        "total_policies": len(policies),
        "active_policies": len(active_policies),
        "total_customers": len(customers),
        "total_agents": len(agents),
        "open_claims": len(open_claims),
        "total_premium_collected": round(total_collected, 2),
        "total_income": round(total_income, 2),
        "total_expense": round(total_expense, 2),
        "total_pending_payments": round(total_pending, 2),
        "total_commission_due": round(total_commission, 2),
        "claims_paid": round(claims_paid, 2),
        "loss_ratio": loss_ratio,
        "policy_renewal_rate": round(100 * len(active_policies) / len(policies), 1) if policies else 0.0,
        "top_products": top_products,
        "monthly_premium": [{"month": k, "amount": round(v, 2)} for k, v in sorted(monthly.items())],
        "finance_income_by_type": [{"type": k, "amount": round(v, 2)} for k, v in income_by_type.items()],
        "finance_expense_by_type": [{"type": k, "amount": round(v, 2)} for k, v in expense_by_type.items()],
        "claims_by_status": claims_by_status,
        "recent_claims": recent_claims_out,
        "by_risk_level": by_risk,
        "fraud_flagged": sum(1 for c in claims if c.get("fraud_flag")),
        "leads_to_follow_up": leads_to_follow_up,
        "policies_expiring_soon": policies_expiring_soon,
        "claims_awaiting_approval": claims_awaiting_approval,
        "overdue_payments_count": overdue_count,
        "overdue_payments_amount": round(overdue_amount, 2),
    }
