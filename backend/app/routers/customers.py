# Customers CRUD KYC upload and stats
import uuid
from pathlib import Path

from fastapi import APIRouter, HTTPException, Depends, UploadFile, File
from pymongo.database import Database
from app.database import get_db, _doc_to_response, _next_id
from app.schemas import CustomerCreate, CustomerOut, CustomerUpdate, CustomerKycUpdate
from typing import List, Optional

router = APIRouter()

# Uploaded KYC documents stored under backend public
PUBLIC_DIR = Path(__file__).resolve().parent.parent.parent / "public"
DOCUMENTS_DIR = PUBLIC_DIR / "documents"
ALLOWED_EXTENSIONS = {".pdf", ".jpeg", ".jpg", ".png"}
MAX_FILE_SIZE = 2 * 1024 * 1024  # 2 MB


def _ensure_public_dirs():
    DOCUMENTS_DIR.mkdir(parents=True, exist_ok=True)


# Upload KYC document and return path for storage
@router.post("/upload-document")
def upload_document(file: UploadFile = File(...)):
    _ensure_public_dirs()
    ext = Path(file.filename or "").suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Allowed formats: PDF, JPEG, JPG, PNG. Got: {ext or 'unknown'}",
        )
    content = file.file.read()
    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(status_code=400, detail="File size must not exceed 2 MB")
    name = f"{uuid.uuid4().hex}{ext}"
    path = DOCUMENTS_DIR / name
    path.write_bytes(content)
    return {"path": f"documents/{name}"}


# Default missing fields for CustomerOut
def _normalize_customer_doc(doc: dict) -> dict:
    out = _doc_to_response(doc)
    if not out:
        return out
    if out.get("kyc_status") is None or out.get("kyc_status") == "":
        out["kyc_status"] = "Pending"
    if out.get("created_at") is None:
        out["created_at"] = doc.get("created_at")
    return out


@router.get("/", response_model=List[CustomerOut])
def list_customers(
    skip: int = 0,
    limit: int = 500,
    kyc_status: Optional[str] = None,
    db: Database = Depends(get_db),
):
    q = {}
    if kyc_status:
        q["kyc_status"] = kyc_status
    cursor = db["customers"].find(q).sort("id", 1).skip(skip).limit(limit)
    return [CustomerOut(**_normalize_customer_doc(d)) for d in cursor]


@router.get("/{customer_id}", response_model=CustomerOut)
def get_customer(customer_id: int, db: Database = Depends(get_db)):
    c = db["customers"].find_one({"id": customer_id})
    if not c:
        raise HTTPException(status_code=404, detail="Customer not found")
    return CustomerOut(**_normalize_customer_doc(c))


@router.post("/", response_model=CustomerOut)
def create_customer(data: CustomerCreate, db: Database = Depends(get_db)):
    coll = db["customers"]
    cid = _next_id(coll)
    payload = data.dict()
    # Drop None values so we do not overwrite with null
    doc = {
        "id": cid,
        "customer_no": f"CUS{10100 + cid}",
        "created_at": __import__("datetime").datetime.utcnow(),
    }
    for k, v in payload.items():
        if v is not None:
            doc[k] = v
    if "kyc_done" not in doc:
        doc["kyc_done"] = False
    if "mark_as_contacted" not in doc:
        doc["mark_as_contacted"] = False
    coll.insert_one(doc)
    return CustomerOut(**_doc_to_response(doc))


@router.put("/{customer_id}", response_model=CustomerOut)
def update_customer(customer_id: int, data: CustomerUpdate, db: Database = Depends(get_db)):
    # Update customer profile basic details
    r = db["customers"].find_one({"id": customer_id})
    if not r:
        raise HTTPException(status_code=404, detail="Customer not found")
    payload = {k: v for k, v in data.dict().items() if v is not None}
    if not payload:
        return CustomerOut(**_normalize_customer_doc(r))
    db["customers"].update_one({"id": customer_id}, {"$set": payload})
    updated = db["customers"].find_one({"id": customer_id})
    return CustomerOut(**_normalize_customer_doc(updated))


@router.put("/{customer_id}/kyc-details", response_model=CustomerOut)
def update_customer_kyc(customer_id: int, data: CustomerKycUpdate, db: Database = Depends(get_db)):
    # Update only KYC fields separate from profile
    r = db["customers"].find_one({"id": customer_id})
    if not r:
        raise HTTPException(status_code=404, detail="Customer not found")
    payload = {k: v for k, v in data.dict().items() if v is not None}
    if not payload:
        return CustomerOut(**_normalize_customer_doc(r))
    db["customers"].update_one({"id": customer_id}, {"$set": payload})
    updated = db["customers"].find_one({"id": customer_id})
    return CustomerOut(**_normalize_customer_doc(updated))


@router.delete("/{customer_id}")
def delete_customer(customer_id: int, db: Database = Depends(get_db)):
    r = db["customers"].delete_one({"id": customer_id})
    if r.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Customer not found")
    return {"id": customer_id, "deleted": True}


@router.get("/stats/summary")
def customer_stats(db: Database = Depends(get_db)):
    all_customers = list(db["customers"].find({}))
    total = len(all_customers)
    kyc_dist = {}
    city_dist = {}
    gender_dist = {}
    for c in all_customers:
        k = c.get("kyc_status") or "Pending"
        kyc_dist[k] = kyc_dist.get(k, 0) + 1
        if c.get("city"):
            city_dist[c["city"]] = city_dist.get(c["city"], 0) + 1
        if c.get("gender"):
            gender_dist[c["gender"]] = gender_dist.get(c["gender"], 0) + 1
    return {
        "total": total,
        "kyc_distribution": kyc_dist,
        "city_distribution": city_dist,
        "gender_distribution": gender_dist,
    }
