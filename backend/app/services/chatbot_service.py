# Chatbot using Gemini API with model and dataset context
import requests
from typing import List, Dict, Optional, Tuple

GEMINI_API_KEY = "AIzaSyCqx26ODxUXbtXR3o9Ns30tfEa0Ytbhgwo"
GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta"
GEMINI_MODEL_FALLBACKS = ["gemini-1.5-flash", "gemini-1.5-pro", "gemini-1.0-pro", "gemini-2.0-flash"]
_working_model: Optional[str] = None

SYSTEM_CONTEXT = """You are a helpful assistant for an accident severity prediction system. 
You have access to information about:

1. Dataset: Addis Ababa Road Traffic Accident dataset with 13,063 records
2. Model: XGBoost classifier optimized with Optuna (200 trials)
3. Best Parameters: n_estimators=294, max_depth=10, learning_rate=0.236, subsample=0.881, colsample_bytree=0.966
4. Performance: Test Accuracy 82.1% (default) / 77.9% (custom thresholds), F1 Macro 55.2% / 57.1%
5. Custom Thresholds: Fatal≥0.20, Serious≥0.25 (improves recall for minority classes)
6. Top Features: Market areas, recreational areas, vehicle-driver relation, pedestrian movement, lane markings
7. Severity Classes: Slight Injury (class 0), Serious Injury (class 1), Fatal injury (class 2)

The model uses feature engineering including:
- Temporal features: hour, minute, cyclical encodings, time periods, rush hour flags
- Driver features: age band, experience, risk scores
- Vehicle features: type, service year, age flags
- Environmental: weather, light, road surface, junction type
- Interaction features: hour×experience, night×inexperience

Answer questions about the model, dataset, accident prevention, and road safety.
Be helpful, accurate, and concise. Do not make up information."""


# Find first Gemini model that supports generateContent API
def _get_available_model() -> Optional[str]:
    global _working_model
    if _working_model:
        return _working_model
    try:
        r = requests.get(
            f"{GEMINI_API_BASE}/models?key={GEMINI_API_KEY}",
            timeout=10,
        )
        if r.status_code != 200:
            return None
        data = r.json()
        for item in data.get("models") or []:
            name = item.get("name", "")
            if not name:
                continue
            short = name.split("/")[-1] if "/" in name else name
            methods = item.get("supportedGenerationMethods") or []
            if "generateContent" in methods:
                _working_model = short
                return short
    except Exception:
        pass
    return None


# Call one model and return success and text or error message
def _try_model(model: str, payload: dict) -> Tuple[bool, str]:
    url = f"{GEMINI_API_BASE}/models/{model}:generateContent?key={GEMINI_API_KEY}"
    try:
        response = requests.post(url, json=payload, timeout=30)
        if response.status_code != 200:
            err = response.json() if response.headers.get("content-type", "").startswith("application/json") else {}
            msg = err.get("error", {}).get("message", response.text) or f"Status {response.status_code}"
            return False, msg
        result = response.json()
        if "candidates" in result and result["candidates"]:
            parts = result["candidates"][0].get("content", {}).get("parts") or []
            if parts and "text" in parts[0]:
                return True, parts[0]["text"]
        return False, "No text in response."
    except requests.exceptions.RequestException as e:
        return False, str(e)
    except Exception as e:
        return False, str(e)


# Send messages to Gemini and return reply
def chat_with_gemini(messages: List[Dict[str, str]]) -> str:
    global _working_model
    try:
        # Build conversation history for Gemini
        gemini_messages = []
        # Add system context as first user message
        gemini_messages.append({
            "role": "user",
            "parts": [{"text": SYSTEM_CONTEXT}]
        })
        gemini_messages.append({
            "role": "model",
            "parts": [{"text": "I understand. I'm ready to help with questions about the accident severity prediction system."}]
        })
        
        # Add conversation history then user messages
        for msg in messages:
            role = "user" if msg["role"] == "user" else "model"
            gemini_messages.append({
                "role": role,
                "parts": [{"text": msg["content"]}]
            })
        
        payload = {
            "contents": gemini_messages,
            "generationConfig": {
                "temperature": 0.7,
                "topK": 40,
                "topP": 0.95,
                "maxOutputTokens": 1024,
            }
        }

        # Prefer cached working model then API then fallback list
        models_to_try: List[str] = []
        if _working_model:
            models_to_try.append(_working_model)
        discovered = _get_available_model()
        if discovered and discovered not in models_to_try:
            models_to_try.append(discovered)
        for m in GEMINI_MODEL_FALLBACKS:
            if m not in models_to_try:
                models_to_try.append(m)

        last_error = "No model available."
        for model in models_to_try:
            ok, out = _try_model(model, payload)
            if ok:
                _working_model = model
                return out
            last_error = out
            # Try next model on failure

        return f"Error: Unable to get response from chatbot. {last_error}"
        
    except requests.exceptions.Timeout:
        return "The request timed out. Please try again."
    except requests.exceptions.RequestException as e:
        return f"Network error: {str(e)}"
    except Exception as e:
        return f"An error occurred: {str(e)}"
