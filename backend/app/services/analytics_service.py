# Analytics over RTA CSV dataset with cached load
import os
import pandas as pd
import numpy as np
from functools import lru_cache
from typing import Dict, List, Any

CSV_PATH = os.path.join(os.path.dirname(__file__), "..", "..", "..", "Addis_Ababa_city_RTA.csv")


# Load and normalize CSV once then cache
@lru_cache(maxsize=1)
def _load_df() -> pd.DataFrame:
    df = pd.read_csv(CSV_PATH)
    df.columns = df.columns.str.strip()
    df["Accident_severity"] = df["Accident_severity"].str.strip()
    df["Time"] = pd.to_datetime(df["Time"], format="%H:%M:%S", errors="coerce")
    df["Hour"] = df["Time"].dt.hour
    return df


def get_severity_analysis() -> Dict[str, Any]:
    df = _load_df()
    sev = df["Accident_severity"].value_counts().to_dict()
    total = len(df)
    sev_pct = {k: round(v / total * 100, 2) for k, v in sev.items()}

    # By day
    day_order = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
    day_sev = (
        df.groupby(["Day_of_week", "Accident_severity"])
        .size()
        .unstack(fill_value=0)
        .reindex(day_order, fill_value=0)
        .to_dict(orient="index")
    )
    # Convert keys to string
    day_sev_out = {}
    for day, vals in day_sev.items():
        day_sev_out[day] = {str(k): int(v) for k, v in vals.items()}

    # By hour
    hourly = (
        df.groupby(["Hour", "Accident_severity"])
        .size()
        .unstack(fill_value=0)
        .to_dict(orient="index")
    )
    hourly_out = {}
    for hr, vals in hourly.items():
        if not pd.isna(hr):
            hourly_out[int(hr)] = {str(k): int(v) for k, v in vals.items()}

    return {
        "severity_counts": sev,
        "severity_percentages": sev_pct,
        "by_day_of_week": day_sev_out,
        "by_hour": hourly_out,
    }


def get_cause_analysis() -> Dict[str, Any]:
    df = _load_df()

    causes_all = df["Cause_of_accident"].value_counts()
    causes_top20 = causes_all.head(20).to_dict()

    # Cause × severity
    cause_sev = (
        df.groupby(["Cause_of_accident", "Accident_severity"])
        .size()
        .unstack(fill_value=0)
        .head(15)
        .to_dict(orient="index")
    )
    cause_sev_out = {}
    for cause, vals in cause_sev.items():
        cause_sev_out[str(cause)] = {str(k): int(v) for k, v in vals.items()}

    # Pedestrian movement
    ped = df[df["Pedestrian_movement"].notna() & (df["Pedestrian_movement"] != "Not a Pedestrian")]
    ped_dist = ped["Pedestrian_movement"].value_counts().head(10).to_dict()

    return {
        "top_causes": causes_top20,
        "cause_by_severity": cause_sev_out,
        "pedestrian_movement": ped_dist,
    }


def get_vehicle_analysis() -> Dict[str, Any]:
    df = _load_df()

    veh_count = df["Type_of_vehicle"].value_counts().head(15).to_dict()

    # Vehicle by severity
    veh_sev = (
        df.groupby(["Type_of_vehicle", "Accident_severity"])
        .size()
        .unstack(fill_value=0)
        .head(12)
        .to_dict(orient="index")
    )
    veh_sev_out = {str(k): {str(s): int(v) for s, v in vals.items()} for k, vals in veh_sev.items()}

    # Owner type
    owner_dist = df["Owner_of_vehicle"].value_counts().to_dict()

    # Service year
    svc_yr = df["Service_year_of_vehicle"].value_counts().to_dict()

    # Defects
    defect_dist = df["Defect_of_vehicle"].value_counts().to_dict()

    return {
        "vehicle_types": veh_count,
        "vehicle_by_severity": veh_sev_out,
        "owner_types": owner_dist,
        "service_years": svc_yr,
        "defects": defect_dist,
    }


def get_driver_analysis() -> Dict[str, Any]:
    df = _load_df()

    age_dist = df["Age_band_of_driver"].value_counts().to_dict()
    gender_dist = df["Drivers_gender"].value_counts().to_dict()
    exp_dist = df["Driving_experience"].value_counts().to_dict()
    edu_dist = df["Educational_level"].value_counts().to_dict()
    relation_dist = df["Vehicle_driver_relation"].value_counts().to_dict()

    # Age by severity
    age_sev = (
        df.groupby(["Age_band_of_driver", "Accident_severity"])
        .size()
        .unstack(fill_value=0)
        .to_dict(orient="index")
    )
    age_sev_out = {str(k): {str(s): int(v) for s, v in vals.items()} for k, vals in age_sev.items()}

    # Experience by severity
    exp_sev = (
        df.groupby(["Driving_experience", "Accident_severity"])
        .size()
        .unstack(fill_value=0)
        .to_dict(orient="index")
    )
    exp_sev_out = {str(k): {str(s): int(v) for s, v in vals.items()} for k, vals in exp_sev.items()}

    return {
        "age_distribution": age_dist,
        "gender_distribution": gender_dist,
        "experience_distribution": exp_dist,
        "education_distribution": edu_dist,
        "driver_relation": relation_dist,
        "age_by_severity": age_sev_out,
        "experience_by_severity": exp_sev_out,
    }


def get_environment_analysis() -> Dict[str, Any]:
    df = _load_df()

    weather_dist = df["Weather_conditions"].value_counts().to_dict()
    light_dist = df["Light_conditions"].value_counts().to_dict()
    road_surface = df["Road_surface_conditions"].value_counts().to_dict()
    junction_dist = df["Types_of_Junction"].value_counts().to_dict()
    area_dist = df["Area_accident_occured"].value_counts().head(15).to_dict()
    road_align = df["Road_allignment"].value_counts().head(10).to_dict()
    collision_type = df["Type_of_collision"].value_counts().head(10).to_dict()

    # Weather by severity
    w_sev = (
        df.groupby(["Weather_conditions", "Accident_severity"])
        .size()
        .unstack(fill_value=0)
        .to_dict(orient="index")
    )
    w_sev_out = {str(k): {str(s): int(v) for s, v in vals.items()} for k, vals in w_sev.items()}

    return {
        "weather_distribution": weather_dist,
        "light_distribution": light_dist,
        "road_surface": road_surface,
        "junction_types": junction_dist,
        "accident_areas": area_dist,
        "road_alignment": road_align,
        "collision_types": collision_type,
        "weather_by_severity": w_sev_out,
    }


def get_casualty_analysis() -> Dict[str, Any]:
    df = _load_df()

    casualty_class = df["Casualty_class"].value_counts().to_dict()
    casualty_gender = df["Casualty_gender"].value_counts().to_dict()
    casualty_age = df["Age_band_of_casualty"].value_counts().to_dict()
    vehicles_involved = df["Number_of_vehicles_involved"].value_counts().to_dict()

    avg_casualties = round(df["Number_of_casualties"].mean(), 2)
    max_casualties = int(df["Number_of_casualties"].max())
    total_casualties = int(df["Number_of_casualties"].sum())

    return {
        "casualty_class": {str(k): int(v) for k, v in casualty_class.items()},
        "casualty_gender": {str(k): int(v) for k, v in casualty_gender.items()},
        "casualty_age": {str(k): int(v) for k, v in casualty_age.items()},
        "vehicles_involved": {str(k): int(v) for k, v in vehicles_involved.items()},
        "avg_casualties_per_accident": avg_casualties,
        "max_casualties": max_casualties,
        "total_casualties": total_casualties,
    }


def get_kpi_summary() -> Dict[str, Any]:
    df = _load_df()
    total = len(df)
    sev = df["Accident_severity"].value_counts()
    fatal_count = int(sev.get("Fatal injury", 0))
    serious_count = int(sev.get("Serious Injury", 0))
    slight_count = int(sev.get("Slight Injury", 0))
    fatal_rate = round(fatal_count / total * 100, 2)
    serious_rate = round(serious_count / total * 100, 2)

    # Peak hour
    hourly = df.groupby("Hour").size()
    if not hourly.empty and not hourly.isna().all():
        peak_hour = int(hourly.idxmax())
    else:
        peak_hour = 17

    # Most dangerous area
    area_fatal = df[df["Accident_severity"] == "Fatal injury"]["Area_accident_occured"].value_counts()
    top_fatal_area = area_fatal.index[0] if not area_fatal.empty else "Unknown"

    # Most common cause
    top_cause = df["Cause_of_accident"].value_counts().index[0]

    return {
        "total_accidents": total,
        "fatal_accidents": fatal_count,
        "serious_accidents": serious_count,
        "slight_accidents": slight_count,
        "fatality_rate_pct": fatal_rate,
        "serious_injury_rate_pct": serious_rate,
        "peak_hour": peak_hour,
        "most_dangerous_area": str(top_fatal_area),
        "top_cause": top_cause,
        "unique_causes": int(df["Cause_of_accident"].nunique()),
        "unique_vehicle_types": int(df["Type_of_vehicle"].nunique()),
        "unique_areas": int(df["Area_accident_occured"].nunique()),
    }
