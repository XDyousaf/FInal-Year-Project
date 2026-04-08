# Pydantic request and response schemas for the API
from pydantic import BaseModel
from typing import Optional, List, Dict, Any
from datetime import datetime, date


# Auth

class LoginRequest(BaseModel):
    username: str
    password: str

class UserOut(BaseModel):
    id: int
    username: str
    full_name: str
    email: str
    role: str
    department: Optional[str]
    phone: Optional[str]
    is_active: bool

    class Config:
        from_attributes = True

class LoginResponse(BaseModel):
    token: str
    user: UserOut


# Customer

class CustomerCreate(BaseModel):
    full_name: str
    gender: Optional[str] = None
    date_of_birth: Optional[date] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    city: Optional[str] = "Addis Ababa"
    region: Optional[str] = None
    occupation: Optional[str] = None
    id_type: Optional[str] = None
    id_number: Optional[str] = None
    kyc_status: Optional[str] = "Pending"
    notes: Optional[str] = None
    # CRM & KYC
    mark_as_contacted: Optional[bool] = False
    kyc_done: Optional[bool] = False
    cid_or_card: Optional[str] = None
    passport_doc_path: Optional[str] = None
    emirates_id_doc_path: Optional[str] = None
    registered_mobile: Optional[str] = None
    closing_agent_id: Optional[int] = None

class CustomerOut(BaseModel):
    id: int
    customer_no: str
    full_name: str
    gender: Optional[str] = None
    date_of_birth: Optional[date] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    city: Optional[str] = None
    region: Optional[str] = None
    occupation: Optional[str] = None
    id_type: Optional[str] = None
    id_number: Optional[str] = None
    kyc_status: str = "Pending"
    created_at: Optional[datetime] = None
    notes: Optional[str] = None
    mark_as_contacted: Optional[bool] = False
    kyc_done: Optional[bool] = False
    cid_or_card: Optional[str] = None
    passport_doc_path: Optional[str] = None
    emirates_id_doc_path: Optional[str] = None
    registered_mobile: Optional[str] = None
    closing_agent_id: Optional[int] = None

    class Config:
        from_attributes = True


class CustomerUpdate(BaseModel):
    full_name: Optional[str] = None
    closing_agent_id: Optional[int] = None
    gender: Optional[str] = None
    date_of_birth: Optional[date] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    city: Optional[str] = None
    region: Optional[str] = None
    occupation: Optional[str] = None
    id_type: Optional[str] = None
    id_number: Optional[str] = None
    notes: Optional[str] = None


class CustomerKycUpdate(BaseModel):
    kyc_status: Optional[str] = None
    kyc_done: Optional[bool] = None
    cid_or_card: Optional[str] = None
    registered_mobile: Optional[str] = None
    passport_doc_path: Optional[str] = None
    emirates_id_doc_path: Optional[str] = None


# Lead

LEAD_STATUSES = ("new", "contacted", "qualified", "converted", "failed")
LEAD_SOURCES = ("web_form", "referral", "campaign")


class LeadCreate(BaseModel):
    source: str = "web_form"
    full_name: str
    email: Optional[str] = None
    phone: Optional[str] = None
    company: Optional[str] = None
    notes: Optional[str] = None


class LeadOut(BaseModel):
    id: int
    lead_no: str
    source: str
    full_name: str
    email: Optional[str] = None
    phone: Optional[str] = None
    company: Optional[str] = None
    notes: Optional[str] = None
    status: str = "new"
    assigned_agent_id: Optional[int] = None
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class LeadUpdate(BaseModel):
    source: Optional[str] = None
    full_name: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    company: Optional[str] = None
    notes: Optional[str] = None
    status: Optional[str] = None
    assigned_agent_id: Optional[int] = None


# Policy

class PolicyCreate(BaseModel):
    customer_id: int
    agent_id: Optional[int]
    product_type: str
    coverage_type: str
    start_date: date
    end_date: date
    premium_amount: float
    coverage_amount: float
    deductible: Optional[float]
    vehicle_make: Optional[str]
    vehicle_model: Optional[str]
    vehicle_year: Optional[int]
    vehicle_plate: Optional[str]
    risk_level: Optional[str] = "Medium"
    notes: Optional[str]

class PolicyOut(BaseModel):
    id: int
    policy_number: str
    customer_id: int
    agent_id: Optional[int]
    product_type: str
    coverage_type: str
    status: str
    start_date: date
    end_date: date
    premium_amount: float
    coverage_amount: float
    deductible: Optional[float]
    vehicle_make: Optional[str]
    vehicle_model: Optional[str]
    vehicle_year: Optional[int]
    vehicle_plate: Optional[str]
    risk_level: str
    created_at: datetime
    notes: Optional[str]

    class Config:
        from_attributes = True


class PolicyUpdate(BaseModel):
    customer_id: Optional[int] = None
    agent_id: Optional[int] = None
    product_type: Optional[str] = None
    coverage_type: Optional[str] = None
    status: Optional[str] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    premium_amount: Optional[float] = None
    coverage_amount: Optional[float] = None
    deductible: Optional[float] = None
    vehicle_make: Optional[str] = None
    vehicle_model: Optional[str] = None
    vehicle_year: Optional[int] = None
    vehicle_plate: Optional[str] = None
    risk_level: Optional[str] = None
    notes: Optional[str] = None


# Claim

class ClaimCreate(BaseModel):
    policy_id: int
    customer_id: int
    claim_type: str
    incident_date: date
    description: str
    claimed_amount: float
    severity: Optional[str]

class ClaimDocumentOut(BaseModel):
    type: str
    path: str
    name: str


class ClaimOut(BaseModel):
    id: int
    claim_number: str
    policy_id: int
    customer_id: int
    adjuster_id: Optional[int] = None
    claim_type: str
    status: str
    incident_date: date
    reported_date: date
    description: str
    claimed_amount: float
    approved_amount: Optional[float] = None
    settled_amount: Optional[float] = None
    fraud_flag: bool
    fraud_score: float
    severity: Optional[str] = None
    created_at: datetime
    settled_at: Optional[datetime] = None
    documents: Optional[List[ClaimDocumentOut]] = []
    approval_signature: Optional[str] = None
    approved_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class ClaimUpdate(BaseModel):
    policy_id: Optional[int] = None
    customer_id: Optional[int] = None
    claim_type: Optional[str] = None
    status: Optional[str] = None
    incident_date: Optional[date] = None
    description: Optional[str] = None
    claimed_amount: Optional[float] = None
    approved_amount: Optional[float] = None
    severity: Optional[str] = None


class ApproveClaimBody(BaseModel):
    approved_amount: float
    signature: str


# Agent

class AgentCreate(BaseModel):
    full_name: str
    email: str
    phone: Optional[str]
    license_number: Optional[str]
    license_expiry: Optional[date]
    region: Optional[str]
    branch: Optional[str]
    commission_rate: Optional[float] = 10.0

class AgentOut(BaseModel):
    id: int
    agent_code: str
    full_name: str
    email: str
    phone: Optional[str]
    license_number: Optional[str]
    license_expiry: Optional[date]
    region: Optional[str]
    branch: Optional[str]
    commission_rate: float
    is_active: bool
    total_policies: int
    total_premium: float
    joined_date: Optional[date]

    class Config:
        from_attributes = True


class AgentUpdate(BaseModel):
    full_name: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    license_number: Optional[str] = None
    license_expiry: Optional[date] = None
    region: Optional[str] = None
    branch: Optional[str] = None
    commission_rate: Optional[float] = None
    is_active: Optional[bool] = None


# Payment

class PaymentCreate(BaseModel):
    policy_id: Optional[int] = None
    customer_id: Optional[int] = None
    amount: float
    payment_type: str = "Premium"
    method: str
    status: str = "Pending"
    due_date: date
    paid_date: Optional[date] = None


class PaymentUpdate(BaseModel):
    amount: Optional[float] = None
    payment_type: Optional[str] = None
    method: Optional[str] = None
    status: Optional[str] = None
    due_date: Optional[date] = None
    paid_date: Optional[date] = None


class PaymentOut(BaseModel):
    id: int
    payment_ref: str
    policy_id: Optional[int] = None
    customer_id: Optional[int] = None
    amount: float
    payment_type: str
    method: str
    status: str
    due_date: date
    paid_date: Optional[date]
    created_at: datetime

    class Config:
        from_attributes = True


# Prediction and predictive modeling

class PredictionRequest(BaseModel):
    time: str = "12:00"
    day_of_week: str = "Monday"
    age_band_of_driver: str = "18-30"
    drivers_gender: Optional[str] = "Male"
    educational_level: Optional[str] = "Above high school"
    vehicle_driver_relation: Optional[str] = "Employee"
    driving_experience: str = "1-2yr"
    type_of_vehicle: str = "Automobile"
    owner_of_vehicle: Optional[str] = "Owner"
    service_year_of_vehicle: str = "1-2yr"
    defect_of_vehicle: Optional[str] = "No defect"
    area_accident_occured: Optional[str] = "Residential areas"
    weather_conditions: str = "Normal"
    light_conditions: str = "Daylight"
    road_surface_conditions: str = "Dry"
    junction_type: str = "No junction"
    number_of_vehicles: int = 1
    number_of_casualties: int = 1
    use_custom_threshold: Optional[bool] = True
    prediction_mode: Optional[str] = "rule_based"

class PredictionResult(BaseModel):
    severity: str
    risk_score: float
    risk_level: str
    probabilities: Dict[str, float]
    risk_factors: List[Dict[str, Any]]
    premium_recommendation: Dict[str, Any]
    underwriting_recommendation: str
    threshold_explanation: str
    model_used: Optional[str] = "Rule-Based"
    ml_class_explanation: Optional[str] = None
    feature_importance: Optional[List[Dict[str, Any]]] = None


# Analytics and stats

class ModelStats(BaseModel):
    accuracy: float
    f1_score: float
    best_params: Dict[str, Any]
    feature_importance: List[Dict[str, Any]]
    thresholds: Dict[str, float]


class ModelsStatsResponse(BaseModel):
    xgboost: ModelStats
    lightgbm: ModelStats


# Dashboard report

class DashboardStats(BaseModel):
    total_policies: int
    active_policies: int
    total_customers: int
    open_claims: int
    total_premium_collected: float
    claims_paid: float
    loss_ratio: float
    policy_renewal_rate: float
    top_products: List[Dict[str, Any]]
    monthly_premium: List[Dict[str, Any]]
    claims_by_status: Dict[str, int]
    recent_claims: List[Dict[str, Any]]


# Chat

class ChatMessage(BaseModel):
    role: str
    content: str

class ChatRequest(BaseModel):
    messages: List[ChatMessage]

class ChatResponse(BaseModel):
    response: str
