# Claims CRUD documents approval and fraud scoring
import uuid
from pathlib import Path

from fastapi import APIRouter, HTTPException, Depends, UploadFile, File, Form
from pymongo.database import Database
from datetime import date, datetime
from pydantic import ValidationError
from app.database import get_db, _doc_to_response, _next_id, doc_for_mongo
from app.schemas import ClaimCreate, ClaimOut, ClaimUpdate, ApproveClaimBody
from typing import List, Optional
import logging

logger = logging.getLogger(__name__)

router = APIRouter()

# Claim document uploads go under backend public claims folder
PUBLIC_DIR = Path(__file__).resolve().parent.parent.parent / "public"
CLAIMS_DOCUMENTS_DIR = PUBLIC_DIR / "claims"
ALLOWED_CLAIM_EXTENSIONS = {".pdf", ".jpeg", ".jpg", ".png", ".doc", ".docx"}
MAX_CLAIM_FILE_SIZE = 10 * 1024 * 1024  # 10 MB per file
DOCUMENT_TYPES = [
    "claim_form", "police_report", "medical_reports", "repair_estimates",
    "photos_or_videos", "id_and_bank_details", "other",
]


# Normalize date for claim response
def _ensure_date(val):
    if val is None:
        return date.today()
    if isinstance(val, datetime):
        return val.date()
    if isinstance(val, date):
        return val
    if isinstance(val, str):
        try:
            return date.fromisoformat(val[:10])
        except ValueError:
            return date.today()
    return date.today()


# Threshold above which claim is flagged as suspected fraud
FRAUD_FLAG_THRESHOLD = 0.40

# High risk keywords stronger weight
SUSPICIOUS_KEYWORDS_HIGH = ["no witness", "no police", "no report", "settle quickly", "cash only", "no receipt"]
# Medium risk keywords
SUSPICIOUS_KEYWORDS_MED = ["cash", "alone", "urgent", "lost", "stolen", "private", "friend", "family", "quick settlement"]


# Rule based fraud score and list of reasons
def compute_fraud_score(data: dict, db: Database, exclude_claim_id: Optional[int] = None) -> tuple[float, list[str]]:
    score = 0.0
    reasons = []

    claimed = float(data.get("claimed_amount") or 0)
    severity = (data.get("severity") or "").lower()
    claim_type = (data.get("claim_type") or "").lower()
    customer_id = data.get("customer_id")
    policy_id = data.get("policy_id")
    incident_date = data.get("incident_date")
    reported_date = data.get("reported_date")
    description = (data.get("description") or "").strip()
    desc_lower = description.lower()

    # Very high claimed amount
    if claimed > 500_000:
        score += 0.45
        reasons.append("Extremely high claimed amount (>500,000 ETB)")
    elif claimed > 200_000:
        score += 0.28
        reasons.append("Very high claimed amount (>200,000 ETB)")
    elif claimed > 100_000:
        score += 0.15
        reasons.append("High claimed amount (>100,000 ETB)")
    elif claimed > 50_000:
        score += 0.05
        reasons.append("Moderate high claimed amount (>50,000 ETB)")

    # Severity and amount mismatch
    if "slight" in severity and claimed > 50_000:
        score += 0.30
        reasons.append("Slight injury severity but high claimed amount")
    if ("fatal" in severity or "serious" in severity) and claimed < 5_000:
        score += 0.18
        reasons.append("Severe injury but suspiciously low claimed amount")
    if ("fatal" in severity or "serious" in severity) and 5_000 <= claimed < 10_000:
        score += 0.08
        reasons.append("Severe injury with relatively low claimed amount")

    # Repeat claims from same customer
    if customer_id is not None:
        q_prior = {"customer_id": customer_id}
        if exclude_claim_id is not None:
            q_prior["id"] = {"$ne": exclude_claim_id}
        prior_claims = db["claims"].count_documents(q_prior)
        if prior_claims >= 5:
            score += 0.32
            reasons.append(f"Customer has {prior_claims} prior claims (high repeat claimant)")
        elif prior_claims >= 3:
            score += 0.18
            reasons.append(f"Customer has {prior_claims} prior claims")
        elif prior_claims >= 2:
            score += 0.10
            reasons.append(f"Customer has {prior_claims} prior claims")
        elif prior_claims >= 1:
            score += 0.05
            reasons.append(f"Customer has {prior_claims} prior claim(s)")

    # Multiple open claims from same customer
    if customer_id is not None:
        q_open = {"customer_id": customer_id, "status": {"$in": ["Submitted", "Under Review"]}}
        if exclude_claim_id is not None:
            q_open["id"] = {"$ne": exclude_claim_id}
        open_count = db["claims"].count_documents(q_open)
        if open_count >= 2:
            score += 0.12
            reasons.append(f"Customer has {open_count} other open claims")
        elif open_count >= 1:
            score += 0.05
            reasons.append("Customer has another open claim")

    # Suspiciously round number
    if claimed > 10_000 and claimed % 10_000 == 0:
        score += 0.10
        reasons.append("Claimed amount is a suspiciously round number")
    elif claimed > 1_000 and claimed % 1_000 == 0:
        score += 0.05
        reasons.append("Claimed amount is a round number")

    # Amount just under round number
    if claimed > 5_000:
        for round_val in (100_000, 50_000, 10_000, 5_000):
            if round_val - 1_000 <= claimed < round_val and claimed % 1_000 >= 400:
                score += 0.06
                reasons.append("Claimed amount just under round number")
                break

    # Very short or vague description for claim
    if len(description) < 20 and claimed > 10_000:
        score += 0.10
        reasons.append("Very short description for a substantial claim")
    elif len(description) < 50 and claimed > 50_000:
        score += 0.05
        reasons.append("Brief description for high claimed amount")

    # Incident reported very late
    inc_date = None
    if incident_date:
        if isinstance(incident_date, datetime):
            inc_date = incident_date.date()
        elif isinstance(incident_date, str):
            try:
                inc_date = date.fromisoformat(incident_date[:10])
            except ValueError:
                inc_date = None
        elif isinstance(incident_date, date):
            inc_date = incident_date

    rep_date = None
    if reported_date:
        if isinstance(reported_date, datetime):
            rep_date = reported_date.date()
        elif isinstance(reported_date, str):
            try:
                rep_date = date.fromisoformat(reported_date[:10])
            except ValueError:
                rep_date = None
        elif isinstance(reported_date, date):
            rep_date = reported_date

    if inc_date is not None:
        if rep_date is not None and rep_date >= inc_date:
            days_late = (rep_date - inc_date).days
        else:
            days_late = (date.today() - inc_date).days
        if days_late > 180:
            score += 0.32
            reasons.append(f"Incident reported {days_late} days after it occurred (>180 days)")
        elif days_late > 90:
            score += 0.22
            reasons.append(f"Incident reported {days_late} days after it occurred (>90 days)")
        elif days_late > 30:
            score += 0.12
            reasons.append(f"Incident reported {days_late} days after it occurred (>30 days)")
        elif days_late > 14:
            score += 0.05
            reasons.append(f"Incident reported {days_late} days after it occurred (>14 days)")

    # Suspicious keywords two tiers
    matched_high = [kw for kw in SUSPICIOUS_KEYWORDS_HIGH if kw in desc_lower]
    matched_med = [kw for kw in SUSPICIOUS_KEYWORDS_MED if kw in desc_lower]
    total_matched = len(matched_high) + len(set(matched_med) - set(matched_high))
    if len(matched_high) >= 1 and total_matched >= 2:
        score += 0.25
        reasons.append(f"Description contains high risk keywords: {', '.join(matched_high[:3])}")
    elif len(matched_high) >= 1:
        score += 0.15
        reasons.append(f"Description contains high risk keyword: '{matched_high[0]}'")
    elif total_matched >= 2:
        score += 0.20
        reasons.append(f"Description contains suspicious keywords")
    elif total_matched == 1:
        score += 0.08
        reasons.append("Description contains suspicious keyword")

    # Hit and run with no severity
    if "hit and run" in claim_type and not severity:
        score += 0.15
        reasons.append("Hit and run claim with no severity specified")

    # Claim soon after policy start
    if policy_id and inc_date:
        policy = db["policies"].find_one({"id": policy_id})
        if policy:
            start = policy.get("start_date")
            if start:
                if isinstance(start, datetime):
                    start = start.date()
                elif isinstance(start, str):
                    try:
                        start = date.fromisoformat(start[:10])
                    except ValueError:
                        start = None
                if isinstance(start, date) and (inc_date - start).days <= 90:
                    prior_on_policy = db["claims"].count_documents({"policy_id": policy_id})
                    if exclude_claim_id is not None:
                        prior_on_policy = db["claims"].count_documents({"policy_id": policy_id, "id": {"$ne": exclude_claim_id}})
                    if prior_on_policy == 0:
                        score += 0.10
                        reasons.append("Claim within 90 days of policy start (first claim on this policy)")

    return round(min(score, 1.0), 4), reasons


# Stats route before claim_id so path stats is not parsed as id

@router.get("/stats/summary")
def claims_stats(db: Database = Depends(get_db)):
    all_claims = list(db["claims"].find({}))
    total = len(all_claims)
    by_status: dict = {}
    by_type: dict = {}
    by_severity: dict = {}
    total_claimed = 0.0
    total_approved = 0.0
    total_settled = 0.0
    fraud_count = 0
    for c in all_claims:
        s = c.get("status", "Unknown")
        by_status[s] = by_status.get(s, 0) + 1
        t = c.get("claim_type", "Unknown")
        by_type[t] = by_type.get(t, 0) + 1
        if c.get("severity"):
            sv = c["severity"]
            by_severity[sv] = by_severity.get(sv, 0) + 1
        total_claimed += c.get("claimed_amount") or 0
        total_approved += c.get("approved_amount") or 0
        total_settled += c.get("settled_amount") or 0
        if c.get("fraud_flag"):
            fraud_count += 1
    return {
        "total": total,
        "by_status": by_status,
        "by_type": by_type,
        "by_severity": by_severity,
        "total_claimed": round(total_claimed, 2),
        "total_approved": round(total_approved, 2),
        "total_settled": round(total_settled, 2),
        "fraud_flagged": fraud_count,
    }


@router.get("/", response_model=List[ClaimOut])
def list_claims(
    skip: int = 0,
    limit: int = 500,
    status: Optional[str] = None,
    fraud_only: bool = False,
    db: Database = Depends(get_db),
):
    # List claims and propagate errors for diagnosis
    q: dict = {}
    if status:
        q["status"] = status
    if fraud_only:
        q["fraud_flag"] = True

    cursor = db["claims"].find(q).sort("id", -1).skip(skip).limit(limit)
    result = []
    for d in cursor:
        try:
            resp = _doc_to_response(d)
            # Ensure required fields for ClaimOut
            if "id" in resp and not isinstance(resp["id"], int):
                resp["id"] = int(resp["id"])
            resp["incident_date"] = _ensure_date(resp.get("incident_date"))
            resp["reported_date"] = _ensure_date(resp.get("reported_date") or resp.get("incident_date"))
            if resp.get("created_at") is None:
                resp["created_at"] = datetime.utcnow()
            if "adjuster_id" not in resp:
                resp["adjuster_id"] = None
            if not resp.get("claim_number"):
                resp["claim_number"] = f"CLM{30100 + (resp.get('id') or 0)}"
            if not resp.get("status"):
                resp["status"] = "Submitted"
            if "fraud_flag" not in resp:
                resp["fraud_flag"] = False
            if resp.get("fraud_score") is None:
                resp["fraud_score"] = 0.0
            if resp.get("description") is None:
                resp["description"] = ""
            if not resp.get("claim_type"):
                resp["claim_type"] = "Road Traffic Accident"
            result.append(ClaimOut(**resp))
        except (ValidationError, TypeError, ValueError, KeyError) as e:
            # Skip invalid doc
            logger.warning("Skipping malformed claim doc id=%s: %s", d.get("id"), e)
    return result


@router.post("/", response_model=ClaimOut)
def create_claim(data: ClaimCreate, db: Database = Depends(get_db)):
    try:
        coll = db["claims"]
        cid = _next_id(coll)

        fraud_score, fraud_reasons = compute_fraud_score(data.dict(), db)
        fraud_flag = fraud_score >= FRAUD_FLAG_THRESHOLD

        raw_doc = {
            "id": cid,
            "claim_number": f"CLM{30100 + cid}",
            "reported_date": date.today(),
            "status": "Submitted",
            "fraud_flag": fraud_flag,
            "fraud_score": fraud_score,
            "fraud_reasons": fraud_reasons,
            "documents": [],
            **data.dict(),
            "created_at": datetime.utcnow(),
        }
        doc = doc_for_mongo(raw_doc)
        coll.insert_one(doc)
        doc.pop("_id", None)
        return ClaimOut(**_doc_to_response(doc))
    except Exception as e:
        logger.exception("create_claim failed: %s", e)
        raise HTTPException(status_code=500, detail=f"Failed to create claim: {str(e)}")


# Item level routes with claim_id after collection routes

@router.get("/{claim_id}", response_model=ClaimOut)
def get_claim(claim_id: int, db: Database = Depends(get_db)):
    c = db["claims"].find_one({"id": claim_id})
    if not c:
        raise HTTPException(status_code=404, detail="Claim not found")
    return ClaimOut(**_doc_to_response(c))


# Fields that affect fraud score when changed we recompute
FRAUD_RELEVANT_FIELDS = {"claimed_amount", "severity", "description", "incident_date", "reported_date", "claim_type", "customer_id", "policy_id"}


@router.put("/{claim_id}", response_model=ClaimOut)
def update_claim(claim_id: int, data: ClaimUpdate, db: Database = Depends(get_db)):
    c = db["claims"].find_one({"id": claim_id})
    if not c:
        raise HTTPException(status_code=404, detail="Claim not found")
    payload = {k: v for k, v in data.dict().items() if v is not None}
    if not payload:
        return ClaimOut(**_doc_to_response(c))

    if FRAUD_RELEVANT_FIELDS.intersection(payload.keys()):
        merged = dict(c)
        for k, v in payload.items():
            merged[k] = v
        fraud_score, fraud_reasons = compute_fraud_score(merged, db, exclude_claim_id=claim_id)
        payload["fraud_score"] = fraud_score
        payload["fraud_reasons"] = fraud_reasons
        payload["fraud_flag"] = fraud_score >= FRAUD_FLAG_THRESHOLD

    payload = doc_for_mongo(payload)
    db["claims"].update_one({"id": claim_id}, {"$set": payload})
    updated = db["claims"].find_one({"id": claim_id})
    return ClaimOut(**_doc_to_response(updated))


@router.put("/{claim_id}/status")
def update_claim_status(
    claim_id: int,
    status: str,
    approved_amount: Optional[float] = None,
    db: Database = Depends(get_db),
):
    c = db["claims"].find_one({"id": claim_id})
    if not c:
        raise HTTPException(status_code=404, detail="Claim not found")
    updates: dict = {"status": status}
    if approved_amount is not None:
        updates["approved_amount"] = approved_amount
    if status == "Settled":
        settled_amt = approved_amount or c.get("approved_amount") or 0
        updates["settled_amount"] = settled_amt
        updates["settled_at"] = datetime.utcnow()
        db["claims"].update_one({"id": claim_id}, {"$set": updates})
        # Create payment only when not already created
        if settled_amt > 0 and db["payments"].find_one({"claim_id": claim_id}) is None:
            pay_coll = db["payments"]
            pid = _next_id(pay_coll)
            today = date.today()
            pay_coll.insert_one({
                "id": pid,
                "payment_ref": f"PAY{40000 + pid}",
                "policy_id": c.get("policy_id"),
                "customer_id": c.get("customer_id"),
                "amount": round(settled_amt, 2),
                "payment_type": "Claim Settlement",
                "method": "Bank Transfer",
                "status": "Completed",
                "due_date": datetime.combine(today, datetime.min.time()),
                "paid_date": datetime.combine(today, datetime.min.time()),
                "created_at": datetime.utcnow(),
                "claim_id": claim_id,
            })
    else:
        db["claims"].update_one({"id": claim_id}, {"$set": updates})
    return {"id": claim_id, "status": status}


@router.delete("/{claim_id}")
def delete_claim(claim_id: int, db: Database = Depends(get_db)):
    r = db["claims"].delete_one({"id": claim_id})
    if r.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Claim not found")
    return {"id": claim_id, "deleted": True}


@router.post("/{claim_id}/documents")
def upload_claim_document(
    claim_id: int,
    document_type: str = Form(...),
    file: UploadFile = File(...),
    db: Database = Depends(get_db),
):
    # Upload supporting document for claim
    c = db["claims"].find_one({"id": claim_id})
    if not c:
        raise HTTPException(status_code=404, detail="Claim not found")
    if document_type not in DOCUMENT_TYPES:
        raise HTTPException(status_code=400, detail=f"document_type must be one of: {DOCUMENT_TYPES}")
    ext = Path(file.filename or "file").suffix.lower()
    if ext not in ALLOWED_CLAIM_EXTENSIONS:
        raise HTTPException(status_code=400, detail=f"Allowed extensions: {', '.join(ALLOWED_CLAIM_EXTENSIONS)}")
    content = file.file.read()
    if len(content) > MAX_CLAIM_FILE_SIZE:
        raise HTTPException(status_code=400, detail="File size must not exceed 10 MB")
    claim_dir = CLAIMS_DOCUMENTS_DIR / str(claim_id)
    claim_dir.mkdir(parents=True, exist_ok=True)
    name = f"{uuid.uuid4().hex}{ext}"
    (claim_dir / name).write_bytes(content)
    rel_path = f"claims/{claim_id}/{name}"
    doc_entry = {"type": document_type, "path": rel_path, "name": file.filename or name}
    documents = list(c.get("documents") or [])
    documents.append(doc_entry)
    db["claims"].update_one({"id": claim_id}, {"$set": {"documents": documents}})
    return {"id": claim_id, "document": doc_entry}


@router.post("/{claim_id}/approve", response_model=ClaimOut)
def approve_claim(
    claim_id: int,
    body: ApproveClaimBody,
    db: Database = Depends(get_db),
):
    # Approve claim after document upload and signature
    c = db["claims"].find_one({"id": claim_id})
    if not c:
        raise HTTPException(status_code=404, detail="Claim not found")
    documents = c.get("documents") or []
    if len(documents) == 0:
        raise HTTPException(
            status_code=400,
            detail="Approval not allowed without supporting documents. Upload at least one document first.",
        )
    sig = (body.signature or "").strip()
    if not sig or not sig.startswith("data:image"):
        raise HTTPException(status_code=400, detail="A drawable signature is required for approval.")
    updates = {
        "status": "Approved",
        "approved_amount": body.approved_amount,
        "approval_signature": sig,
        "approved_at": datetime.utcnow(),
    }
    db["claims"].update_one({"id": claim_id}, {"$set": updates})
    # Create claim settlement payment for finance expense
    amount = body.approved_amount or 0
    if amount > 0:
        pay_coll = db["payments"]
        if pay_coll.find_one({"claim_id": claim_id}) is None:
            pid = _next_id(pay_coll)
            today = date.today()
            pay_coll.insert_one({
                "id": pid,
                "payment_ref": f"PAY{40000 + pid}",
                "policy_id": c.get("policy_id"),
                "customer_id": c.get("customer_id"),
                "amount": round(amount, 2),
                "payment_type": "Claim Settlement",
                "method": "Bank Transfer",
                "status": "Completed",
                "due_date": datetime.combine(today, datetime.min.time()),
                "paid_date": datetime.combine(today, datetime.min.time()),
                "created_at": datetime.utcnow(),
                "claim_id": claim_id,
            })
    updated = db["claims"].find_one({"id": claim_id})
    return ClaimOut(**_doc_to_response(updated))