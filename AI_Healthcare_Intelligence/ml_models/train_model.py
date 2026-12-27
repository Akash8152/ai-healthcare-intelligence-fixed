"""
Train, evaluate, and persist Random Forest Classifier and Random Forest Regressor models.

Models strictly follow the B.Tech project synopsis:
- RandomForestClassifier -> predicts LOW RISK / MEDIUM RISK / HIGH RISK
- RandomForestRegressor  -> predicts future disease case counts
- Joblib                 -> saves trained models and metadata artifacts
- Time-aware split       -> avoids future-to-past data leakage
"""

from __future__ import annotations

import json
import sys
from datetime import datetime
from pathlib import Path
from typing import Any, Dict

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    mean_absolute_error,
    mean_squared_error,
    precision_score,
    r2_score,
    recall_score,
)

BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from database.db_connection import get_disease_records, init_database
from ml_models.preprocessing import (
    DISEASE_MAP,
    FEATURE_COLUMNS,
    RISK_LABELS,
    normalize_dataframe,
    time_aware_split,
)

SAVED_DIR = Path(__file__).resolve().parent / "saved_models"
CLF_PATH = SAVED_DIR / "rf_risk_classifier.joblib"
REG_PATH = SAVED_DIR / "rf_case_regressor.joblib"
META_PATH = SAVED_DIR / "model_metrics.json"


def train_and_evaluate(
    df: pd.DataFrame | None = None,
    n_estimators: int = 200,
    max_depth: int | None = 12,
    test_ratio: float = 0.25,
    random_state: int = 42,
    data_label: str = "synthetic_demo",
) -> Dict[str, Any]:
    """
    Train both Random Forest models on a time-aware split and save artifacts with Joblib.
    """
    if df is None:
        init_database(seed_if_empty=True)
        rows = get_disease_records()
        if rows:
            df = pd.DataFrame(rows)
            origins = set(df["data_origin"].unique()) if "data_origin" in df.columns else {data_label}
            data_label = "mixed" if len(origins) > 1 else next(iter(origins))
        else:
            csv_path = BASE_DIR / "data" / "sample_disease.csv"
            df = pd.read_csv(csv_path)
            data_label = "synthetic_demo"

    processed = normalize_dataframe(df)
    train_df, test_df = time_aware_split(processed, test_ratio=test_ratio)

    X_train = train_df[FEATURE_COLUMNS]
    X_test = test_df[FEATURE_COLUMNS]
    y_train_clf = train_df["risk_code"]
    y_test_clf = test_df["risk_code"]
    y_train_reg = train_df["cases"]
    y_test_reg = test_df["cases"]

    # Model 1: Random Forest Classifier
    clf = RandomForestClassifier(
        n_estimators=n_estimators,
        max_depth=max_depth,
        min_samples_split=3,
        min_samples_leaf=2,
        class_weight="balanced",
        random_state=random_state,
        n_jobs=-1,
    )
    clf.fit(X_train, y_train_clf)
    y_pred_clf = clf.predict(X_test)

    accuracy = float(accuracy_score(y_test_clf, y_pred_clf))
    precision = float(precision_score(y_test_clf, y_pred_clf, average="weighted", zero_division=0))
    recall = float(recall_score(y_test_clf, y_pred_clf, average="weighted", zero_division=0))
    f1 = float(f1_score(y_test_clf, y_pred_clf, average="weighted", zero_division=0))
    cm = confusion_matrix(y_test_clf, y_pred_clf, labels=[0, 1, 2]).tolist()

    # Model 2: Random Forest Regressor
    reg = RandomForestRegressor(
        n_estimators=n_estimators,
        max_depth=max_depth,
        min_samples_split=3,
        min_samples_leaf=2,
        random_state=random_state,
        n_jobs=-1,
    )
    reg.fit(X_train, y_train_reg)
    y_pred_reg = reg.predict(X_test)

    mae = float(mean_absolute_error(y_test_reg, y_pred_reg))
    mse = float(mean_squared_error(y_test_reg, y_pred_reg))
    rmse = float(np.sqrt(mse))
    r2 = float(r2_score(y_test_reg, y_pred_reg))

    # Build disease encoding map including any user-uploaded diseases
    disease_map = dict(DISEASE_MAP)
    for d in sorted(processed["disease"].unique()):
        if d not in disease_map:
            disease_map[d] = len(disease_map)

    clf_importance = {
        feat: round(float(val), 4)
        for feat, val in sorted(
            zip(FEATURE_COLUMNS, clf.feature_importances_), key=lambda x: x[1], reverse=True
        )
    }
    reg_importance = {
        feat: round(float(val), 4)
        for feat, val in sorted(
            zip(FEATURE_COLUMNS, reg.feature_importances_), key=lambda x: x[1], reverse=True
        )
    }

    # Save holdout sample for Actual vs Predicted diagnostic visualization
    holdout_df = test_df[["location", "disease", "date", "cases", "risk_level"]].copy()
    holdout_df["date"] = holdout_df["date"].dt.strftime("%Y-%m-%d")
    holdout_df["predicted_cases"] = np.round(y_pred_reg, 1)
    holdout_df["predicted_risk"] = [RISK_LABELS[int(i)] for i in y_pred_clf]

    SAVED_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump(clf, CLF_PATH)
    joblib.dump(reg, REG_PATH)

    metrics: Dict[str, Any] = {
        "trained_at": datetime.now().isoformat(timespec="seconds"),
        "data_origin": data_label,
        "split_strategy": "Time-Aware Chronological Split (No Future Data Leakage)",
        "total_samples": int(len(processed)),
        "train_samples": int(len(train_df)),
        "test_samples": int(len(test_df)),
        "train_date_range": f"{train_df['date'].min().strftime('%Y-%m')} to {train_df['date'].max().strftime('%Y-%m')}",
        "test_date_range": f"{test_df['date'].min().strftime('%Y-%m')} to {test_df['date'].max().strftime('%Y-%m')}",
        "features": FEATURE_COLUMNS,
        "diseases_supported": sorted(disease_map.keys()),
        "disease_map": disease_map,
        "hyperparameters": {
            "n_estimators": n_estimators,
            "max_depth": max_depth,
            "random_state": random_state,
            "test_ratio": test_ratio,
        },
        "classifier": {
            "algorithm": "RandomForestClassifier",
            "accuracy": round(accuracy, 4),
            "precision": round(precision, 4),
            "recall": round(recall, 4),
            "f1_score": round(f1, 4),
            "confusion_matrix": cm,
            "labels": RISK_LABELS,
            "feature_importance": clf_importance,
        },
        "regressor": {
            "algorithm": "RandomForestRegressor",
            "mae": round(mae, 2),
            "mse": round(mse, 2),
            "rmse": round(rmse, 2),
            "r2_score": round(r2, 4),
            "feature_importance": reg_importance,
        },
        "holdout_preview": holdout_df.tail(60).to_dict(orient="records"),
        "disclaimer": (
            "Synthetic demonstration metrics — not a clinically validated medical model."
            if data_label == "synthetic_demo"
            else "Trained on user-supplied or combined dataset — validate independently before clinical use."
        ),
    }

    META_PATH.write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    return metrics


if __name__ == "__main__":
    result = train_and_evaluate()
    print("Training complete! Saved models to:", SAVED_DIR)
    print("Classifier Metrics:", result["classifier"]["accuracy"], "F1:", result["classifier"]["f1_score"])
    print("Regressor Metrics: MAE =", result["regressor"]["mae"], "RMSE =", result["regressor"]["rmse"], "R2 =", result["regressor"]["r2_score"])
