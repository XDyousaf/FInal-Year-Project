# Policies CRUD commission payment and agent stats
from datetime import datetime, timedelta
from fastapi import APIRouter, HTTPException, Depends
from pymongo.database import Database
from app.database import get_db, _doc_to_response, _next_id, doc_for_mongo
from app.schemas import PolicyCreate, PolicyOut, PolicyUpdate
from typing import List, Optional


# Create a pending commission payment when a policy is sold
def _create_commission_payment(
    db: Database,
    policy_id: int,
    customer_id: int,
    agent_id: int,
    premium_amount: float,
) -> None:
    agent = db["agents"].find_one({"id": agent_id})
    if not agent:
        return
    rate = float(agent.get("commission_rate") or 10)
    amount = round((premium_amount or 0) * (rate / 100), 2)
    if amount <= 0:
        return
    due_date = datetime.utcnow().date() + timedelta(days=30)
    coll = db["payments"]
    pid = _next_id(coll)
    doc = {
        "id": pid,
        "payment_ref": f"PAY{40000 + pid}",
        "policy_id": policy_id,
        "customer_id": customer_id,
        "amount": amount,
        "payment_type": "Commission",
        "method": "Bank Transfer",
        "status": "Pending",
        "due_date": datetime.combine(due_date, datetime.min.time()),
        "paid_date": None,
        "created_at": datetime.utcnow(),
    }
    coll.insert_one(doc)


# Update agent total policies and premium after policy change
def _update_agent_stats(db: Database, agent_id: Optional[int], delta_policies: int, delta_premium: float) -> None:
    if agent_id is None:
        return
    db["agents"].update_one(
        {"id": agent_id},
        {"$inc": {"total_policies": delta_policies, "total_premium": round(delta_premium, 2)}},
    )
    agent = db["agents"].find_one({"id": agent_id})
    if agent and ((agent.get("total_policies") or 0) < 0 or (agent.get("total_premium") or 0) < 0):
        db["agents"].update_one(
            {"id": agent_id},
            {"$set": {
                "total_policies": max(0, agent.get("total_policies") or 0),
                "total_premium": max(0.0, agent.get("total_premium") or 0),
            }},
        )


router = APIRouter()


# Collection routes before parameterised policy_id route

@router.get("/", response_model=List[PolicyOut])
def list_policies(
    skip: int = 0,
    limit: int = 500,
    status: Optional[str] = None,
    product_type: Optional[str] = None,
    customer_id: Optional[int] = None,
    agent_id: Optional[int] = None,
    db: Database = Depends(get_db),
):
    q = {}
    if status:
        q["status"] = status
    if product_type:
        q["product_type"] = product_type
    if customer_id is not None:
        q["customer_id"] = customer_id
    if agent_id is not None:
        q["agent_id"] = agent_id
    cursor = db["policies"].find(q).skip(skip).limit(limit)
    return [PolicyOut(**_doc_to_response(d)) for d in cursor]


@router.get("/stats/summary")
def policy_stats(db: Database = Depends(get_db)):
    # This route before policy_id so stats path is not parsed as id
    all_policies = list(db["policies"].find({}))
    total = len(all_policies)
    by_status: dict = {}
    by_product: dict = {}
    by_risk: dict = {}
    total_premium = 0.0
    for p in all_policies:
        by_status[p.get("status", "Unknown")] = by_status.get(p.get("status", "Unknown"), 0) + 1
        by_product[p.get("product_type", "Unknown")] = by_product.get(p.get("product_type", "Unknown"), 0) + 1
        by_risk[p.get("risk_level", "Unknown")] = by_risk.get(p.get("risk_level", "Unknown"), 0) + 1
        total_premium += p.get("premium_amount") or 0
    return {
        "total": total,
        "by_status": by_status,
        "by_product": by_product,
        "by_risk_level": by_risk,
        "total_premium": round(total_premium, 2),
    }


@router.post("/", response_model=PolicyOut)
def create_policy(data: PolicyCreate, db: Database = Depends(get_db)):
    customer = db["customers"].find_one({"id": data.customer_id})
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")
    kyc_done = customer.get("kyc_done") is True
    kyc_status = (customer.get("kyc_status") or "Pending").strip()
    if not kyc_done or kyc_status != "Verified":
        raise HTTPException(
            status_code=400,
            detail="Policy cannot be created: customer KYC is not complete. Complete and verify KYC for this customer in Customers first.",
        )
    coll = db["policies"]
    pid = _next_id(coll)
    raw_doc = {
        "id": pid,
        "policy_number": f"POL{20100 + pid}",
        **data.dict(),
        "status": "Active",
        "created_at": datetime.utcnow(),
    }
    doc = doc_for_mongo(raw_doc)
    coll.insert_one(doc)
    if data.agent_id is not None:
        _update_agent_stats(db, data.agent_id, 1, data.premium_amount or 0)
        _create_commission_payment(db, pid, data.customer_id, data.agent_id, data.premium_amount or 0)
    return PolicyOut(**_doc_to_response(doc))


# Item level routes with policy_id after collection routes

@router.get("/{policy_id}", response_model=PolicyOut)
def get_policy(policy_id: int, db: Database = Depends(get_db)):
    p = db["policies"].find_one({"id": policy_id})
    if not p:
        raise HTTPException(status_code=404, detail="Policy not found")
    return PolicyOut(**_doc_to_response(p))


@router.put("/{policy_id}", response_model=PolicyOut)
def update_policy(policy_id: int, data: PolicyUpdate, db: Database = Depends(get_db)):
    p = db["policies"].find_one({"id": policy_id})
    if not p:
        raise HTTPException(status_code=404, detail="Policy not found")
    old_agent_id = p.get("agent_id")
    old_premium = p.get("premium_amount") or 0
    payload = {k: v for k, v in data.dict().items() if v is not None}
    if not payload:
        return PolicyOut(**_doc_to_response(p))
    payload = doc_for_mongo(payload)
    db["policies"].update_one({"id": policy_id}, {"$set": payload})
    updated = db["policies"].find_one({"id": policy_id})
    new_agent_id = updated.get("agent_id")
    new_premium = updated.get("premium_amount") or 0
    if old_agent_id != new_agent_id:
        if old_agent_id is not None:
            _update_agent_stats(db, old_agent_id, -1, -old_premium)
        if new_agent_id is not None:
            _update_agent_stats(db, new_agent_id, 1, new_premium)
    elif old_agent_id is not None and new_premium != old_premium:
        _update_agent_stats(db, old_agent_id, 0, new_premium - old_premium)
    return PolicyOut(**_doc_to_response(updated))


@router.delete("/{policy_id}")
def delete_policy(policy_id: int, db: Database = Depends(get_db)):
    p = db["policies"].find_one({"id": policy_id})
    if not p:
        raise HTTPException(status_code=404, detail="Policy not found")
    agent_id = p.get("agent_id")
    premium = p.get("premium_amount") or 0
    r = db["policies"].delete_one({"id": policy_id})
    if r.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Policy not found")
    if agent_id is not None:
        _update_agent_stats(db, agent_id, -1, -premium)
    return {"id": policy_id, "deleted": True}