# MongoDB connection and helpers for EthioInsure
import os
from datetime import datetime, date
from typing import Generator, Optional, Dict, Any
from pymongo import MongoClient
from pymongo.database import Database
from pymongo.collection import Collection

# Default local MongoDB override with env MONGODB_URI and MONGODB_DB_NAME
MONGODB_URI = (os.environ.get("MONGODB_URI") or "mongodb://localhost:27017").strip()
DB_NAME = (os.environ.get("MONGODB_DB_NAME") or "ethioinsure").strip()

_client: Optional[MongoClient] = None


# Return shared MongoDB client
def get_client() -> MongoClient:
    global _client
    if _client is None:
        _client = MongoClient(MONGODB_URI, serverSelectionTimeoutMS=5000)
    return _client


# FastAPI dependency that yields the database instance
def get_db() -> Generator[Database, None, None]:
    client = get_client()
    db = client[DB_NAME]
    yield db


# Next integer id for a collection from max id plus one
def _next_id(coll: Collection) -> int:
    doc = coll.find_one(sort=[("id", -1)], projection={"id": 1})
    return (doc["id"] + 1) if doc and "id" in doc else 1


# Convert date to datetime for MongoDB BSON
def _date_to_datetime_for_mongo(obj: Any) -> Any:
    if isinstance(obj, date) and not isinstance(obj, datetime):
        return datetime.combine(obj, datetime.min.time())
    return obj


# Copy dict and convert date fields to datetime for MongoDB
def doc_for_mongo(d: Dict[str, Any], date_keys: tuple = ()) -> Dict[str, Any]:
    if not date_keys:
        date_keys = ("start_date", "end_date", "date_of_birth", "incident_date", "reported_date",
                     "due_date", "paid_date", "joined_date", "license_expiry")
    out = dict(d)
    for k in date_keys:
        if k in out and out[k] is not None:
            out[k] = _date_to_datetime_for_mongo(out[k])
    return out


# Convert MongoDB document to API response shape and dates
def _doc_to_response(doc: dict) -> dict:
    if not doc:
        return doc
    out = dict(doc)
    out.pop("_id", None)
    if "id" not in out and "_id" in doc:
        out["id"] = doc["_id"]
    date_only_keys = ("start_date", "end_date", "date_of_birth", "incident_date", "reported_date",
                      "due_date", "paid_date", "joined_date", "license_expiry")
    for k in date_only_keys:
        if k not in out or out[k] is None:
            continue
        val = out[k]
        try:
            if hasattr(val, "date") and callable(getattr(val, "date", None)):
                out[k] = val.date()
            elif isinstance(val, str):
                # Parse ISO date
                dt = datetime.fromisoformat(val.replace("Z", "+00:00"))
                out[k] = dt.date() if hasattr(dt, "date") else dt
        except (ValueError, TypeError, AttributeError):
            pass
    return out


# Create admin user when the database has no users
def seed_database(db: Database) -> None:
    users_c = db["users"]
    if users_c.count_documents({}) > 0:
        return
    users_c.insert_one({
        "id": 1,
        "username": "admin",
        "full_name": "Administrator",
        "email": "admin@ethioinsure.com",
        "role": "admin",
        "department": "Administrator",
        "phone": "",
        "is_active": True,
        "password_hash": "123",
        "created_at": datetime.utcnow(),
    })


# Connect to MongoDB create indexes and seed if empty
def init_db() -> None:
    client = get_client()
    try:
        client.admin.command("ping")
    except Exception as e:
        raise RuntimeError(f"Cannot connect to MongoDB at {MONGODB_URI}. Is MongoDB running? Error: {e}") from e
    db = client[DB_NAME]
    db["users"].create_index("username", unique=True)
    db["users"].create_index("id", unique=True)
    db["customers"].create_index("id", unique=True)
    db["policies"].create_index("id", unique=True)
    db["claims"].create_index("id", unique=True)
    db["agents"].create_index("id", unique=True)
    db["payments"].create_index("id", unique=True)
    db["leads"].create_index("id", unique=True)
    seed_database(db)
    # Ensure all existing policies have status Active
    db["policies"].update_many({"status": {"$ne": "Active"}}, {"$set": {"status": "Active"}})
    db["users"].update_one(
        {"role": "admin"},
        {"$set": {"username": "admin", "password_hash": "123"}},
    )
