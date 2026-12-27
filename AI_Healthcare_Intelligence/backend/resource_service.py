"""
Healthcare Resource Management & Capacity Planning Service.

All outputs are configurable planning estimates intended for academic
prototype demonstration and NOT medically validated clinical recommendations.
"""

from __future__ import annotations

import math
from typing import Any, Dict

from database.db_connection import save_resource_requirement


def classify_stock_status(required: float, available: float) -> str:
    """
    Classify availability against requirement:
    - Critical Shortage: available < required
    - Low Stock: available covers < 120% of requirement (safety buffer below 20%)
    - Sufficient: available >= 120% of requirement
    """
    if available <= 0:
        return "Critical Shortage"
    if required > available:
        return "Critical Shortage"
    if available < required * 1.2:
        return "Low Stock"
    return "Sufficient"


def calculate_resource_requirements(
    location_name: str,
    disease: str,
    predicted_cases: float,
    total_population: int,
    available_beds: int,
    available_ventilators: int,
    available_medicines: int,
    available_supplies: int = 5000,
    hospitalization_rate: float = 0.22,
    critical_care_rate: float = 0.06,
    medicine_per_patient: float = 14.0,
    supplies_per_patient: float = 4.5,
    persist: bool = True,
) -> Dict[str, Any]:
    """Compute required hospital resources and per-1,000 population capacity ratios."""
    cases = max(0.0, float(predicted_cases))
    pop = max(1, int(total_population))

    # Configurable planning formulas
    required_beds = int(math.ceil(cases * float(hospitalization_rate)))
    required_ventilators = int(math.ceil(cases * float(critical_care_rate)))
    required_medicines = int(math.ceil(cases * float(medicine_per_patient)))
    required_supplies = int(math.ceil(cases * float(supplies_per_patient)))

    # Standard healthcare density metrics per 1,000 people
    beds_per_1000 = round((float(available_beds) / pop) * 1000.0, 2)
    ventilators_per_1000 = round((float(available_ventilators) / pop) * 1000.0, 2)

    result = {
        "location_name": location_name,
        "disease": disease,
        "predicted_cases": round(cases, 1),
        "total_population": pop,
        "required_beds": required_beds,
        "available_beds": int(available_beds),
        "bed_gap": int(available_beds) - required_beds,
        "bed_status": classify_stock_status(required_beds, available_beds),
        "required_ventilators": required_ventilators,
        "available_ventilators": int(available_ventilators),
        "ventilator_gap": int(available_ventilators) - required_ventilators,
        "ventilator_status": classify_stock_status(required_ventilators, available_ventilators),
        "required_medicines": required_medicines,
        "available_medicines": int(available_medicines),
        "medicine_gap": int(available_medicines) - required_medicines,
        "medicine_status": classify_stock_status(required_medicines, available_medicines),
        "required_supplies": required_supplies,
        "available_supplies": int(available_supplies),
        "supplies_gap": int(available_supplies) - required_supplies,
        "supplies_status": classify_stock_status(required_supplies, available_supplies),
        "beds_per_1000": beds_per_1000,
        "ventilators_per_1000": ventilators_per_1000,
        "disclaimer": "Planning estimates only — not medically validated recommendations.",
    }

    if persist:
        save_resource_requirement(result)

    return result
