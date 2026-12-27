"""
Generate reproducible SYNTHETIC DEMONSTRATION datasets for AI Healthcare Intelligence.

IMPORTANT NOTICE:
The generated CSV files (`sample_weather.csv` and `sample_disease.csv`) contain
SYNTHETIC DEMONSTRATION DATA designed for academic prototyping and VTU B.Tech
evaluation only. They do NOT represent verified epidemiological surveillance records
or real-time weather observations.
"""

from __future__ import annotations

import csv
import math
import random
from pathlib import Path
from typing import Dict, List

DATA_DIR = Path(__file__).resolve().parent

CITIES: Dict[str, Dict[str, float]] = {
    "Mysuru": {
        "state": "Karnataka",
        "lat": 12.2958,
        "lon": 76.6394,
        "base_temp": 24.5,
        "temp_amp": 4.2,
        "base_hum": 66.0,
        "monsoon_rain": 185.0,
        "pop_factor": 0.65,
    },
    "Bengaluru": {
        "state": "Karnataka",
        "lat": 12.9716,
        "lon": 77.5946,
        "base_temp": 23.8,
        "temp_amp": 4.6,
        "base_hum": 64.0,
        "monsoon_rain": 210.0,
        "pop_factor": 1.35,
    },
    "Chennai": {
        "state": "Tamil Nadu",
        "lat": 13.0827,
        "lon": 80.2707,
        "base_temp": 29.0,
        "temp_amp": 4.0,
        "base_hum": 74.0,
        "monsoon_rain": 270.0,
        "pop_factor": 1.25,
    },
    "Mumbai": {
        "state": "Maharashtra",
        "lat": 19.0760,
        "lon": 72.8777,
        "base_temp": 27.6,
        "temp_amp": 3.5,
        "base_hum": 78.0,
        "monsoon_rain": 560.0,
        "pop_factor": 1.60,
    },
    "Delhi": {
        "state": "Delhi NCR",
        "lat": 28.6139,
        "lon": 77.2090,
        "base_temp": 25.0,
        "temp_amp": 10.5,
        "base_hum": 58.0,
        "monsoon_rain": 195.0,
        "pop_factor": 1.75,
    },
    "Hyderabad": {
        "state": "Telangana",
        "lat": 17.3850,
        "lon": 78.4867,
        "base_temp": 27.2,
        "temp_amp": 6.2,
        "base_hum": 60.0,
        "monsoon_rain": 205.0,
        "pop_factor": 1.20,
    },
}

DISEASES = ["Dengue", "Malaria", "Influenza"]


def get_season(month: int) -> str:
    if month in (12, 1, 2):
        return "Winter"
    if month in (3, 4, 5):
        return "Summer"
    if month in (6, 7, 8, 9):
        return "Monsoon"
    return "Post-Monsoon"


def infer_weather_condition(rainfall: float, humidity: float, temp: float) -> str:
    if rainfall >= 220:
        return "Heavy Rain"
    if rainfall >= 90:
        return "Moderate Rain"
    if rainfall >= 25:
        return "Light Showers"
    if humidity >= 78:
        return "Cloudy & Humid"
    if temp >= 32:
        return "Hot & Clear"
    return "Partly Cloudy"


def compute_risk_level(cases: int, disease: str) -> str:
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
    # Influenza
    if cases < 140:
        return "LOW RISK"
    if cases < 290:
        return "MEDIUM RISK"
    return "HIGH RISK"


def generate_datasets(seed: int = 42, years: List[int] | None = None) -> None:
    if years is None:
        years = [2023, 2024, 2025]

    rng = random.Random(seed)
    weather_rows: List[Dict[str, object]] = []
    disease_rows: List[Dict[str, object]] = []

    for city, cfg in CITIES.items():
        city_weather: List[Dict[str, object]] = []

        for year in years:
            year_shift = (year - 2023) * 0.28
            for month in range(1, 13):
                # Temperature peaks around April–May
                phase = 2 * math.pi * (month - 4.5) / 12.0
                temp = cfg["base_temp"] + cfg["temp_amp"] * math.cos(phase) + year_shift + rng.gauss(0, 0.9)
                temp = round(max(11.0, min(41.5, temp)), 1)

                # Rainfall peaks in monsoon (June-Sep); Chennai peaks Oct-Dec
                if city == "Chennai":
                    rain_weights = [18, 12, 10, 15, 38, 52, 92, 118, 132, 240, 295, 145]
                else:
                    rain_weights = [10, 12, 18, 35, 72, 185, 265, 235, 165, 78, 28, 12]
                scale = cfg["monsoon_rain"] / 265.0
                rainfall = max(0.0, rain_weights[month - 1] * scale + rng.gauss(0, 18 * scale))
                rainfall = round(rainfall, 1)

                # Humidity correlates strongly with rainfall
                humidity = cfg["base_hum"] + min(26.0, rainfall * 0.095) - max(0.0, (temp - 29.0) * 1.4) + rng.gauss(0, 3.2)
                humidity = round(max(30.0, min(97.0, humidity)), 1)

                condition = infer_weather_condition(rainfall, humidity, temp)
                record_date = f"{year}-{month:02d}-01"

                w_row = {
                    "location": city,
                    "state": cfg["state"],
                    "date": record_date,
                    "year": year,
                    "month": month,
                    "season": get_season(month),
                    "temperature": temp,
                    "humidity": humidity,
                    "rainfall": rainfall,
                    "weather_condition": condition,
                    "source": "synthetic_demo",
                }
                weather_rows.append(w_row)
                city_weather.append(w_row)

        # Generate correlated disease records per disease using lagged weather + autoregressive trends
        for disease in DISEASES:
            history: List[int] = []
            for idx, w in enumerate(city_weather):
                month = int(w["month"])
                temp = float(w["temperature"])
                hum = float(w["humidity"])
                rain = float(w["rainfall"])

                # Previous month weather drives vector breeding
                prev_w = city_weather[idx - 1] if idx > 0 else w
                prev_rain = float(prev_w["rainfall"])
                prev_hum = float(prev_w["humidity"])

                if disease == "Dengue":
                    # Warm, humid post-rain breeding conditions
                    temp_score = max(0.2, 1.0 - abs(temp - 27.5) / 14.0)
                    weather_drive = (
                        38.0
                        + 0.42 * (0.55 * rain + 0.45 * prev_rain)
                        + 1.65 * max(0.0, hum - 52.0)
                        + 55.0 * temp_score
                    )
                    if month in (7, 8, 9, 10, 11):
                        weather_drive *= 1.38
                elif disease == "Malaria":
                    temp_score = max(0.2, 1.0 - abs(temp - 26.5) / 13.0)
                    weather_drive = (
                        26.0
                        + 0.34 * (0.5 * rain + 0.5 * prev_rain)
                        + 1.25 * max(0.0, prev_hum - 50.0)
                        + 42.0 * temp_score
                    )
                    if month in (6, 7, 8, 9, 10):
                        weather_drive *= 1.34
                else:
                    # Influenza spikes in cooler, humid winter & monsoon transitions
                    cool_drive = max(0.0, (27.5 - temp) * 14.5)
                    weather_drive = 72.0 + cool_drive + 1.45 * max(0.0, hum - 58.0) + 0.14 * rain
                    if month in (11, 12, 1, 2, 7, 8):
                        weather_drive *= 1.28

                prev_1 = float(history[-1]) if history else weather_drive * 0.85
                prev_3 = float(sum(history[-3:]) / len(history[-3:])) if history else prev_1

                raw_cases = (0.62 * weather_drive * cfg["pop_factor"]) + (0.38 * prev_1) + rng.gauss(0, 18.0 * cfg["pop_factor"])
                cases = max(12, int(round(raw_cases)))
                history.append(cases)

                risk_level = compute_risk_level(cases, disease)

                disease_rows.append(
                    {
                        "location": city,
                        "disease": disease,
                        "date": w["date"],
                        "year": w["year"],
                        "month": month,
                        "season": w["season"],
                        "temperature": temp,
                        "humidity": hum,
                        "rainfall": rain,
                        "cases": cases,
                        "prev_month_cases": round(prev_1, 1),
                        "prev_3m_avg_cases": round(prev_3, 1),
                        "risk_level": risk_level,
                        "data_origin": "synthetic_demo",
                    }
                )

    DATA_DIR.mkdir(parents=True, exist_ok=True)

    weather_path = DATA_DIR / "sample_weather.csv"
    with weather_path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(
            f,
            fieldnames=[
                "location",
                "state",
                "date",
                "year",
                "month",
                "season",
                "temperature",
                "humidity",
                "rainfall",
                "weather_condition",
                "source",
            ],
        )
        writer.writeheader()
        writer.writerows(weather_rows)

    disease_path = DATA_DIR / "sample_disease.csv"
    with disease_path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(
            f,
            fieldnames=[
                "location",
                "disease",
                "date",
                "year",
                "month",
                "season",
                "temperature",
                "humidity",
                "rainfall",
                "cases",
                "prev_month_cases",
                "prev_3m_avg_cases",
                "risk_level",
                "data_origin",
            ],
        )
        writer.writeheader()
        writer.writerows(disease_rows)

    print(f"Generated {len(weather_rows)} weather rows -> {weather_path}")
    print(f"Generated {len(disease_rows)} disease rows -> {disease_path}")


if __name__ == "__main__":
    generate_datasets()
