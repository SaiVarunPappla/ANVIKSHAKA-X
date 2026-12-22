"""
ML Engine Module - RandomForest Maintenance Prediction
Vercel-ready inference wrapper
"""

from .predict import predict_failure, predict_maintenance_all_assets

__all__ = ["predict_failure", "predict_maintenance_all_assets"]
