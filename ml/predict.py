"""
predict.py
----------
Load the trained RandomForest model and expose a predict_failure()
function that returns a float probability (0.0–1.0).

Gracefully handles a missing model file by falling back to a heuristic.
"""

import os
import joblib
import numpy as np
import pandas as pd

# -------------------------------------------------------------------
# Paths
# -------------------------------------------------------------------
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
MODEL_PATH = os.path.join(SCRIPT_DIR, "models", "maintenance_model.pkl")

FEATURES = [
    "battery_health", "operating_hours", "mission_count",
    "temperature", "humidity", "vibration_level", "pressure",
]

# -------------------------------------------------------------------
# Load model (lazy)
# -------------------------------------------------------------------
_model = None
_model_loaded = False


def _load_model():
    global _model, _model_loaded
    if _model_loaded:
        return _model
    _model_loaded = True
    if os.path.exists(MODEL_PATH):
        try:
            _model = joblib.load(MODEL_PATH)
            print(f"[ML] Model loaded from {MODEL_PATH}")
        except Exception as e:
            print(f"[ML] WARNING: Could not load model: {e}")
            _model = None
    else:
        print(f"[ML] WARNING: Model file not found at {MODEL_PATH}")
        print("[ML]          Run  python train_model.py  to train the model.")
        print("[ML]          Falling back to heuristic prediction.")
    return _model


def predict_failure(asset_dict: dict) -> float:
    """
    Predict the probability of failure for a single asset.

    Parameters
    ----------
    asset_dict : dict
        Must contain (or default) the 7 features.

    Returns
    -------
    float  — probability between 0.0 and 1.0
    """
    model = _load_model()

    # Build feature DataFrame with proper column names (fixes sklearn warning)
    feature_data = {
        "battery_health": asset_dict.get("battery_health", 80),
        "operating_hours": asset_dict.get("operating_hours", 100),
        "mission_count": asset_dict.get("mission_count", 10),
        "temperature": asset_dict.get("temperature", 30),
        "humidity": asset_dict.get("humidity", 55),
        "vibration_level": asset_dict.get("vibration_level", 3.0),
        "pressure": asset_dict.get("pressure", 1.0),
    }
    feature_df = pd.DataFrame([feature_data], columns=FEATURES)

    if model is not None:
        try:
            proba = model.predict_proba(feature_df)[0]
            # Index 1 = failure class
            return float(proba[1]) if len(proba) > 1 else float(proba[0])
        except Exception as e:
            print(f"[ML] WARNING: Prediction failed: {e}")

    # Heuristic fallback
    prob = 0.0
    if asset_dict.get("battery_health", 80) < 40:
        prob += 0.4
    if asset_dict.get("operating_hours", 100) > 400:
        prob += 0.3
    if asset_dict.get("mission_count", 10) > 50:
        prob += 0.2
    return min(prob, 0.95)


def predict_maintenance_all_assets():
    """
    Query all assets from database and predict maintenance needs.
    
    Returns:
        List of dicts with asset info + maintenance prediction
    
    Educational Note:
    This queries the PostgreSQL database directly and runs ML predictions
    on REAL fleet asset data. Used by maintenance_analyst_node in the graph.
    """
    from database import get_db
    from models import Asset
    
    db = next(get_db())
    try:
        assets = db.query(Asset).all()
        
        predictions = []
        for asset in assets:
            # Build feature dict
            asset_dict = {
                "battery_health": asset.battery_health or 80,
                "operating_hours": asset.operating_hours or 100,
                "mission_count": asset.mission_count or 10,
                "temperature": 30,  # Defaults if not in DB schema
                "humidity": 55,
                "vibration_level": 3.0,
                "pressure": 1.0
            }
            
            # Predict
            failure_prob = predict_failure(asset_dict)
            needs_maintenance = failure_prob > 0.6
            
            predictions.append({
                "asset_id": asset.id,  # Asset uses 'id', not 'asset_id'
                "asset_type": asset.asset_type,
                "asset_name": asset.name,  # Asset uses 'name', not 'asset_name'
                "failure_probability": round(failure_prob, 3),
                "needs_maintenance": needs_maintenance,
                "battery_health": asset.battery_health,
                "operating_hours": asset.operating_hours
            })
        
        return predictions
        
    finally:
        db.close()


# -------------------------------------------------------------------
# Quick CLI test
# -------------------------------------------------------------------
if __name__ == "__main__":
    test_asset = {
        "battery_health": 45,
        "operating_hours": 350,
        "mission_count": 47,
        "temperature": 35,
        "humidity": 60,
        "vibration_level": 5.5,
        "pressure": 1.0,
    }
    p = predict_failure(test_asset)
    print(f"Failure probability: {p:.4f}")
