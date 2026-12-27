-- =============================================================================
-- AI Healthcare Intelligence — SQLite Database Schema
-- Primary local database for B.Tech Final-Year Prototype (VTU)
-- Compatible with SQLite3; can be adapted for MySQL in future work.
-- =============================================================================

PRAGMA foreign_keys = ON;

-- 1. Locations
CREATE TABLE IF NOT EXISTS locations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    state TEXT NOT NULL,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    population INTEGER NOT NULL DEFAULT 1000000,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- 2. Weather Records
CREATE TABLE IF NOT EXISTS weather_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    location_name TEXT NOT NULL,
    record_date TEXT NOT NULL,
    year INTEGER NOT NULL,
    month INTEGER NOT NULL,
    temperature REAL NOT NULL,
    humidity REAL NOT NULL,
    rainfall REAL NOT NULL,
    weather_condition TEXT DEFAULT 'Clear',
    source TEXT NOT NULL DEFAULT 'synthetic_demo',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (location_name) REFERENCES locations(name) ON UPDATE CASCADE ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_weather_loc_date ON weather_records(location_name, record_date);

-- 3. Historical Disease Records
CREATE TABLE IF NOT EXISTS historical_disease_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    location_name TEXT NOT NULL,
    disease TEXT NOT NULL,
    record_date TEXT NOT NULL,
    year INTEGER NOT NULL,
    month INTEGER NOT NULL,
    season TEXT NOT NULL,
    temperature REAL NOT NULL,
    humidity REAL NOT NULL,
    rainfall REAL NOT NULL,
    cases INTEGER NOT NULL,
    prev_month_cases REAL NOT NULL DEFAULT 0,
    prev_3m_avg_cases REAL NOT NULL DEFAULT 0,
    risk_level TEXT NOT NULL CHECK(risk_level IN ('LOW RISK', 'MEDIUM RISK', 'HIGH RISK')),
    data_origin TEXT NOT NULL DEFAULT 'synthetic_demo',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (location_name) REFERENCES locations(name) ON UPDATE CASCADE ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_disease_loc_dis_date ON historical_disease_records(location_name, disease, record_date);

-- 4. Prediction Results
CREATE TABLE IF NOT EXISTS prediction_results (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    location_name TEXT NOT NULL,
    disease TEXT NOT NULL,
    forecast_month INTEGER NOT NULL,
    season TEXT NOT NULL,
    temperature REAL NOT NULL,
    humidity REAL NOT NULL,
    rainfall REAL NOT NULL,
    historical_cases REAL NOT NULL,
    previous_trend REAL NOT NULL,
    predicted_risk TEXT NOT NULL CHECK(predicted_risk IN ('LOW RISK', 'MEDIUM RISK', 'HIGH RISK')),
    risk_confidence REAL NOT NULL DEFAULT 0,
    predicted_cases REAL NOT NULL,
    model_version TEXT NOT NULL DEFAULT 'RandomForest_v1',
    data_source TEXT NOT NULL DEFAULT 'synthetic_demo',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (location_name) REFERENCES locations(name) ON UPDATE CASCADE ON DELETE CASCADE
);

-- 5. Hospital Resources (Editable per location)
CREATE TABLE IF NOT EXISTS hospital_resources (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    location_name TEXT NOT NULL UNIQUE,
    total_population INTEGER NOT NULL,
    available_beds INTEGER NOT NULL,
    available_ventilators INTEGER NOT NULL,
    available_medicines INTEGER NOT NULL,
    available_supplies INTEGER NOT NULL DEFAULT 5000,
    hospitalization_rate REAL NOT NULL DEFAULT 0.18,
    critical_care_rate REAL NOT NULL DEFAULT 0.05,
    medicine_per_patient REAL NOT NULL DEFAULT 12.0,
    supplies_per_patient REAL NOT NULL DEFAULT 4.0,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (location_name) REFERENCES locations(name) ON UPDATE CASCADE ON DELETE CASCADE
);

-- 6. Resource Requirements (Computed planning estimates)
CREATE TABLE IF NOT EXISTS resource_requirements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    location_name TEXT NOT NULL,
    disease TEXT NOT NULL,
    predicted_cases REAL NOT NULL,
    required_beds INTEGER NOT NULL,
    available_beds INTEGER NOT NULL,
    bed_status TEXT NOT NULL,
    required_ventilators INTEGER NOT NULL,
    available_ventilators INTEGER NOT NULL,
    ventilator_status TEXT NOT NULL,
    required_medicines INTEGER NOT NULL,
    available_medicines INTEGER NOT NULL,
    medicine_status TEXT NOT NULL,
    required_supplies INTEGER NOT NULL,
    available_supplies INTEGER NOT NULL,
    supplies_status TEXT NOT NULL,
    beds_per_1000 REAL NOT NULL,
    ventilators_per_1000 REAL NOT NULL,
    calculated_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (location_name) REFERENCES locations(name) ON UPDATE CASCADE ON DELETE CASCADE
);

-- 7. Alerts (GREEN / YELLOW / RED)
CREATE TABLE IF NOT EXISTS alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    location_name TEXT NOT NULL,
    disease TEXT NOT NULL,
    alert_type TEXT NOT NULL,
    alert_level TEXT NOT NULL CHECK(alert_level IN ('GREEN', 'YELLOW', 'RED')),
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    metric_value REAL,
    threshold_value REAL,
    is_resolved INTEGER NOT NULL DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (location_name) REFERENCES locations(name) ON UPDATE CASCADE ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_alerts_loc_level ON alerts(location_name, alert_level, is_resolved);
