"""
Prediction interface loading persisted Joblib Random Forest models.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Dict, Tuple

import joblib

from ml_models.preprocessing import (
    CODE_TO_RISK,
    DISEASE_MAP,
    RISK_LABELS,
    build_feature_row,
    get_season_from_month,
)
from ml_models.train_model import CLF_PATH, META_PATH, REG_PATH, train_and_evaluate


def load_artifacts() -> Tuple[Any, Any, Dict[str, Any]]:
    """Load saved classifier, regressor, and metrics JSON. Train automatically if missing."""
    if not (CLF_PATH.exists() and REG_PATH.exists() and META_PATH.exists()):
        metrics = train_and_evaluate()
    else:
        metrics = json.loads(META_PATH.read_text(encoding="utf-8"))

    clf = joblib.load(CLF_PATH)
    reg = joblib.load(REG_PATH)
    return clf, reg, metrics


def get_model_metrics() -> Dict[str, Any]:
    if not META_PATH.exists():
        return train_and_evaluate()
    return json.loads(META_PATH.read_text(encoding="utf-8"))


def predict_disease_outcome(
    temperature: float,
    rainfall: float,
    humidity: float,
    month: int,
    disease: str,
    historical_cases: float,
    previous_trend: float,
) -> Dict[str, Any]:
    """Generate both risk category classification and case count regression prediction."""
    clf, reg, metrics = load_artifacts()
    disease_map = metrics.get("disease_map", DISEASE_MAP)

    X_row = build_feature_row(
        temperature=temperature,
        rainfall=rainfall,
        humidity=humidity,
        month=month,
        disease=disease,
        historical_cases=historical_cases,
        previous_trend=previous_trend,
        disease_map=disease_map,
    )

    risk_code = int(clf.predict(X_row)[0])
    probabilities = clf.predict_proba(X_row)[0]
    predicted_risk = CODE_TO_RISK.get(risk_code, "MEDIUM RISK")

    # Map probabilities safely across RISK_LABELS
    prob_dict = {RISK_LABELS[i]: 0.0 for i in range(len(RISK_LABELS))}
    for cls_idx, p in zip(clf.classes_, probabilities):
        prob_dict[CODE_TO_RISK[int(cls_idx)]] = round(float(p), 4)

    confidence = round(float(max(probabilities)) * 100.0, 1)
    predicted_cases = max(0.0, round(float(reg.predict(X_row)[0]), 1))

    # Tree-level spread as an honest uncertainty interval
    tree_preds = [float(tree.predict(X_row.to_numpy())[0]) for tree in reg.estimators_]
    lower_bound = max(0.0, round(predicted_cases - (sum((x - predicted_cases) ** 2 for x in tree_preds) / len(tree_preds)) ** 0.5, 1))
    upper_bound = round(predicted_cases + (sum((x - predicted_cases) ** 2 for x in tree_preds) / len(tree_preds)) ** 0.5, 1)

    return {
        "disease": disease,
        "month": int(month),
        "season": get_season_from_month(month),
        "predicted_risk": predicted_risk,
        "risk_confidence": confidence,
        "class_probabilities": prob_dict,
        "predicted_cases": predicted_cases,
        "uncertainty_range": (lower_bound, upper_bound),
        "model_origin": metrics.get("data_origin", "synthetic_demo"),
        "trained_at": metrics.get("trained_at", ""),
    }
