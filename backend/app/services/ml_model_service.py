# LightGBM and XGBoost prediction with preprocessing aligned to notebook
import os
import re
import numpy as np
import pandas as pd
from pathlib import Path
from typing import Dict, Any, Optional, List, Tuple

try:
    import joblib
except ImportError:
    joblib = None  # type: ignore

# Ordinal value mappings for model input
ORDINAL_MAPPINGS = {
    "age_band_of_driver": {"Under 18": 0, "18-30": 1, "31-50": 2, "Over 51": 3},
    "driving_experience": {"Below 1yr": 0, "1-2yr": 1, "2-5yr": 2, "5-10yr": 3, "Above 10yr": 4, "No Licence": -1},
    "service_year_of_vehicle": {"Below 1yr": 0, "1-2yr": 1, "2-5yrs": 2, "5-10yrs": 3, "Above 10yr": 4},
    "educational_level": {"Elementary school": 0, "Junior high school": 1, "High school": 2, "Above high school": 3},
    "age_band_of_casualty": {"Under 18": 0, "18-30": 1, "31-50": 2, "Over 51": 3},
    "fitness_of_casuality": {"Normal": 1, "Other": 0},
}

# Nominal columns for one hot encoding sorted by length for prefix match
NOMINAL_COLUMNS = sorted([
    "day_of_week", "drivers_gender", "vehicle_driver_relation", "type_of_vehicle", "owner_of_vehicle",
    "defect_of_vehicle", "area_accident_occured", "lanes_or_medians", "road_allignment", "types_of_junction",
    "road_surface_type", "road_surface_conditions", "light_conditions", "weather_conditions",
    "type_of_collision", "vehicle_movement", "casualty_class", "casualty_gender", "work_of_casuality",
    "pedestrian_movement", "cause_of_accident",
], key=len, reverse=True)

# Locate folder containing saved model pkl files
def _find_outputs_dir() -> Path:
    candidates = [
        Path.cwd() / "outputs",
        Path(__file__).resolve().parent.parent.parent.parent / "outputs",
        Path(__file__).resolve().parent.parent.parent / "outputs",
    ]
    for d in candidates:
        if not d.is_dir():
            continue
        if (d / "final_lightgbm_model.pkl").exists() or (d / "final_xgboost_model.pkl").exists():
            print(f"[ML Service] Using outputs dir (relative to cwd): {d}")
            return d
    fallback = Path.cwd() / "outputs"
    print(f"[ML Service] No model files found in any candidate; will use: {fallback}")
    return fallback

_OUTPUTS_DIR = _find_outputs_dir()
LIGHTGBM_PATH = _OUTPUTS_DIR / "final_lightgbm_model.pkl"
XGBOOST_PATH = _OUTPUTS_DIR / "final_xgboost_model.pkl"

_lightgbm_model: Optional[Any] = None
_xgboost_model: Optional[Any] = None


# Load joblib model from path
def _load_model(path: Path) -> Optional[Any]:
    try:
        p = path.resolve()
        if not p.exists():
            print(f"[ML Service] Model file not found: {p} (cwd={os.getcwd()})")
            return None
        if joblib is None:
            print("[ML Service] joblib not installed; run: pip install joblib")
            return None
        print(f"[ML Service] Loading model from: {p}")
        model = joblib.load(p)
        print(f"[ML Service] Loaded successfully, type={type(model).__name__}")
        return model
    except Exception as e:
        print(f"[ML Service] ERROR loading {path}: {type(e).__name__}: {e}")
        import traceback
        traceback.print_exc()
        return None


# Return cached LightGBM model or load from disk
def get_lightgbm_model() -> Optional[Any]:
    global _lightgbm_model
    if _lightgbm_model is None:
        print(f"[ML Service] Loading LightGBM model for first time from: {LIGHTGBM_PATH}")
        _lightgbm_model = _load_model(LIGHTGBM_PATH)
        if _lightgbm_model:
            print(f"[ML Service] LightGBM model loaded successfully, type: {type(_lightgbm_model)}")
    return _lightgbm_model


# Return cached XGBoost model or load from disk
def get_xgboost_model() -> Optional[Any]:
    global _xgboost_model
    if _xgboost_model is None:
        print(f"[ML Service] Loading XGBoost model for first time from: {XGBOOST_PATH}")
        _xgboost_model = _load_model(XGBOOST_PATH)
        if _xgboost_model:
            print(f"[ML Service] XGBoost model loaded successfully, type: {type(_xgboost_model)}")
    return _xgboost_model


# Two class setup with Fatal and Serious merged
ML_CLASS_EXPLANATION = (
    "Class imbalance: The dataset has 3 classes — Slight, Serious & Fatal. There is a massive "
    "imbalance (Fatal is less than 3% of the dataset), so no model could reliably learn the Fatal "
    "class. Fatal and Serious have been merged into one class. For the real-world use case, if a "
    "patient has a severe injury or is deceased, in both cases the ambulance is called and the "
    "situation is handled with urgency. Hence, combining these two classes is a logical decision "
    "for this problem. The model predicts: Slight Injury vs Serious Injury (includes severe and fatal)."
)


# Return list of feature and importance for fitted model
def get_feature_importance(model: Any) -> List[Dict[str, Any]]:
    names = _get_model_feature_names(model)
    if not names:
        return []
    imp = getattr(model, "feature_importances_", None)
    if imp is None or len(imp) != len(names):
        return []
    # Normalize names for numpy str
    names_list = [str(n) for n in names]
    return [{"feature": name, "importance": float(val)} for name, val in zip(names_list, imp)]


# Parse time string to hour and minute
def _parse_time(s: Any) -> Tuple[int, int]:
    if s is None or (isinstance(s, float) and np.isnan(s)):
        return 12, 0
    if isinstance(s, (int, float)):
        h = int(s) % 24
        return h, 0
    s = str(s).strip()
    parts = re.split(r"[\s:]+", s)
    if not parts:
        return 12, 0
    hour = int(float(parts[0])) % 24 if parts[0] else 12
    minute = int(float(parts[1])) % 60 if len(parts) > 1 and parts[1] else 0
    return hour, minute


# Map hour to time period index
def _get_time_period(hour: int) -> int:
    if 0 <= hour < 6:
        return 0
    if 6 <= hour < 10:
        return 1
    if 10 <= hour < 16:
        return 2
    if 16 <= hour < 20:
        return 3
    if 20 <= hour < 24:
        return 4
    return 5


# Build one row with notebook column names and defaults
def _build_raw_row(data: Dict[str, Any]) -> Dict[str, Any]:
    time_str = data.get("time", "12:00")
    hour, minute = _parse_time(time_str)
    raw = {
        "time": time_str,
        "Hour": hour,
        "Minute": minute,
        "day_of_week": data.get("day_of_week", "Monday"),
        "age_band_of_driver": data.get("age_band_of_driver", "18-30"),
        "drivers_gender": data.get("drivers_gender", data.get("sex_of_driver", "Male")),
        "educational_level": data.get("educational_level", "Above high school"),
        "vehicle_driver_relation": data.get("vehicle_driver_relation", "Employee"),
        "driving_experience": data.get("driving_experience", "1-2yr"),
        "type_of_vehicle": data.get("type_of_vehicle", "Automobile"),
        "owner_of_vehicle": data.get("owner_of_vehicle", "Owner"),
        "service_year_of_vehicle": data.get("service_year_of_vehicle", "1-2yr"),
        "defect_of_vehicle": data.get("defect_of_vehicle", "No defect"),
        "area_accident_occured": data.get("area_accident_occured", "Residential areas"),
        "lanes_or_medians": data.get("lanes_or_medians", "Undivided Two way"),
        "road_allignment": data.get("road_allignment", "Tangent road with flat terrain"),
        "types_of_junction": data.get("types_of_junction", data.get("junction_type", "No junction")),
        "road_surface_type": data.get("road_surface_type", "Asphalt roads"),
        "road_surface_conditions": data.get("road_surface_conditions", "Dry"),
        "light_conditions": data.get("light_conditions", "Daylight"),
        "weather_conditions": data.get("weather_conditions", "Normal"),
        "type_of_collision": data.get("type_of_collision", "Vehicle with vehicle collision"),
        "number_of_vehicles_involved": int(data.get("number_of_vehicles_involved", data.get("number_of_vehicles", 1))),
        "number_of_casualties": int(data.get("number_of_casualties", 1)),
        "vehicle_movement": data.get("vehicle_movement", "Going straight"),
        "casualty_class": data.get("casualty_class", "Driver or rider"),
        "casualty_gender": data.get("casualty_gender", "Male"),
        "age_band_of_casualty": data.get("age_band_of_casualty", "31-50"),
        "work_of_casuality": data.get("work_of_casuality", "Driver"),
        "fitness_of_casuality": data.get("fitness_of_casuality", "Normal"),
        "pedestrian_movement": data.get("pedestrian_movement", "Not a Pedestrian"),
        "cause_of_accident": data.get("cause_of_accident", "No distancing"),
    }
    return raw


# Apply ordinal mappings and use minus one for missing
def _apply_ordinal(raw: Dict[str, Any]) -> Dict[str, Any]:
    out = dict(raw)
    for col, mapping in ORDINAL_MAPPINGS.items():
        if col not in out:
            continue
        val = out[col]
        if pd.isna(val) or val is None or str(val).strip() in ("", "nan", "None"):
            out[col] = -1
        else:
            out[col] = mapping.get(str(val).strip(), -1)
    return out


# Normalize category string for comparison
def _norm_cat(s: str) -> str:
    return str(s).strip().replace(" ", "_") if s is not None else ""


# Return one if category matches else zero
def _onehot_value_for_feature(nominal_col: str, category: str, raw: Dict[str, Any]) -> float:
    val = raw.get(nominal_col)
    if val is None or (isinstance(val, float) and np.isnan(val)):
        return 1.0 if category == "nan" else 0.0
    return 1.0 if _norm_cat(val) == _norm_cat(category) else 0.0


# Parse one hot column name into column and category
def _parse_onehot_feature(feature_name: str) -> Optional[Tuple[str, str]]:
    for nom in NOMINAL_COLUMNS:
        prefix = nom + "_"
        if feature_name.startswith(prefix):
            return (nom, feature_name[len(prefix):])
    return None


# Compute engineered feature values from encoded row
def _engineered_values(row: Dict[str, Any]) -> Dict[str, float]:
    hour = int(row.get("Hour", 12))
    minute = int(row.get("Minute", 0))
    age_band = int(row.get("age_band_of_driver", 1))
    driving_exp = int(row.get("driving_experience", 1))
    service_yr = int(row.get("service_year_of_vehicle", 1))

    def safe_div(a: float, b: float) -> float:
        return a / b if b else 0.0

    is_night = 1 if (hour >= 20 or hour < 6) else 0
    is_rush = 1 if ((6 <= hour < 10) or (16 <= hour < 20)) else 0

    return {
        "hour_sin": float(np.sin(2 * np.pi * hour / 24)),
        "hour_cos": float(np.cos(2 * np.pi * hour / 24)),
        "time_period": float(_get_time_period(hour)),
        "is_night": float(is_night),
        "is_rush_hour": float(is_rush),
        "experience_age_ratio": safe_div(driving_exp, age_band + 1),
        "young_inexperienced": 1.0 if (age_band <= 1 and driving_exp <= 1) else 0.0,
        "elderly_driver": 1.0 if age_band >= 3 else 0.0,
        "no_license": 1.0 if driving_exp == -1 else 0.0,
        "inexperienced": 1.0 if driving_exp <= 1 else 0.0,
        "old_vehicle": 1.0 if service_yr >= 3 else 0.0,
        "new_vehicle": 1.0 if service_yr == 0 else 0.0,
        "vehicle_age_squared": float(service_yr ** 2),
        "hour_x_experience": float(hour * driving_exp),
        "night_inexperience": float(is_night * max(0, 5 - driving_exp)),
        "exp_x_vehicle_age": float(driving_exp * service_yr),
        "inexperience_old_vehicle": 1.0 if (driving_exp <= 1 and service_yr >= 3) else 0.0,
        "old_driver_old_vehicle": 1.0 if (age_band >= 3 and service_yr >= 3) else 0.0,
    }


# Get feature names the model was trained on
def _get_model_feature_names(model: Any) -> Optional[List[str]]:
    if hasattr(model, "feature_names_in_"):
        return list(model.feature_names_in_)
    if hasattr(model, "feature_name_"):
        return list(model.feature_name_)
    return None


# Encode raw row to feature name to float for all model columns
def _encode_row_to_features(raw_row: Dict[str, Any], feature_names: List[str]) -> Dict[str, float]:
    row = _apply_ordinal(raw_row)
    engineered = _engineered_values(row)
    out: Dict[str, float] = {}

    for name in feature_names:
        if name in row and isinstance(row[name], (int, float)):
            out[name] = float(row[name])
            continue
        if name in engineered:
            out[name] = engineered[name]
            continue
        onehot = _parse_onehot_feature(name)
        if onehot is not None:
            col, cat = onehot
            out[name] = _onehot_value_for_feature(col, cat, raw_row)
            continue
        out[name] = 0.0
    return out


# Prepare numeric feature matrix for model prediction
def _prepare_features(data: Dict[str, Any], model: Any) -> pd.DataFrame:
    raw = _build_raw_row(data)
    feature_names = _get_model_feature_names(model)
    if not feature_names:
        row = _apply_ordinal(raw)
        eng = _engineered_values(row)
        numeric = {k: v for k, v in row.items() if isinstance(v, (int, float))}
        numeric.update(eng)
        return pd.DataFrame([numeric]).fillna(0).astype(np.float64)

    encoded = _encode_row_to_features(raw, feature_names)
    df = pd.DataFrame([encoded])[feature_names]
    return df.astype(np.float64)


# Predict severity and probabilities with LightGBM
def predict_with_lightgbm(data: Dict[str, Any]) -> Dict[str, Any]:
    model = get_lightgbm_model()
    if model is None:
        raise RuntimeError(
            f"LightGBM model not available. "
            f"Checked path: outputs/final_lightgbm_model.pkl (from cwd or project root). "
            f"Ensure the file exists and start the backend from the project root (or install joblib)."
        )
    
    try:
        X = _prepare_features(data, model)
        prediction = model.predict(X)[0]
        probabilities = model.predict_proba(X)[0]
        severity_map = {0: "Slight Injury", 1: "Serious Injury"}
        severity = severity_map.get(int(prediction), "Unknown")
        prob_dict = {
            "Slight Injury": float(probabilities[0]),
            "Serious Injury": float(probabilities[1]),
            "Fatal injury": 0.0,
        }
        out = {
            "severity": severity,
            "probabilities": prob_dict,
            "model_used": "LightGBM",
        }
        out["feature_importance"] = get_feature_importance(model)
        return out
    except Exception as e:
        raise RuntimeError(f"LightGBM prediction failed: {str(e)}")


# Predict severity and probabilities with XGBoost
def predict_with_xgboost(data: Dict[str, Any]) -> Dict[str, Any]:
    model = get_xgboost_model()
    if model is None:
        raise RuntimeError(
            f"XGBoost model not available. "
            f"Checked path: outputs/final_xgboost_model.pkl (from cwd or project root). "
            f"Ensure the file exists and start the backend from the project root (or install joblib)."
        )
    
    try:
        X = _prepare_features(data, model)
        prediction = model.predict(X)[0]
        probabilities = model.predict_proba(X)[0]
        severity_map = {0: "Slight Injury", 1: "Serious Injury"}
        severity = severity_map.get(int(prediction), "Unknown")
        prob_dict = {
            "Slight Injury": float(probabilities[0]),
            "Serious Injury": float(probabilities[1]),
            "Fatal injury": 0.0,
        }
        out = {
            "severity": severity,
            "probabilities": prob_dict,
            "model_used": "XGBoost",
        }
        out["feature_importance"] = get_feature_importance(model)
        return out
    except Exception as e:
        raise RuntimeError(f"XGBoost prediction failed: {str(e)}")


# Combine LightGBM prediction with rule based result
def predict_ml_combined_with_rule(data: Dict[str, Any], rule_result: Dict[str, Any]) -> Dict[str, Any]:
    ml_result = predict_with_lightgbm(data)
    
    # Blend ML and rule based probabilities
    combined_probs = {}
    for key in ["Slight Injury", "Serious Injury", "Fatal injury"]:
        ml_prob = ml_result["probabilities"].get(key, 0.0)
        rule_prob = rule_result["probabilities"].get(key, 0.0)
        combined_probs[key] = 0.7 * ml_prob + 0.3 * rule_prob
    
    # Normalize probabilities
    total = sum(combined_probs.values())
    if total > 0:
        combined_probs = {k: v / total for k, v in combined_probs.items()}
    
    # Determine severity from combined probabilities
    severity = max(combined_probs, key=combined_probs.get)
    
    return {
        "severity": severity,
        "probabilities": combined_probs,
        "model_used": "Combined (Rule-Based + LightGBM)",
        "risk_score": rule_result["risk_score"],
        "risk_level": rule_result["risk_level"],
    }
