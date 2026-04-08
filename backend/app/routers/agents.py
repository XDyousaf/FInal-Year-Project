# Agents CRUD stats and license expiry handling
from fastapi import APIRouter, HTTPException, Depends
from pymongo.database import Database
from pymongo.errors import ServerSelectionTimeoutError, PyMongoError
from datetime import date, datetime
from app.database import get_db, _doc_to_response, _next_id, doc_for_mongo
from app.schemas import AgentCreate, AgentOut, AgentUpdate
from typing import List

router = APIRouter()


# Convert database errors to HTTP responses
def _handle_db_error(e: Exception) -> None:
    if isinstance(e, ServerSelectionTimeoutError):
        raise HTTPException(
            status_code=503,
            detail="Database unavailable. Is MongoDB running? Start MongoDB and try again.",
        ) from e
    if isinstance(e, PyMongoError):
        raise HTTPException(status_code=503, detail=f"Database error: {str(e)}") from e
    raise HTTPException(status_code=500, detail=str(e)) from e


# Fill missing agent fields with defaults for AgentOut
def _normalize_agent_doc(doc: dict) -> dict:
    out = _doc_to_response(doc) if doc else {}
    if not out:
        return out
    aid = out.get("id")
    if aid is None:
        return out
    out.setdefault("agent_code", f"AGT{1100 + aid}" if isinstance(aid, int) else "AGT?")
    out.setdefault("full_name", "")
    out.setdefault("email", "")
    out.setdefault("is_active", True)
    out.setdefault("total_policies", 0)
    out.setdefault("total_premium", 0.0)
    if out.get("commission_rate") is None:
        out["commission_rate"] = 10.0
    # Ensure types for Pydantic
    if isinstance(out.get("total_policies"), float):
        out["total_policies"] = int(out["total_policies"])
    if not isinstance(out.get("total_premium"), (int, float)):
        out["total_premium"] = 0.0
    if not isinstance(out.get("commission_rate"), (int, float)):
        out["commission_rate"] = 10.0
    return out

# List agents and mark expired license as inactive

@router.get("/", response_model=List[AgentOut])
def list_agents(skip: int = 0, limit: int = 500, db: Database = Depends(get_db)):
    try:
        coll = db["agents"]
        today = date.today()

        agents_list = list(coll.find({}).sort("id", 1).skip(skip).limit(limit))
        expired_ids = []
        for a in agents_list:
            if a.get("is_active", True):
                expiry = a.get("license_expiry")
                if expiry is not None:
                    exp_date = None
                    if isinstance(expiry, datetime):
                        exp_date = expiry.date()
                    elif isinstance(expiry, date):
                        exp_date = expiry
                    else:
                        try:
                            exp_date = date.fromisoformat(str(expiry)[:10])
                        except (ValueError, TypeError):
                            exp_date = None
                    if exp_date is not None and exp_date < today:
                        expired_ids.append(a["id"])
                        a["is_active"] = False

        if expired_ids:
            coll.update_many({"id": {"$in": expired_ids}}, {"$set": {"is_active": False}})

        result = []
        for d in agents_list:
            try:
                normalized = _normalize_agent_doc(d)
                if normalized:
                    result.append(AgentOut(**normalized))
            except Exception as exc:
                # Log problematic doc then skip
                print(f"[agents] Skipping doc id={d.get('id')} due to error: {exc}")
                continue
        return result
    except HTTPException:
        raise
    except Exception as e:
        _handle_db_error(e)


@router.get("/stats/summary")
def agents_stats(db: Database = Depends(get_db)):
    try:
        agents = list(db["agents"].find({}))
    except HTTPException:
        raise
    except Exception as e:
        _handle_db_error(e)
    total = len(agents)
    active = sum(1 for a in agents if a.get("is_active", True))
    total_premium = sum(a.get("total_premium") or 0 for a in agents)
    total_policies = sum(a.get("total_policies") or 0 for a in agents)
    by_region = {}
    by_branch = {}
    for a in agents:
        if a.get("region"):
            by_region[a["region"]] = by_region.get(a["region"], 0) + 1
        if a.get("branch"):
            by_branch[a["branch"]] = by_branch.get(a["branch"], 0) + 1
    top_agents = sorted(agents, key=lambda a: a.get("total_premium") or 0, reverse=True)[:5]
    return {
        "total": total,
        "active": active,
        "total_premium_generated": round(total_premium, 2),
        "total_policies_sold": total_policies,
        "by_region": by_region,
        "by_branch": by_branch,
        "top_performers": [
            {
                "id": a["id"],
                "name": a.get("full_name", ""),
                "total_premium": round(a.get("total_premium") or 0, 2),
                "total_policies": a.get("total_policies") or 0,
            }
            for a in top_agents
        ],
    }


@router.get("/{agent_id}", response_model=AgentOut)
def get_agent(agent_id: int, db: Database = Depends(get_db)):
    a = db["agents"].find_one({"id": agent_id})
    if not a:
        raise HTTPException(status_code=404, detail="Agent not found")
    normalized = _normalize_agent_doc(a)
    return AgentOut(**normalized)


@router.post("/", response_model=AgentOut)
def create_agent(data: AgentCreate, db: Database = Depends(get_db)):
    try:
        coll = db["agents"]
        aid = _next_id(coll)
        raw_doc = {
            "id": aid,
            "agent_code": f"AGT{1100 + aid}",
            "is_active": True,
            "total_policies": 0,
            "total_premium": 0.0,
            "joined_date": date.today(),
            **data.dict(),
        }
        doc = doc_for_mongo(raw_doc)
        coll.insert_one(doc)
        return AgentOut(**_normalize_agent_doc(_doc_to_response(doc)))
    except HTTPException:
        raise
    except Exception as e:
        _handle_db_error(e)


@router.put("/{agent_id}", response_model=AgentOut)
def update_agent(agent_id: int, data: AgentUpdate, db: Database = Depends(get_db)):
    a = db["agents"].find_one({"id": agent_id})
    if not a:
        raise HTTPException(status_code=404, detail="Agent not found")
    payload = {k: v for k, v in data.dict().items() if v is not None}
    if not payload:
        return AgentOut(**_normalize_agent_doc(_doc_to_response(a)))
    payload = doc_for_mongo(payload)
    db["agents"].update_one({"id": agent_id}, {"$set": payload})
    updated = db["agents"].find_one({"id": agent_id})
    return AgentOut(**_normalize_agent_doc(_doc_to_response(updated)))


@router.delete("/{agent_id}")
def delete_agent(agent_id: int, db: Database = Depends(get_db)):
    r = db["agents"].delete_one({"id": agent_id})
    if r.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Agent not found")
    return {"id": agent_id, "deleted": True}