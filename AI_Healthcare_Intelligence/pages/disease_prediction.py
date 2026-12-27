"""Disease Prediction Module — Random Forest Classifier & Regressor."""

from __future__ import annotations

from datetime import date

import pandas as pd
import plotly.express as px
import streamlit as st

from backend.alert_service import evaluate_and_store_alerts
from backend.disease_service import get_available_diseases, get_latest_disease_context, ingest_uploaded_disease_csv
from backend.resource_service import calculate_resource_requirements
from database.db_connection import get_hospital_resources, get_predictions, save_prediction
from ml_models.predict import predict_disease_outcome
from ml_models.preprocessing import get_season_from_month
from ml_models.train_model import train_and_evaluate


def render(selected_location: str) -> None:
    st.title("Disease Prediction Module")
    st.caption("Dual Random Forest models: Risk Classification (LOW / MEDIUM / HIGH) and Case Count Regression.")

    st.markdown(
        '<div class="disclaimer-bar"><strong>Transparency Notice:</strong> Models trained on synthetic demonstration data '
        'are NOT clinically validated disease-prediction systems. Upload verified historical CSV data below to retrain.</div>',
        unsafe_allow_html=True,
    )

    diseases = get_available_diseases()
    selected_disease = st.selectbox("Select Disease", diseases, index=0)
    ctx = get_latest_disease_context(selected_location, selected_disease)

    with st.form("rf_prediction_form"):
        c1, c2, c3 = st.columns(3)
        with c1:
            temperature = st.number_input("Temperature (°C)", min_value=5.0, max_value=50.0, value=float(ctx["avg_temp"]), step=0.5)
            month = st.selectbox("Forecast Month", list(range(1, 13)), index=date.today().month - 1)
        with c2:
            rainfall = st.number_input("Rainfall (mm)", min_value=0.0, max_value=1200.0, value=float(ctx["avg_rainfall"]), step=5.0)
            humidity = st.number_input("Humidity (%)", min_value=10.0, max_value=100.0, value=float(ctx["avg_humidity"]), step=1.0)
        with c3:
            historical_cases = st.number_input("Previous Month Cases", min_value=0.0, max_value=50000.0, value=float(ctx["latest_cases"]), step=5.0)
            previous_trend = st.number_input("3-Month Rolling Avg Cases", min_value=0.0, max_value=50000.0, value=float(ctx["prev_3m_avg"]), step=5.0)

        season = get_season_from_month(month)
        st.caption(f"Derived Season: **{season}** · Models saved with Joblib under `ml_models/saved_models/`.")
        submitted = st.form_submit_button("Run Random Forest Prediction", type="primary")

    if submitted:
        result = predict_disease_outcome(
            temperature=temperature,
            rainfall=rainfall,
            humidity=humidity,
            month=month,
            disease=selected_disease,
            historical_cases=historical_cases,
            previous_trend=previous_trend,
        )
        save_prediction(
            {
                "location_name": selected_location,
                "disease": selected_disease,
                "forecast_month": month,
                "season": result["season"],
                "temperature": temperature,
                "humidity": humidity,
                "rainfall": rainfall,
                "historical_cases": historical_cases,
                "previous_trend": previous_trend,
                "predicted_risk": result["predicted_risk"],
                "risk_confidence": result["risk_confidence"],
                "predicted_cases": result["predicted_cases"],
                "model_version": "RandomForest_v1",
                "data_source": result["model_origin"],
            }
        )

        # Link directly to resource & alert modules
        res_cfg = get_hospital_resources(selected_location)
        if res_cfg:
            resources = calculate_resource_requirements(
                location_name=selected_location,
                disease=selected_disease,
                predicted_cases=result["predicted_cases"],
                total_population=res_cfg["total_population"],
                available_beds=res_cfg["available_beds"],
                available_ventilators=res_cfg["available_ventilators"],
                available_medicines=res_cfg["available_medicines"],
                available_supplies=res_cfg.get("available_supplies", 5000),
                hospitalization_rate=res_cfg["hospitalization_rate"],
                critical_care_rate=res_cfg["critical_care_rate"],
                medicine_per_patient=res_cfg["medicine_per_patient"],
                supplies_per_patient=res_cfg.get("supplies_per_patient", 4.5),
            )
            evaluate_and_store_alerts(
                location_name=selected_location,
                disease=selected_disease,
                predicted_risk=result["predicted_risk"],
                predicted_cases=result["predicted_cases"],
                historical_cases=historical_cases,
                resources=resources,
            )

        st.success("Prediction completed and stored in SQLite.")
        p1, p2, p3 = st.columns(3)
        p1.metric("Predicted Risk (Classifier)", result["predicted_risk"], f"{result['risk_confidence']}% probability")
        p2.metric("Predicted Cases (Regressor)", f"{result['predicted_cases']:.0f}", f"Range {result['uncertainty_range'][0]:.0f}–{result['uncertainty_range'][1]:.0f}")
        p3.metric("Model Training Origin", result["model_origin"].replace("_", " ").title())

        prob_df = pd.DataFrame(
            [{"Risk Level": k, "Probability (%)": round(v * 100, 1)} for k, v in result["class_probabilities"].items()]
        )
        fig = px.bar(
            prob_df,
            x="Risk Level",
            y="Probability (%)",
            color="Risk Level",
            title="Random Forest Classifier Class Probabilities",
            color_discrete_map={"LOW RISK": "#0D9488", "MEDIUM RISK": "#D97706", "HIGH RISK": "#DC2626"},
        )
        fig.update_layout(height=280, plot_bgcolor="#FFFFFF", showlegend=False)
        st.plotly_chart(fig, use_container_width=True)

    st.divider()
    st.subheader("Upload Custom Historical CSV & Retrain Models")
    st.caption("Required columns: location, disease, temperature, humidity, rainfall, cases (optional: date, year, month, season, risk_level).")
    uploaded = st.file_uploader("Upload Historical Weather & Disease CSV", type=["csv"])
    if uploaded is not None:
        try:
            raw_df = pd.read_csv(uploaded)
            st.dataframe(raw_df.head(5), use_container_width=True)
            if st.button("Ingest CSV into SQLite & Retrain Random Forest"):
                with st.spinner("Ingesting data and retraining both Random Forest models..."):
                    summary = ingest_uploaded_disease_csv(raw_df, data_origin="user_upload")
                    metrics = train_and_evaluate()
                st.success(
                    f"Inserted {summary['inserted_rows']} records. Models retrained! "
                    f"Accuracy: {metrics['classifier']['accuracy']:.3f} | R²: {metrics['regressor']['r2_score']:.3f}"
                )
        except Exception as exc:
            st.error(f"CSV processing error: {exc}")

    if st.button("Retrain Random Forest Models on Current SQLite Data"):
        with st.spinner("Training RandomForestClassifier and RandomForestRegressor..."):
            metrics = train_and_evaluate()
        st.success(
            f"Retrained on {metrics['total_samples']} rows ({metrics['train_samples']} train / {metrics['test_samples']} test). "
            f"Accuracy: {metrics['classifier']['accuracy']:.3f}, MAE: {metrics['regressor']['mae']}, R²: {metrics['regressor']['r2_score']:.3f}"
        )

    st.subheader("Recent Saved Predictions (SQLite)")
    history = get_predictions(location_name=selected_location, limit=15)
    if history:
        st.dataframe(pd.DataFrame(history), use_container_width=True, hide_index=True)
    else:
        st.info("No predictions saved yet for this location.")
