"""
Disease Analytics & CSV Ingestion Service.
"""

from __future__ import annotations

from typing import Any, Dict, List

import pandas as pd

from database.db_connection import get_disease_records, insert_disease_record
from ml_models.preprocessing import normalize_dataframe


def load_disease_dataframe(
    location: str = "All",
    disease: str = "All",
    start_date: str | None = None,
    end_date: str | None = None,
) -> pd.DataFrame:
    rows = get_disease_records(
        location_name=location,
        disease=disease,
        start_date=start_date,
        end_date=end_date,
    )
    if not rows:
        return pd.DataFrame()
    df = pd.DataFrame(rows)
    df["record_date"] = pd.to_datetime(df["record_date"])
    return df


def get_latest_disease_context(location: str, disease: str) -> Dict[str, float]:
    """Return most recent historical cases, 3-month rolling trend, and latest weather stats."""
    df = load_disease_dataframe(location=location, disease=disease)
    if df.empty:
        return {
            "latest_cases": 110.0,
            "prev_3m_avg": 105.0,
            "avg_temp": 26.0,
            "avg_humidity": 68.0,
            "avg_rainfall": 85.0,
            "growth_rate_pct": 0.0,
        }
    df = df.sort_values("record_date")
    latest = df.iloc[-1]
    prev_3m = float(df["cases"].tail(3).mean())
    prev_val = float(df.iloc[-2]["cases"]) if len(df) >= 2 else float(latest["cases"])
    growth = ((float(latest["cases"]) - prev_val) / max(1.0, prev_val)) * 100.0
    return {
        "latest_cases": float(latest["cases"]),
        "prev_3m_avg": round(prev_3m, 1),
        "avg_temp": round(float(latest["temperature"]), 1),
        "avg_humidity": round(float(latest["humidity"]), 1),
        "avg_rainfall": round(float(latest["rainfall"]), 1),
        "growth_rate_pct": round(growth, 1),
    }


def get_seasonal_summary(df: pd.DataFrame) -> pd.DataFrame:
    if df.empty:
        return pd.DataFrame()
    return (
        df.groupby(["season", "disease"], as_index=False)
        .agg(
            avg_cases=("cases", "mean"),
            total_cases=("cases", "sum"),
            avg_temp=("temperature", "mean"),
            avg_humidity=("humidity", "mean"),
            avg_rainfall=("rainfall", "mean"),
        )
        .round(1)
    )


def get_available_diseases() -> List[str]:
    df = load_disease_dataframe()
    if df.empty:
        return ["Dengue", "Malaria", "Influenza"]
    return sorted(df["disease"].unique().tolist())


def ingest_uploaded_disease_csv(uploaded_df: pd.DataFrame, data_origin: str = "user_upload") -> Dict[str, Any]:
    """Validate, normalize, and persist user-uploaded historical disease CSV into SQLite."""
    normalized = normalize_dataframe(uploaded_df)
    inserted = 0
    for _, row in normalized.iterrows():
        insert_disease_record(
            {
                "location_name": str(row["location"]),
                "disease": str(row["disease"]),
                "record_date": row["date"].strftime("%Y-%m-%d"),
                "year": int(row["year"]),
                "month": int(row["month"]),
                "season": str(row["season"]),
                "temperature": float(row["temperature"]),
                "humidity": float(row["humidity"]),
                "rainfall": float(row["rainfall"]),
                "cases": int(round(float(row["cases"]))),
                "prev_month_cases": float(row["prev_month_cases"]),
                "prev_3m_avg_cases": float(row["prev_3m_avg_cases"]),
                "risk_level": str(row["risk_level"]),
                "data_origin": data_origin,
            }
        )
        inserted += 1
    return {
        "inserted_rows": inserted,
        "locations": sorted(normalized["location"].unique().tolist()),
        "diseases": sorted(normalized["disease"].unique().tolist()),
    }
