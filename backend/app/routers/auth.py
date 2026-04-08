# Auth login only (no user list or toggle in this app)
from fastapi import APIRouter, HTTPException, Depends
from pymongo.database import Database
from app.database import get_db, _doc_to_response
from app.schemas import LoginRequest, LoginResponse, UserOut
import uuid

router = APIRouter()

@router.post("/login", response_model=LoginResponse)
def login(req: LoginRequest, db: Database = Depends(get_db)):
    user = db["users"].find_one({"username": req.username})
    if not user:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    if req.password != user.get("password_hash"):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    if not user.get("is_active", True):
        raise HTTPException(status_code=403, detail="Account is deactivated")
    token = str(uuid.uuid4())
    doc = _doc_to_response(user)
    doc.pop("password_hash", None)
    return LoginResponse(token=token, user=UserOut(**doc))
