# AI Healthcare Intelligence

**AI-Based Weather Forecasting, Disease Prediction and Healthcare Resource Management System**  
> *"Predict Diseases. Prepare Resources. Protect Communities."*

A local **B.Tech (AI & Data Science) Final-Year Prototype** built strictly with **Python, Streamlit, Scikit-learn (Random Forest Classifier & Regressor), Pandas, NumPy, Matplotlib, Plotly, SQLite, Joblib, and the Open-Meteo Weather API**.

---

## Key Features

- **Healthcare Analytics Dashboard** — 8 KPI cards and 8 interactive Plotly charts with location switching (`Mysuru`, `Bengaluru`, `Chennai`, `Mumbai`, `Delhi`, `Hyderabad`).
- **Live Weather Forecasting (Open-Meteo API)** — City search, current weather, 7-day forecast, 30-day archive, and explicit offline fallback labeled clearly as synthetic sample data.
- **Dual Random Forest ML Models** —
  - `RandomForestClassifier` → Predicts `LOW RISK`, `MEDIUM RISK`, or `HIGH RISK`.
  - `RandomForestRegressor` → Predicts possible future disease cases with tree-spread uncertainty range.
  - Time-aware chronological train/test split prevents future data leakage.
  - Saved via **Joblib** inside `ml_models/saved_models/`.
- **Healthcare Resource Planning** — Editable assumptions for population, hospital beds, ventilators, medicines, supplies, hospitalization rate, critical-care rate, and per-patient dosage; computes beds & ventilators per 1,000 people and shortage status.
- **Intelligent Alerts** — `GREEN` (Normal), `YELLOW` (Warning), and `RED` (Critical) alerts persisted in SQLite.
- **Historical Analytics & CSV Upload** — Filter by location/disease/date, visualize seasonal patterns (Plotly & Matplotlib), upload real CSV datasets, and retrain models.
- **SQLite Database CRUD** — 7 normalized tables (`locations`, `weather_records`, `historical_disease_records`, `prediction_results`, `hospital_resources`, `resource_requirements`, `alerts`) separated cleanly in `database/db_connection.py`.

---

## Local Setup & Execution (Windows / VS Code)

1. Open the `AI_Healthcare_Intelligence` folder in **VS Code**.
2. Create and activate a virtual environment (recommended):
   ```powershell
   python -m venv venv
   venv\Scripts\activate
   ```
3. Install dependencies:
   ```powershell
   pip install -r requirements.txt
   ```
4. *(Optional)* Regenerate sample datasets or pre-train models:
   ```powershell
   python data/generate_sample_data.py
   python ml_models/train_model.py
   ```
   *(The app also initializes SQLite, seeds sample CSVs, and trains models automatically on first launch.)*
5. Run the Streamlit application:
   ```powershell
   streamlit run app.py
   ```
6. Open your browser at: **http://localhost:8501**

---

## Important Transparency Notice

- Default datasets (`data/sample_weather.csv` and `data/sample_disease.csv`) are **synthetic demonstration datasets** for academic prototyping.
- Predictions from models trained on synthetic data are **NOT clinically validated**. Upload real historical CSV datasets via **Disease Prediction** or **Historical Data** to retrain.
- Healthcare resource calculations are configurable **planning estimates**, not medically validated clinical recommendations.
- When Open-Meteo is unreachable, offline fallback values are explicitly marked as **Sample Demonstration Data (NOT Live Weather)**.
