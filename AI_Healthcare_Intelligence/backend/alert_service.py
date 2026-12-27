"""
Intelligent Alert Management Service.

Evaluates disease risk predictions, surge increases, hospital bed shortages,
ventilator shortages, and medicine/supply levels using GREEN / YELLOW / RED levels.
Persists alerts in SQLite.
"""

from __future__ import annotations

from typing import Any, Dict, List

from database.db_connection import clear_active_alerts_for_context, insert_alert


def evaluate_and_store_alerts(
    location_name: str,
    disease: str,
    predicted_risk: str,
    predicted_cases: float,
    historical_cases: float,
    resources: Dict[str, Any],
    surge_warning_pct: float = 15.0,
    surge_critical_pct: float = 35.0,
) -> List[Dict[str, Any]]:
    """Generate rule-based alerts from prediction and capacity results, storing them in SQLite."""
    clear_active_alerts_for_context(location_name, disease)
    generated: List[Dict[str, Any]] = []

    # 1. Disease risk level alert
    if predicted_risk == "HIGH RISK":
        generated.append(
            {
                "location_name": location_name,
                "disease": disease,
                "alert_type": "Disease Risk",
                "alert_level": "RED",
                "title": f"High {disease} Risk Predicted",
                "message": f"Random Forest Classifier predicts HIGH RISK ({predicted_cases:.0f} projected cases) for {location_name}.",
                "metric_value": predicted_cases,
                "threshold_value": historical_cases,
            }
        )
    elif predicted_risk == "MEDIUM RISK":
        generated.append(
            {
                "location_name": location_name,
                "disease": disease,
                "alert_type": "Disease Risk",
                "alert_level": "YELLOW",
                "title": f"Elevated {disease} Risk",
                "message": f"Moderate transmission risk predicted for {disease} in {location_name} ({predicted_cases:.0f} cases).",
                "metric_value": predicted_cases,
                "threshold_value": historical_cases,
            }
        )
    else:
        generated.append(
            {
                "location_name": location_name,
                "disease": disease,
                "alert_type": "Disease Risk",
                "alert_level": "GREEN",
                "title": f"Normal {disease} Risk",
                "message": f"Projected {disease} cases ({predicted_cases:.0f}) remain in LOW RISK range for {location_name}.",
                "metric_value": predicted_cases,
                "threshold_value": historical_cases,
            }
        )

    # 2. Case surge increase alert
    if historical_cases > 0:
        pct_change = ((predicted_cases - historical_cases) / historical_cases) * 100.0
        if pct_change >= surge_critical_pct:
            generated.append(
                {
                    "location_name": location_name,
                    "disease": disease,
                    "alert_type": "Case Surge",
                    "alert_level": "RED",
                    "title": f"Critical Surge (+{pct_change:.1f}%) Projected",
                    "message": f"Predicted cases ({predicted_cases:.0f}) exceed previous baseline ({historical_cases:.0f}) by {pct_change:.1f}%.",
                    "metric_value": round(pct_change, 1),
                    "threshold_value": surge_critical_pct,
                }
            )
        elif pct_change >= surge_warning_pct:
            generated.append(
                {
                    "location_name": location_name,
                    "disease": disease,
                    "alert_type": "Case Surge",
                    "alert_level": "YELLOW",
                    "title": f"Upward Case Trend (+{pct_change:.1f}%)",
                    "message": f"Predicted {disease} load shows a {pct_change:.1f}% increase over the previous period.",
                    "metric_value": round(pct_change, 1),
                    "threshold_value": surge_warning_pct,
                }
            )

    # 3. Hospital beds, ventilators, and medicine stock checks
    checks = [
        ("Hospital Beds", resources["required_beds"], resources["available_beds"], resources["bed_status"]),
        ("Ventilators", resources["required_ventilators"], resources["available_ventilators"], resources["ventilator_status"]),
        ("Medicine Stock", resources["required_medicines"], resources["available_medicines"], resources["medicine_status"]),
    ]

    for label, req, avail, status in checks:
        if status == "Critical Shortage":
            generated.append(
                {
                    "location_name": location_name,
                    "disease": disease,
                    "alert_type": label,
                    "alert_level": "RED",
                    "title": f"Critical {label} Shortage",
                    "message": f"Required {label.lower()} ({req:,}) exceed available capacity ({avail:,}) in {location_name}. Deficit: {req - avail:,}.",
                    "metric_value": float(req),
                    "threshold_value": float(avail),
                }
            )
        elif status == "Low Stock":
            generated.append(
                {
                    "location_name": location_name,
                    "disease": disease,
                    "alert_type": label,
                    "alert_level": "YELLOW",
                    "title": f"Low {label} Buffer",
                    "message": f"Available {label.lower()} ({avail:,}) are below the 20% safety buffer above estimated demand ({req:,}).",
                    "metric_value": float(req),
                    "threshold_value": float(avail),
                }
            )

    for alert in generated:
        alert["id"] = insert_alert(alert)

    return generated
