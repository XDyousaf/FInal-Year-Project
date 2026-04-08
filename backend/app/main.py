# EthioInsure API with CORS RTA analytics and risk prediction
import os
import re
from typing import Optional
from pathlib import Path
from contextlib import asynccontextmanager
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import Response, JSONResponse
from starlette.staticfiles import StaticFiles
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.exceptions import RequestValidationError

from app.database import init_db
from app.schemas import (
    PredictionRequest, PredictionResult,
    ModelStats, ModelsStatsResponse,
    ChatRequest, ChatResponse,
)
from app.routers import auth, policies, customers, claims, finance, agents, analytics, reports, leads
from app.services import stats_service, model_service
from app.services.chatbot_service import chat_with_gemini
from app.services import ml_model_service


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="EthioInsure Management System",
    description="Insurance management + RTA risk analytics API",
    version="2.0.0",
    lifespan=lifespan,
)

# Allow localhost origins for CORS
_LOCALHOST_ORIGIN = re.compile(r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$", re.I)


# Add CORS headers when origin is allowed
def _add_cors_headers(response: Response, origin: Optional[str]) -> None:
    if origin and _LOCALHOST_ORIGIN.match(origin):
        response.headers.setdefault("Access-Control-Allow-Origin", origin)
        response.headers.setdefault("Access-Control-Allow-Credentials", "true")
        response.headers.setdefault("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS, HEAD")
        response.headers.setdefault("Access-Control-Allow-Headers", "*")


# Middleware adds CORS headers to all responses including errors
class AddCorsHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next) -> Response:
        origin = request.headers.get("origin")
        try:
            response = await call_next(request)
        except Exception as e:
            response = JSONResponse(
                status_code=500,
                content={"detail": "Internal server error", "error": str(e)},
            )
        _add_cors_headers(response, origin)
        return response


app.add_middleware(AddCorsHeadersMiddleware)


# Add CORS headers from request origin
def _cors_response(response: Response, request: Request) -> Response:
    origin = request.headers.get("origin")
    _add_cors_headers(response, origin)
    return response


# CORS on validation errors so browser can read response
@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    body = {"detail": exc.errors()}
    response = JSONResponse(status_code=422, content=body)
    return _cors_response(response, request)


# CORS on HTTP errors
@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    response = JSONResponse(status_code=exc.status_code, content={"detail": exc.detail})
    return _cors_response(response, request)


# CORS on unhandled exceptions
@app.exception_handler(Exception)
async def generic_exception_handler(request: Request, exc: Exception):
    body = {"detail": "Internal server error", "error": str(exc)}
    response = JSONResponse(status_code=500, content=body)
    return _cors_response(response, request)


# Uploaded KYC documents directory
PUBLIC_PATH = Path(__file__).resolve().parent.parent / "public"
PUBLIC_PATH.mkdir(exist_ok=True)
(PUBLIC_PATH / "documents").mkdir(exist_ok=True)
app.mount("/public", StaticFiles(directory=str(PUBLIC_PATH)), name="public")

# Model output images directory for Predictive Modeling page
OUTPUTS_PATH = Path(__file__).resolve().parent.parent.parent / "outputs"
OUTPUTS_PATH.mkdir(exist_ok=True)


# List PNG filenames in outputs folder
@app.get("/api/outputs/list")
def list_output_images():
    try:
        names = [p.name for p in OUTPUTS_PATH.iterdir() if p.suffix.lower() == ".png"]
        return {"images": sorted(names)}
    except Exception:
        return {"images": []}


app.mount("/outputs", StaticFiles(directory=str(OUTPUTS_PATH)), name="outputs")

# Starlette CORS middleware for preflight
CORS_ORIGIN_REGEX = r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$"
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=CORS_ORIGIN_REGEX,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"],
    allow_headers=["*"],
    expose_headers=["*"],
)

# Mount all API routers
app.include_router(auth.router,      prefix="/api/auth",      tags=["Auth"])
app.include_router(policies.router,  prefix="/api/policies",  tags=["Policies"])
app.include_router(customers.router, prefix="/api/customers", tags=["Customers"])
app.include_router(claims.router,    prefix="/api/claims",    tags=["Claims"])
app.include_router(finance.router,   prefix="/api/finance",   tags=["Finance"])
app.include_router(agents.router,    prefix="/api/agents",    tags=["Agents"])
app.include_router(analytics.router, prefix="/api/analytics", tags=["Analytics"])
app.include_router(reports.router,   prefix="/api/reports",   tags=["Reports"])
app.include_router(leads.router,     prefix="/api/leads",     tags=["Leads"])


# Risk assessment supports rule based and ML modes
@app.post("/api/predict", response_model=PredictionResult)
def predict(req: PredictionRequest):
    data = req.dict()
    mode = data.get("prediction_mode", "rule_based")
    
    # Rule based result provides risk factors and premium
    rule_result = model_service.compute_risk_score(data)
    rule_result["model_used"] = "Rule-Based"
    
    if mode == "rule_based":
        return rule_result
    
    elif mode == "ml_lightgbm":
        try:
            ml_result = ml_model_service.predict_with_lightgbm(data)
            return {
                **rule_result,
                "severity": ml_result["severity"],
                "probabilities": ml_result["probabilities"],
                "model_used": ml_result["model_used"],
                "threshold_explanation": "ML model prediction (LightGBM trained on 13,063 RTA records)",
                "ml_class_explanation": ml_model_service.ML_CLASS_EXPLANATION,
                "feature_importance": ml_result.get("feature_importance"),
            }
        except RuntimeError as e:
            raise HTTPException(status_code=503, detail=str(e))
    
    elif mode == "ml_xgboost":
        try:
            ml_result = ml_model_service.predict_with_xgboost(data)
            return {
                **rule_result,
                "severity": ml_result["severity"],
                "probabilities": ml_result["probabilities"],
                "model_used": ml_result["model_used"],
                "threshold_explanation": "ML model prediction (XGBoost trained on 13,063 RTA records)",
                "ml_class_explanation": ml_model_service.ML_CLASS_EXPLANATION,
                "feature_importance": ml_result.get("feature_importance"),
            }
        except RuntimeError as e:
            raise HTTPException(status_code=503, detail=str(e))
    
    elif mode == "combined":
        try:
            combined_result = ml_model_service.predict_ml_combined_with_rule(data, rule_result)
            lgb_result = ml_model_service.predict_with_lightgbm(data)
            return {
                **rule_result,
                "severity": combined_result["severity"],
                "probabilities": combined_result["probabilities"],
                "risk_score": combined_result.get("risk_score", rule_result["risk_score"]),
                "risk_level": combined_result.get("risk_level", rule_result["risk_level"]),
                "model_used": combined_result["model_used"],
                "threshold_explanation": "Combined prediction: 70% ML (LightGBM) + 30% Rule-Based",
                "ml_class_explanation": ml_model_service.ML_CLASS_EXPLANATION,
                "feature_importance": lgb_result.get("feature_importance"),
            }
        except RuntimeError as e:
            raise HTTPException(status_code=503, detail=str(e))
    
    else:
        raise HTTPException(status_code=400, detail=f"Invalid prediction_mode: {mode}")



# Model stats for dashboard (XGBoost and LightGBM)
@app.get("/api/stats/models", response_model=ModelsStatsResponse)
def models_stats():
    return {
        "xgboost": stats_service.get_model_stats(),
        "lightgbm": stats_service.get_lightgbm_stats(),
    }


# Chat forwards messages to Gemini
@app.post("/api/chat", response_model=ChatResponse)
def chat(req: ChatRequest):
    msgs = [{"role": m.role, "content": m.content} for m in req.messages]
    response = chat_with_gemini(msgs)
    return ChatResponse(response=response)


# Root and health check
@app.get("/")
def root():
    return {
        "service": "EthioInsure Management System",
        "version": "2.0.0",
        "docs": "/docs",
    }


@app.get("/health")
def health():
    return {"status": "ok"}
