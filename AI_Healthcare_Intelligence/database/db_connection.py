"""
SQLite Database Layer for AI Healthcare Intelligence.

Separates all SQL / CRUD operations cleanly from Streamlit frontend code.
Automatically creates tables and seeds sample locations, hospital resources,
and synthetic demonstration CSV data on first run.
"""

from __future__ import annotations

import csv
import sqlite3
from pathlib import Path
from typing import Any, Dict, List, Optional

BASE_DIR = Path(__file__).resolve().parent.parent
DB_PATH = BASE_DIR / "database" / "healthcare_intelligence.db"
SCHEMA_PATH = BASE_DIR / "database" / "schema.sql"
DATA_DIR = BASE_DIR / "data"

DEFAULT_LOCATIONS = [
    ("Mysuru", "Karnataka", 12.2958, 76.6394, 1_250_000, 1450, 92, 18000, 6200),
    ("Bengaluru", "Karnataka", 12.9716, 77.5946, 13_200_000, 14800, 880, 145000, 48000),
    ("Chennai", "Tamil Nadu", 13.0827, 80.2707, 11_500_000, 12900, 740, 128000, 42000),
    ("Mumbai", "Maharashtra", 19.0760, 72.8777, 20_900_000, 21500, 1240, 210000, 75000),
    ("Delhi", "Delhi NCR", 28.6139, 77.2090, 32_900_000, 29400, 1680, 290000, 98000),
    ("Hyderabad", "Telangana", 17.3850, 78.4867, 10_800_000, 11600, 660, 112000, 39000),
]


def get_connection() -> sqlite3.Connection:
    """Return a SQLite connection configured with row factory and foreign keys."""
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_database(seed_if_empty: bool = True) -> None:
    """Create schema tables if missing and seed default synthetic demonstration data."""
    conn = get_connection()
    try:
        schema_sql = SCHEMA_PATH.read_text(encoding="utf-8")
        conn.executescript(schema_sql)
        conn.commit()

        if seed_if_empty:
            _seed_locations_and_resources(conn)
            _seed_weather_from_csv(conn)
            _seed_disease_from_csv(conn)
    finally:
        conn.close()


def _seed_locations_and_resources(conn: sqlite3.Connection) -> None:
    for name, state, lat, lon, pop, beds, vents, meds, supplies in DEFAULT_LOCATIONS:
        conn.execute(
            """
            INSERT OR IGNORE INTO locations (name, state, latitude, longitude, population)
            VALUES (?, ?, ?, ?, ?)
            """,
            (name, state, lat, lon, pop),
        )
        conn.execute(
            """
            INSERT OR IGNORE INTO hospital_resources (
                location_name, total_population, available_beds, available_ventilators,
                available_medicines, available_supplies, hospitalization_rate,
                critical_care_rate, medicine_per_patient, supplies_per_patient
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (name, pop, beds, vents, meds, supplies, 0.22, 0.06, 14.0, 4.5),
        )
    conn.commit()


def _seed_weather_from_csv(conn: sqlite3.Connection) -> None:
    count = conn.execute("SELECT COUNT(*) FROM weather_records").fetchone()[0]
    if count > 0:
        return

    csv_path = DATA_DIR / "sample_weather.csv"
    if not csv_path.exists():
        return

    with csv_path.open("r", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))

    conn.executemany(
        """
        INSERT INTO weather_records (
            location_name, record_date, year, month, temperature,
            humidity, rainfall, weather_condition, source
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        [
            (
                r["location"],
                r["date"],
                int(r["year"]),
                int(r["month"]),
                float(r["temperature"]),
                float(r["humidity"]),
                float(r["rainfall"]),
                r.get("weather_condition", "Partly Cloudy"),
                r.get("source", "synthetic_demo"),
            )
            for r in rows
        ],
    )
    conn.commit()


def _seed_disease_from_csv(conn: sqlite3.Connection) -> None:
    count = conn.execute("SELECT COUNT(*) FROM historical_disease_records").fetchone()[0]
    if count > 0:
        return

    csv_path = DATA_DIR / "sample_disease.csv"
    if not csv_path.exists():
        return

    with csv_path.open("r", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))

    conn.executemany(
        """
        INSERT INTO historical_disease_records (
            location_name, disease, record_date, year, month, season,
            temperature, humidity, rainfall, cases, prev_month_cases,
            prev_3m_avg_cases, risk_level, data_origin
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        [
            (
                r["location"],
                r["disease"],
                r["date"],
                int(r["year"]),
                int(r["month"]),
                r["season"],
                float(r["temperature"]),
                float(r["humidity"]),
                float(r["rainfall"]),
                int(float(r["cases"])),
                float(r["prev_month_cases"]),
                float(r["prev_3m_avg_cases"]),
                r["risk_level"],
                r.get("data_origin", "synthetic_demo"),
            )
            for r in rows
        ],
    )
    conn.commit()


def _rows_to_dicts(rows: List[sqlite3.Row]) -> List[Dict[str, Any]]:
    return [dict(row) for row in rows]


# -----------------------------------------------------------------------------
# 1. Locations CRUD
# -----------------------------------------------------------------------------
def get_locations() -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute("SELECT * FROM locations ORDER BY name ASC").fetchall()
        return _rows_to_dicts(rows)


def upsert_location(
    name: str, state: str, latitude: float, longitude: float, population: int
) -> None:
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO locations (name, state, latitude, longitude, population)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(name) DO UPDATE SET
                state=excluded.state,
                latitude=excluded.latitude,
                longitude=excluded.longitude,
                population=excluded.population
            """,
            (name.strip(), state.strip(), float(latitude), float(longitude), int(population)),
        )
        conn.execute(
            """
            INSERT OR IGNORE INTO hospital_resources (
                location_name, total_population, available_beds, available_ventilators,
                available_medicines, available_supplies
            ) VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                name.strip(),
                int(population),
                max(100, int(population * 0.0012)),
                max(10, int(population * 0.00007)),
                max(1000, int(population * 0.01)),
                max(500, int(population * 0.003)),
            ),
        )
        conn.commit()


def delete_location(location_name: str) -> None:
    with get_connection() as conn:
        conn.execute("DELETE FROM locations WHERE name = ?", (location_name,))
        conn.commit()


# -----------------------------------------------------------------------------
# 2. Weather Records CRUD
# -----------------------------------------------------------------------------
def get_weather_records(location_name: Optional[str] = None) -> List[Dict[str, Any]]:
    with get_connection() as conn:
        if location_name and location_name != "All":
            rows = conn.execute(
                "SELECT * FROM weather_records WHERE location_name = ? ORDER BY record_date ASC",
                (location_name,),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM weather_records ORDER BY record_date ASC, location_name ASC"
            ).fetchall()
        return _rows_to_dicts(rows)


def insert_weather_record(
    location_name: str,
    record_date: str,
    year: int,
    month: int,
    temperature: float,
    humidity: float,
    rainfall: float,
    weather_condition: str = "Partly Cloudy",
    source: str = "open_meteo_api",
) -> int:
    with get_connection() as conn:
        cur = conn.execute(
            """
            INSERT INTO weather_records (
                location_name, record_date, year, month, temperature,
                humidity, rainfall, weather_condition, source
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                location_name,
                record_date,
                int(year),
                int(month),
                float(temperature),
                float(humidity),
                float(rainfall),
                weather_condition,
                source,
            ),
        )
        conn.commit()
        return int(cur.lastrowid)


def delete_weather_record(record_id: int) -> None:
    with get_connection() as conn:
        conn.execute("DELETE FROM weather_records WHERE id = ?", (int(record_id),))
        conn.commit()


# -----------------------------------------------------------------------------
# 3. Historical Disease Records CRUD
# -----------------------------------------------------------------------------
def get_disease_records(
    location_name: Optional[str] = None,
    disease: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
) -> List[Dict[str, Any]]:
    clauses: List[str] = []
    params: List[Any] = []

    if location_name and location_name != "All":
        clauses.append("location_name = ?")
        params.append(location_name)
    if disease and disease != "All":
        clauses.append("disease = ?")
        params.append(disease)
    if start_date:
        clauses.append("record_date >= ?")
        params.append(start_date)
    if end_date:
        clauses.append("record_date <= ?")
        params.append(end_date)

    where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    query = f"SELECT * FROM historical_disease_records {where} ORDER BY record_date ASC, location_name ASC"

    with get_connection() as conn:
        rows = conn.execute(query, params).fetchall()
        return _rows_to_dicts(rows)


def insert_disease_record(record: Dict[str, Any]) -> int:
    with get_connection() as conn:
        cur = conn.execute(
            """
            INSERT INTO historical_disease_records (
                location_name, disease, record_date, year, month, season,
                temperature, humidity, rainfall, cases, prev_month_cases,
                prev_3m_avg_cases, risk_level, data_origin
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                record["location_name"],
                record["disease"],
                record["record_date"],
                int(record["year"]),
                int(record["month"]),
                record["season"],
                float(record["temperature"]),
                float(record["humidity"]),
                float(record["rainfall"]),
                int(record["cases"]),
                float(record.get("prev_month_cases", 0)),
                float(record.get("prev_3m_avg_cases", 0)),
                record["risk_level"],
                record.get("data_origin", "user_upload"),
            ),
        )
        conn.commit()
        return int(cur.lastrowid)


def update_disease_record(record_id: int, cases: int, risk_level: str) -> None:
    with get_connection() as conn:
        conn.execute(
            "UPDATE historical_disease_records SET cases = ?, risk_level = ? WHERE id = ?",
            (int(cases), risk_level, int(record_id)),
        )
        conn.commit()


def delete_disease_record(record_id: int) -> None:
    with get_connection() as conn:
        conn.execute("DELETE FROM historical_disease_records WHERE id = ?", (int(record_id),))
        conn.commit()


# -----------------------------------------------------------------------------
# 4. Prediction Results CRUD
# -----------------------------------------------------------------------------
def save_prediction(payload: Dict[str, Any]) -> int:
    with get_connection() as conn:
        cur = conn.execute(
            """
            INSERT INTO prediction_results (
                location_name, disease, forecast_month, season, temperature,
                humidity, rainfall, historical_cases, previous_trend,
                predicted_risk, risk_confidence, predicted_cases,
                model_version, data_source
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                payload["location_name"],
                payload["disease"],
                int(payload["forecast_month"]),
                payload["season"],
                float(payload["temperature"]),
                float(payload["humidity"]),
                float(payload["rainfall"]),
                float(payload["historical_cases"]),
                float(payload["previous_trend"]),
                payload["predicted_risk"],
                float(payload.get("risk_confidence", 0.0)),
                float(payload["predicted_cases"]),
                payload.get("model_version", "RandomForest_v1"),
                payload.get("data_source", "synthetic_demo"),
            ),
        )
        conn.commit()
        return int(cur.lastrowid)


def get_predictions(location_name: Optional[str] = None, limit: int = 100) -> List[Dict[str, Any]]:
    with get_connection() as conn:
        if location_name and location_name != "All":
            rows = conn.execute(
                "SELECT * FROM prediction_results WHERE location_name = ? ORDER BY created_at DESC LIMIT ?",
                (location_name, int(limit)),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM prediction_results ORDER BY created_at DESC LIMIT ?",
                (int(limit),),
            ).fetchall()
        return _rows_to_dicts(rows)


def delete_prediction(prediction_id: int) -> None:
    with get_connection() as conn:
        conn.execute("DELETE FROM prediction_results WHERE id = ?", (int(prediction_id),))
        conn.commit()


# -----------------------------------------------------------------------------
# 5. Hospital Resources CRUD
# -----------------------------------------------------------------------------
def get_hospital_resources(location_name: str) -> Optional[Dict[str, Any]]:
    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM hospital_resources WHERE location_name = ?",
            (location_name,),
        ).fetchone()
        return dict(row) if row else None


def get_all_hospital_resources() -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT * FROM hospital_resources ORDER BY location_name ASC"
        ).fetchall()
        return _rows_to_dicts(rows)


def update_hospital_resources(location_name: str, data: Dict[str, Any]) -> None:
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO hospital_resources (
                location_name, total_population, available_beds, available_ventilators,
                available_medicines, available_supplies, hospitalization_rate,
                critical_care_rate, medicine_per_patient, supplies_per_patient, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
            ON CONFLICT(location_name) DO UPDATE SET
                total_population=excluded.total_population,
                available_beds=excluded.available_beds,
                available_ventilators=excluded.available_ventilators,
                available_medicines=excluded.available_medicines,
                available_supplies=excluded.available_supplies,
                hospitalization_rate=excluded.hospitalization_rate,
                critical_care_rate=excluded.critical_care_rate,
                medicine_per_patient=excluded.medicine_per_patient,
                supplies_per_patient=excluded.supplies_per_patient,
                updated_at=CURRENT_TIMESTAMP
            """,
            (
                location_name,
                int(data["total_population"]),
                int(data["available_beds"]),
                int(data["available_ventilators"]),
                int(data["available_medicines"]),
                int(data.get("available_supplies", 5000)),
                float(data["hospitalization_rate"]),
                float(data["critical_care_rate"]),
                float(data["medicine_per_patient"]),
                float(data.get("supplies_per_patient", 4.0)),
            ),
        )
        conn.commit()


# -----------------------------------------------------------------------------
# 6. Resource Requirements CRUD
# -----------------------------------------------------------------------------
def save_resource_requirement(req: Dict[str, Any]) -> int:
    with get_connection() as conn:
        cur = conn.execute(
            """
            INSERT INTO resource_requirements (
                location_name, disease, predicted_cases,
                required_beds, available_beds, bed_status,
                required_ventilators, available_ventilators, ventilator_status,
                required_medicines, available_medicines, medicine_status,
                required_supplies, available_supplies, supplies_status,
                beds_per_1000, ventilators_per_1000
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                req["location_name"],
                req["disease"],
                float(req["predicted_cases"]),
                int(req["required_beds"]),
                int(req["available_beds"]),
                req["bed_status"],
                int(req["required_ventilators"]),
                int(req["available_ventilators"]),
                req["ventilator_status"],
                int(req["required_medicines"]),
                int(req["available_medicines"]),
                req["medicine_status"],
                int(req["required_supplies"]),
                int(req["available_supplies"]),
                req["supplies_status"],
                float(req["beds_per_1000"]),
                float(req["ventilators_per_1000"]),
            ),
        )
        conn.commit()
        return int(cur.lastrowid)


def get_resource_requirements(location_name: Optional[str] = None, limit: int = 50) -> List[Dict[str, Any]]:
    with get_connection() as conn:
        if location_name and location_name != "All":
            rows = conn.execute(
                "SELECT * FROM resource_requirements WHERE location_name = ? ORDER BY calculated_at DESC LIMIT ?",
                (location_name, int(limit)),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM resource_requirements ORDER BY calculated_at DESC LIMIT ?",
                (int(limit),),
            ).fetchall()
        return _rows_to_dicts(rows)


# -----------------------------------------------------------------------------
# 7. Alerts CRUD
# -----------------------------------------------------------------------------
def insert_alert(alert: Dict[str, Any]) -> int:
    with get_connection() as conn:
        cur = conn.execute(
            """
            INSERT INTO alerts (
                location_name, disease, alert_type, alert_level,
                title, message, metric_value, threshold_value, is_resolved
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
            """,
            (
                alert["location_name"],
                alert["disease"],
                alert["alert_type"],
                alert["alert_level"],
                alert["title"],
                alert["message"],
                alert.get("metric_value"),
                alert.get("threshold_value"),
            ),
        )
        conn.commit()
        return int(cur.lastrowid)


def get_alerts(
    location_name: Optional[str] = None,
    level: Optional[str] = None,
    include_resolved: bool = True,
) -> List[Dict[str, Any]]:
    clauses: List[str] = []
    params: List[Any] = []

    if location_name and location_name != "All":
        clauses.append("location_name = ?")
        params.append(location_name)
    if level and level != "All":
        clauses.append("alert_level = ?")
        params.append(level)
    if not include_resolved:
        clauses.append("is_resolved = 0")

    where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    query = f"SELECT * FROM alerts {where} ORDER BY created_at DESC"

    with get_connection() as conn:
        rows = conn.execute(query, params).fetchall()
        return _rows_to_dicts(rows)


def set_alert_resolved(alert_id: int, resolved: bool = True) -> None:
    with get_connection() as conn:
        conn.execute(
            "UPDATE alerts SET is_resolved = ? WHERE id = ?",
            (1 if resolved else 0, int(alert_id)),
        )
        conn.commit()


def delete_alert(alert_id: int) -> None:
    with get_connection() as conn:
        conn.execute("DELETE FROM alerts WHERE id = ?", (int(alert_id),))
        conn.commit()


def clear_active_alerts_for_context(location_name: str, disease: str) -> None:
    with get_connection() as conn:
        conn.execute(
            "DELETE FROM alerts WHERE location_name = ? AND disease = ? AND is_resolved = 0",
            (location_name, disease),
        )
        conn.commit()


def get_table_counts() -> Dict[str, int]:
    tables = [
        "locations",
        "weather_records",
        "historical_disease_records",
        "prediction_results",
        "hospital_resources",
        "resource_requirements",
        "alerts",
    ]
    counts: Dict[str, int] = {}
    with get_connection() as conn:
        for table in tables:
            counts[table] = int(conn.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0])
    return counts


if __name__ == "__main__":
    init_database(seed_if_empty=True)
    print("SQLite database initialized successfully:", DB_PATH)
    print("Row counts:", get_table_counts())
