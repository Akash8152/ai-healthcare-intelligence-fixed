"""
Data preprocessing and time-aware feature engineering for Random Forest models.
"""

from __future__ import annotations

from typing import Dict, List, Tuple

import numpy as np
import pandas as pd

SEASON_MAP: Dict[str, int] = {
    "Winter": 0,
    "Summer": 1,
    "Monsoon": 2,
    "Post-Monsoon": 3,
}

DISEASE_MAP: Dict[str, int] = {
    "Dengue": 0,
    "Malaria": 1,
    "Influenza": 2,
}

RISK_LABELS: List[str] = ["LOW RISK", "MEDIUM RISK", "HIGH RISK"]
RISK_TO_CODE: Dict[str, int] = {label: idx for idx, label in enumerate(RISK_LABELS)}
CODE_TO_RISK: Dict[int, str] = {idx: label for idx, label in enumerate(RISK_LABELS)}

FEATURE_COLUMNS: List[str] = [
    "temperature",
    "rainfall",
    "humidity",
    "month",
    "season_code",
    "disease_code",
    "prev_month_cases",
    "prev_3m_avg_cases",
]


def get_season_from_month(month: int) -> str:
    if month in (12, 1, 2):
        return "Winter"
    if month in (3, 4, 5):
        return "Summer"
    if month in (6, 7, 8, 9):
        return "Monsoon"
    return "Post-Monsoon"


def compute_risk_from_cases(cases: float, disease: str) -> str:
    if disease == "Dengue":
        if cases < 110:
            return "LOW RISK"
        if cases < 240:
            return "MEDIUM RISK"
        return "HIGH RISK"
    if disease == "Malaria":
        if cases < 85:
            return "LOW RISK"
        if cases < 185:
            return "MEDIUM RISK"
        return "HIGH RISK"
    if cases < 140:
        return "LOW RISK"
    if cases < 290:
        return "MEDIUM RISK"
    return "HIGH RISK"


def normalize_dataframe(raw_df: pd.DataFrame) -> pd.DataFrame:
    """
    Standardize column names, handle missing values, compute lag features
    and risk levels when absent. Works with both DB exports and user CSV uploads.
    """
    df = raw_df.copy()
    df.columns = [c.strip().lower() for c in df.columns]

    rename_map = {
        "location_name": "location",
        "record_date": "date",
        "temp": "temperature",
        "rain": "rainfall",
        "hum": "humidity",
        "risk": "risk_level",
    }
    df = df.rename(columns={k: v for k, v in rename_map.items() if k in df.columns})

    required = {"location", "disease", "temperature", "humidity", "rainfall", "cases"}
    missing = required - set(df.columns)
    if missing:
        raise ValueError(f"Dataset is missing required columns: {sorted(missing)}")

    # Parse date / year / month
    if "date" in df.columns:
        df["date"] = pd.to_datetime(df["date"], errors="coerce")
        df["year"] = df["year"] if "year" in df.columns else df["date"].dt.year
        df["month"] = df["month"] if "month" in df.columns else df["date"].dt.month
    else:
        if "year" not in df.columns:
            df["year"] = 2024
        if "month" not in df.columns:
            df["month"] = 1
        df["date"] = pd.to_datetime(
            dict(year=df["year"].astype(int), month=df["month"].astype(int), day=1),
            errors="coerce",
        )

    df = df.dropna(subset=["date", "temperature", "humidity", "rainfall", "cases"]).copy()
    df["year"] = df["year"].astype(int)
    df["month"] = df["month"].astype(int).clip(1, 12)
    df["temperature"] = pd.to_numeric(df["temperature"], errors="coerce")
    df["humidity"] = pd.to_numeric(df["humidity"], errors="coerce")
    df["rainfall"] = pd.to_numeric(df["rainfall"], errors="coerce")
    df["cases"] = pd.to_numeric(df["cases"], errors="coerce").clip(lower=0)

    # Sort chronologically within location & disease for leak-free lag computation
    df = df.sort_values(["location", "disease", "date"]).reset_index(drop=True)

    if "season" not in df.columns:
        df["season"] = df["month"].map(get_season_from_month)

    if "prev_month_cases" not in df.columns:
        df["prev_month_cases"] = (
            df.groupby(["location", "disease"])["cases"]
            .shift(1)
            .fillna(df["cases"])
        )

    if "prev_3m_avg_cases" not in df.columns:
        df["prev_3m_avg_cases"] = (
            df.groupby(["location", "disease"])["cases"]
            .transform(lambda s: s.shift(1).rolling(3, min_periods=1).mean())
            .fillna(df["prev_month_cases"])
        )

    if "risk_level" not in df.columns:
        df["risk_level"] = [
            compute_risk_from_cases(c, d) for c, d in zip(df["cases"], df["disease"])
        ]
    else:
        df["risk_level"] = df["risk_level"].astype(str).str.upper().str.strip()
        df["risk_level"] = df["risk_level"].where(
            df["risk_level"].isin(RISK_LABELS),
            [compute_risk_from_cases(c, d) for c, d in zip(df["cases"], df["disease"])],
        )

    # Encode categorical features numerically for Scikit-learn
    df["season_code"] = df["season"].map(SEASON_MAP).fillna(0).astype(int)
    # Dynamically support additional diseases if user uploads custom CSV
    unknown_diseases = [d for d in df["disease"].unique() if d not in DISEASE_MAP]
    dynamic_disease_map = dict(DISEASE_MAP)
    for d in sorted(unknown_diseases):
        dynamic_disease_map[d] = len(dynamic_disease_map)
    df["disease_code"] = df["disease"].map(dynamic_disease_map).astype(int)
    df["risk_code"] = df["risk_level"].map(RISK_TO_CODE).astype(int)

    # Impute any remaining numeric NaNs with median
    for col in FEATURE_COLUMNS:
        if df[col].isna().any():
            df[col] = df[col].fillna(df[col].median())

    return df


def time_aware_split(
    df: pd.DataFrame,
    test_ratio: float = 0.25,
) -> Tuple[pd.DataFrame, pd.DataFrame]:
    """
    Chronological train/test split to prevent future data leakage.
    The earliest (1 - test_ratio) of timestamps are used for training and the
    most recent timestamps are held out strictly for evaluation.
    """
    ordered = df.sort_values("date").reset_index(drop=True)
    unique_dates = sorted(ordered["date"].unique())

    if len(unique_dates) < 4:
        split_idx = max(1, int(len(ordered) * (1 - test_ratio)))
        return ordered.iloc[:split_idx].copy(), ordered.iloc[split_idx:].copy()

    cutoff_idx = max(1, int(np.floor(len(unique_dates) * (1 - test_ratio))))
    cutoff_date = unique_dates[cutoff_idx]

    train_df = ordered[ordered["date"] < cutoff_date].copy()
    test_df = ordered[ordered["date"] >= cutoff_date].copy()

    if len(test_df) == 0:
        split_idx = max(1, int(len(ordered) * (1 - test_ratio)))
        return ordered.iloc[:split_idx].copy(), ordered.iloc[split_idx:].copy()

    return train_df, test_df


def build_feature_row(
    temperature: float,
    rainfall: float,
    humidity: float,
    month: int,
    disease: str,
    historical_cases: float,
    previous_trend: float,
    disease_map: Dict[str, int] | None = None,
) -> pd.DataFrame:
    """Construct a single-row DataFrame aligned with FEATURE_COLUMNS for inference."""
    d_map = disease_map or DISEASE_MAP
    season = get_season_from_month(month)
    return pd.DataFrame(
        [
            {
                "temperature": float(temperature),
                "rainfall": float(rainfall),
                "humidity": float(humidity),
                "month": int(month),
                "season_code": SEASON_MAP.get(season, 0),
                "disease_code": d_map.get(disease, 0),
                "prev_month_cases": float(historical_cases),
                "prev_3m_avg_cases": float(previous_trend),
            }
        ],
        columns=FEATURE_COLUMNS,
    )
