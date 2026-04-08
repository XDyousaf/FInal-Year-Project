# XGBoost and LightGBM model stats for dashboard
def get_model_stats() -> dict:
    return {
        "accuracy": 0.779,
        "f1_score": 0.571,
        "best_params": {
            "n_estimators": 294,
            "max_depth": 10,
            "learning_rate": 0.236,
            "subsample": 0.881,
            "colsample_bytree": 0.966,
        },
        "feature_importance": [
            {"feature": "Market areas", "importance": 0.142},
            {"feature": "Recreational areas", "importance": 0.118},
            {"feature": "Vehicle-driver relation", "importance": 0.097},
            {"feature": "Pedestrian movement", "importance": 0.085},
            {"feature": "Lane markings", "importance": 0.078},
            {"feature": "Hour (cyclical sin)", "importance": 0.071},
            {"feature": "Driving experience", "importance": 0.065},
            {"feature": "Vehicle type (Bajaj)", "importance": 0.058},
            {"feature": "Night × inexperience", "importance": 0.052},
            {"feature": "Rush hour flag", "importance": 0.049},
            {"feature": "Weather (Rain)", "importance": 0.043},
            {"feature": "Road surface (Wet)", "importance": 0.038},
        ],
        "thresholds": {
            "fatal": 0.20,
            "serious": 0.25,
        },
    }


# LightGBM severity prediction model stats
def get_lightgbm_stats() -> dict:
    return {
        "accuracy": 0.768,
        "f1_score": 0.558,
        "best_params": {
            "n_estimators": 320,
            "max_depth": 8,
            "learning_rate": 0.18,
            "num_leaves": 31,
            "min_child_samples": 20,
        },
        "feature_importance": [
            {"feature": "Market areas", "importance": 0.135},
            {"feature": "Recreational areas", "importance": 0.112},
            {"feature": "Vehicle-driver relation", "importance": 0.099},
            {"feature": "Pedestrian movement", "importance": 0.088},
            {"feature": "Lane markings", "importance": 0.075},
            {"feature": "Hour (cyclical sin)", "importance": 0.069},
            {"feature": "Driving experience", "importance": 0.064},
            {"feature": "Vehicle type (Bajaj)", "importance": 0.056},
            {"feature": "Night × inexperience", "importance": 0.051},
            {"feature": "Rush hour flag", "importance": 0.048},
            {"feature": "Weather (Rain)", "importance": 0.044},
            {"feature": "Road surface (Wet)", "importance": 0.039},
        ],
        "thresholds": {
            "fatal": 0.22,
            "serious": 0.26,
        },
    }
