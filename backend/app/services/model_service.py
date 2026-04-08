# Rule based risk scoring with weights from RTA dataset analysis
import os
import math
from typing import Dict, Any, List, Tuple

# Risk weights from dataset analysis

AGE_RISK = {
    "Under 18": 0.85,
    "18-30": 0.55,
    "31-50": 0.35,
    "Over 51": 0.50,
}

EXPERIENCE_RISK = {
    "No Licence": 0.95,
    "Below 1yr": 0.80,
    "1-2yr": 0.65,
    "2-5yr": 0.45,
    "5-10yr": 0.30,
    "Above 10yr": 0.25,
}

VEHICLE_RISK = {
    "Automobile": 0.40,
    "Motorcycle": 0.75,
    "Bajaj": 0.70,
    "Bicycle": 0.60,
    "Public (> 45 seats)": 0.45,
    "Public (13-45 seats)": 0.42,
    "Public (12 seats)": 0.40,
    "Lorry (41-100Q)": 0.60,
    "Lorry (11-40Q)": 0.55,
    "Long lorry": 0.65,
    "Pick up upto 10Q": 0.50,
    "Stationwagen": 0.38,
    "Ridden horse": 0.50,
    "Special vehicle": 0.55,
    "Turbo": 0.58,
    "Other": 0.50,
}

SERVICE_YEAR_RISK = {
    "Below 1yr": 0.20,
    "1-2yr": 0.25,
    "2-5yrs": 0.35,
    "2-5yr": 0.35,
    "5-10yrs": 0.55,
    "5-10yr": 0.55,
    "Above 10yr": 0.75,
}

WEATHER_RISK = {
    "Normal": 0.30,
    "Raining": 0.65,
    "Raining and Windy": 0.80,
    "Windy": 0.55,
    "Fog or mist": 0.70,
    "Cloudy": 0.40,
    "Snow": 0.85,
    "Other": 0.50,
}

LIGHT_RISK = {
    "Daylight": 0.25,
    "Darkness - lights lit": 0.55,
    "Darkness - lights unlit": 0.80,
    "Darkness - no lighting": 0.85,
}

ROAD_RISK = {
    "Dry": 0.25,
    "Wet or damp": 0.60,
    "Snow": 0.80,
    "Flood over 3cm. deep": 0.90,
    "Other": 0.50,
}

JUNCTION_RISK = {
    "No junction": 0.30,
    "Y Shape": 0.60,
    "T Shape": 0.55,
    "X Shape": 0.65,
    "O Shape": 0.50,
    "Crossing": 0.58,
    "Other": 0.50,
    "Unknown": 0.45,
}

AREA_RISK = {
    "Residential areas": 0.40,
    "Office areas": 0.38,
    "Commercial areas": 0.45,
    "Recreational areas": 0.50,
    "Industrial areas": 0.55,
    "Market areas": 0.60,
    "Rural areas": 0.65,
    "Other": 0.50,
}

TIME_RISK: Dict[int, float] = {}
for h in range(24):
    if 17 <= h < 20:
        TIME_RISK[h] = 0.70   # evening rush
    elif 7 <= h < 10:
        TIME_RISK[h] = 0.60   # morning rush
    elif 22 <= h or h < 5:
        TIME_RISK[h] = 0.75   # late night
    elif 12 <= h < 14:
        TIME_RISK[h] = 0.45   # lunch
    else:
        TIME_RISK[h] = 0.35


def _parse_hour(time_str: str) -> int:
    try:
        parts = time_str.replace(".", ":").split(":")
        return int(parts[0]) % 24
    except Exception:
        return 12


def _get(table: Dict[str, float], key: str, default: float = 0.50) -> float:
    return table.get(key, table.get(str(key), default))


# Compute insurance risk score and severity probabilities
def compute_risk_score(data: Dict[str, Any]) -> Dict[str, Any]:
    hour = _parse_hour(data.get("time", "12:00"))
    age_key = data.get("age_band_of_driver", data.get("Age_band_of_driver", "18-30"))
    exp_key = data.get("driving_experience", data.get("Driving_experience", "1-2yr"))
    veh_key = data.get("type_of_vehicle", data.get("Type_of_vehicle", "Automobile"))
    svc_key = data.get("service_year_of_vehicle", data.get("Service_year_of_vehicle", "1-2yr"))
    weather_key = data.get("weather_conditions", data.get("Weather_conditions", "Normal"))
    light_key = data.get("light_conditions", data.get("Light_conditions", "Daylight"))
    road_key = data.get("road_surface_conditions", data.get("Road_surface_conditions", "Dry"))
    junc_key = data.get("junction_type", data.get("Types_of_Junction", "No junction"))
    area_key = data.get("area_accident_occured", data.get("Area_accident_occured", "Residential areas"))
    n_vehicles = int(data.get("number_of_vehicles", 1))
    n_casualties = int(data.get("number_of_casualties", 1))

    r_age = _get(AGE_RISK, age_key)
    r_exp = _get(EXPERIENCE_RISK, exp_key)
    r_veh = _get(VEHICLE_RISK, veh_key)
    r_svc = _get(SERVICE_YEAR_RISK, svc_key)
    r_weather = _get(WEATHER_RISK, weather_key)
    r_light = _get(LIGHT_RISK, light_key)
    r_road = _get(ROAD_RISK, road_key)
    r_junc = _get(JUNCTION_RISK, junc_key)
    r_area = _get(AREA_RISK, area_key)
    r_time = TIME_RISK.get(hour, 0.40)
    r_vehicles = min((n_vehicles - 1) * 0.05, 0.25)
    r_casualties = min((n_casualties - 1) * 0.04, 0.20)

    # Weighted composite
    weights = {
        "driver_age": 0.08,
        "experience": 0.14,
        "vehicle_type": 0.10,
        "vehicle_age": 0.07,
        "weather": 0.10,
        "light": 0.09,
        "road_surface": 0.08,
        "junction": 0.08,
        "area": 0.09,
        "time_of_day": 0.10,
        "vehicles_involved": 0.04,
        "casualties": 0.03,
    }
    components = {
        "driver_age": r_age,
        "experience": r_exp,
        "vehicle_type": r_veh,
        "vehicle_age": r_svc,
        "weather": r_weather,
        "light": r_light,
        "road_surface": r_road,
        "junction": r_junc,
        "area": r_area,
        "time_of_day": r_time,
        "vehicles_involved": r_vehicles,
        "casualties": r_casualties,
    }
    raw_score = sum(weights[k] * v for k, v in components.items())
    risk_score = round(raw_score * 100, 1)

    # Severity probabilities from dataset
    # Dataset baseline proportions for severity
    base_slight, base_serious, base_fatal = 0.845, 0.110, 0.045

    # Adjust based on risk score
    shift = (raw_score - 0.40) * 0.5
    prob_fatal = max(0.01, min(0.60, base_fatal + shift * 0.5))
    prob_serious = max(0.05, min(0.60, base_serious + shift * 0.8))
    prob_slight = max(0.05, 1.0 - prob_fatal - prob_serious)
    # Normalise
    total_p = prob_slight + prob_serious + prob_fatal
    prob_slight /= total_p
    prob_serious /= total_p
    prob_fatal /= total_p

    # Severity prediction
    use_custom = data.get("use_custom_threshold", True)
    if use_custom:
        if prob_fatal >= 0.20:
            severity = "Fatal injury"
        elif prob_serious >= 0.25:
            severity = "Serious Injury"
        else:
            severity = "Slight Injury"
        threshold_explanation = "Custom thresholds: Fatal≥0.20, Serious≥0.25 (better recall for high-risk cases)"
    else:
        probs = {"Slight Injury": prob_slight, "Serious Injury": prob_serious, "Fatal injury": prob_fatal}
        severity = max(probs, key=probs.get)
        threshold_explanation = "Default mode: argmax of probability vector"

    # Risk level
    if risk_score >= 65:
        risk_level = "Critical"
    elif risk_score >= 48:
        risk_level = "High"
    elif risk_score >= 30:
        risk_level = "Medium"
    else:
        risk_level = "Low"

    # Risk factor explanations
    risk_factors = _build_risk_factors(components, weights)

    # Premium recommendation
    premium_rec = _premium_recommendation(risk_score, veh_key)

    return {
        "severity": severity,
        "risk_score": risk_score,
        "risk_level": risk_level,
        "probabilities": {
            "Slight Injury": round(prob_slight, 4),
            "Serious Injury": round(prob_serious, 4),
            "Fatal injury": round(prob_fatal, 4),
        },
        "risk_factors": risk_factors,
        "premium_recommendation": premium_rec,
        "underwriting_recommendation": _underwriting_rec(risk_level, risk_score),
        "threshold_explanation": threshold_explanation,
        "components": {k: round(v * 100, 1) for k, v in components.items()},
    }


def _build_risk_factors(components: Dict[str, float], weights: Dict[str, float]) -> List[Dict[str, Any]]:
    labels = {
        "driver_age": "Driver Age Group",
        "experience": "Driving Experience",
        "vehicle_type": "Vehicle Type",
        "vehicle_age": "Vehicle Service Age",
        "weather": "Weather Conditions",
        "light": "Lighting Conditions",
        "road_surface": "Road Surface",
        "junction": "Junction Type",
        "area": "Accident Area",
        "time_of_day": "Time of Day",
        "vehicles_involved": "Number of Vehicles",
        "casualties": "Number of Casualties",
    }
    factors = []
    for k, v in sorted(components.items(), key=lambda x: x[1] * weights[x[0]], reverse=True):
        weighted = v * weights[k]
        level = "High" if v >= 0.65 else "Medium" if v >= 0.40 else "Low"
        factors.append({
            "factor": labels[k],
            "raw_score": round(v * 100, 1),
            "weighted_contribution": round(weighted * 100, 1),
            "level": level,
        })
    return factors


# Return annual premium range in ETB from risk score and vehicle type
def _premium_recommendation(risk_score: float, vehicle_type: str) -> Dict[str, Any]:
    base_premiums = {
        "Automobile": 8000,
        "Motorcycle": 5000,
        "Bajaj": 4500,
        "Bicycle": 2000,
        "Public (> 45 seats)": 35000,
        "Public (13-45 seats)": 22000,
        "Public (12 seats)": 15000,
        "Lorry (41-100Q)": 28000,
        "Lorry (11-40Q)": 20000,
        "Long lorry": 32000,
        "Pick up upto 10Q": 12000,
    }
    base = base_premiums.get(vehicle_type, 8000)
    multiplier = 0.6 + (risk_score / 100) * 2.0
    low = round(base * multiplier * 0.9 / 100) * 100
    high = round(base * multiplier * 1.1 / 100) * 100
    loading = round((multiplier - 1.0) * 100, 1)
    return {
        "base_premium_etb": base,
        "risk_loading_pct": max(0, loading),
        "recommended_low_etb": int(low),
        "recommended_high_etb": int(high),
        "currency": "ETB",
    }


def _underwriting_rec(risk_level: str, score: float) -> str:
    recs = {
        "Low": "ACCEPT – Standard terms. No additional loading required. Eligible for No-Claims Discount.",
        "Medium": "ACCEPT WITH CONDITIONS – Apply standard risk loading (10-20%). Request defensive driving certificate if experience < 2 years.",
        "High": "REFER TO SENIOR UNDERWRITER – High-risk profile detected. Apply risk loading (30-50%). Consider exclusion clauses and higher deductible.",
        "Critical": "DECLINE OR SPECIALIST TERMS ONLY – Critical risk score. Escalate to Chief Underwriter. Consider reinsurance arrangement. Minimum 75% risk loading if accepted.",
    }
    return recs.get(risk_level, "REFER FOR MANUAL REVIEW")
