# Leads CRUD assign status and stats
from datetime import datetime
from fastapi import APIRouter, HTTPException, Depends
from pymongo.database import Database
from pydantic import BaseModel
from app.database import get_db, _doc_to_response, _next_id
from app.schemas import LeadCreate, LeadOut, LeadUpdate, LEAD_STATUSES, LEAD_SOURCES
from typing import List, Optional


class LeadAssignBody(BaseModel):
    assigned_agent_id: Optional[int] = None

router = APIRouter()

# Default status and source for lead response
def _normalize_lead(doc: dict) -> dict:
    out = _doc_to_response(doc)
    if not out:
        return out
    if out.get("status") is None or out.get("status") not in LEAD_STATUSES:
        out["status"] = "new"
    if out.get("source") is None or out.get("source") not in LEAD_SOURCES:
        out["source"] = "web_form"
    return out


@router.get("/", response_model=List[LeadOut])
def list_leads(
    skip: int = 0,
    limit: int = 500,
    status: Optional[str] = None,
    source: Optional[str] = None,
    assigned_agent_id: Optional[int] = None,
    db: Database = Depends(get_db),
):
    q = {}
    if status:
        q["status"] = status
    if source:
        q["source"] = source
    if assigned_agent_id is not None:
        q["assigned_agent_id"] = assigned_agent_id
    cursor = db["leads"].find(q).sort("id", 1).skip(skip).limit(limit)
    return [LeadOut(**_normalize_lead(d)) for d in cursor]


@router.get("/stats/summary")
def lead_stats(db: Database = Depends(get_db)):
    all_leads = list(db["leads"].find({}))
    total = len(all_leads)
    status_dist = {}
    source_dist = {}
    for L in all_leads:
        s = L.get("status") or "new"
        status_dist[s] = status_dist.get(s, 0) + 1
        src = L.get("source") or "web_form"
        source_dist[src] = source_dist.get(src, 0) + 1
    return {
        "total": total,
        "status_distribution": status_dist,
        "source_distribution": source_dist,
    }


@router.get("/{lead_id}", response_model=LeadOut)
def get_lead(lead_id: int, db: Database = Depends(get_db)):
    L = db["leads"].find_one({"id": lead_id})
    if not L:
        raise HTTPException(status_code=404, detail="Lead not found")
    return LeadOut(**_normalize_lead(L))


@router.post("/", response_model=LeadOut)
def create_lead(data: LeadCreate, db: Database = Depends(get_db)):
    coll = db["leads"]
    lid = _next_id(coll)
    doc = {
        "id": lid,
        "lead_no": f"LEAD{1000 + lid}",
        "source": data.source if data.source in LEAD_SOURCES else "web_form",
        "full_name": data.full_name,
        "email": data.email,
        "phone": data.phone,
        "company": data.company,
        "notes": data.notes,
        "status": "new",
        "assigned_agent_id": None,
        "created_at": datetime.utcnow(),
    }
    coll.insert_one(doc)
    return LeadOut(**_normalize_lead(doc))


@router.put("/{lead_id}", response_model=LeadOut)
def update_lead(lead_id: int, data: LeadUpdate, db: Database = Depends(get_db)):
    L = db["leads"].find_one({"id": lead_id})
    if not L:
        raise HTTPException(status_code=404, detail="Lead not found")
    payload = {k: v for k, v in data.dict().items() if v is not None}
    if data.status is not None and data.status not in LEAD_STATUSES:
        payload["status"] = "new"
    if not payload:
        return LeadOut(**_normalize_lead(L))
    db["leads"].update_one({"id": lead_id}, {"$set": payload})
    updated = db["leads"].find_one({"id": lead_id})
    return LeadOut(**_normalize_lead(updated))


@router.put("/{lead_id}/assign")
def assign_lead(lead_id: int, body: LeadAssignBody, db: Database = Depends(get_db)):
    L = db["leads"].find_one({"id": lead_id})
    if not L:
        raise HTTPException(status_code=404, detail="Lead not found")
    db["leads"].update_one({"id": lead_id}, {"$set": {"assigned_agent_id": body.assigned_agent_id}})
    return {"id": lead_id, "assigned_agent_id": body.assigned_agent_id}


@router.put("/{lead_id}/status")
def set_lead_status(lead_id: int, status: str, db: Database = Depends(get_db)):
    if status not in LEAD_STATUSES:
        raise HTTPException(status_code=400, detail=f"Status must be one of: {LEAD_STATUSES}")
    r = db["leads"].update_one({"id": lead_id}, {"$set": {"status": status}})
    if r.matched_count == 0:
        raise HTTPException(status_code=404, detail="Lead not found")
    return {"id": lead_id, "status": status}


@router.delete("/{lead_id}")
def delete_lead(lead_id: int, db: Database = Depends(get_db)):
    r = db["leads"].delete_one({"id": lead_id})
    if r.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Lead not found")
    return {"id": lead_id, "deleted": True}
