"""Healthcare Resource Management & Capacity Planning Page."""

from __future__ import annotations

import pandas as pd
import plotly.graph_objects as go
import streamlit as st

from backend.alert_service import evaluate_and_store_alerts
from backend.disease_service import get_latest_disease_context
from backend.resource_service import calculate_resource_requirements
from database.db_connection import get_hospital_resources, get_predictions, update_hospital_resources


def render(selected_location: str) -> None:
    st.title("Healthcare Resource Management")
    st.caption(f"Configure assumptions and compare projected demand against available stock in {selected_location}.")

    st.markdown(
        '<div class="disclaimer-bar"><strong>Planning Estimates Only:</strong> All capacity ratios and stock requirements '
        'use user-configurable formulas for demonstration purposes and are NOT medically validated clinical recommendations.</div>',
        unsafe_allow_html=True,
    )

    cfg = get_hospital_resources(selected_location) or {
        "total_population": 1_250_000,
        "available_beds": 1450,
        "available_ventilators": 92,
        "available_medicines": 18000,
        "available_supplies": 6200,
        "hospitalization_rate": 0.22,
        "critical_care_rate": 0.06,
        "medicine_per_patient": 14.0,
        "supplies_per_patient": 4.5,
    }

    disease = st.selectbox("Disease Context", ["Dengue", "Malaria", "Influenza"], index=0)
    preds = get_predictions(selected_location, limit=10)
    matching_pred = next((p for p in preds if p["disease"] == disease), None)
    default_cases = float(matching_pred["predicted_cases"]) if matching_pred else float(get_latest_disease_context(selected_location, disease)["latest_cases"])

    with st.form("resource_planner_form"):
        predicted_cases = st.number_input("Projected Disease Cases", min_value=0.0, max_value=500000.0, value=default_cases, step=10.0)
        c1, c2, c3 = st.columns(3)
        with c1:
            total_population = st.number_input("Total Population", min_value=1000, max_value=100_000_000, value=int(cfg["total_population"]), step=10000)
            available_beds = st.number_input("Available Hospital Beds", min_value=0, max_value=500000, value=int(cfg["available_beds"]), step=50)
            available_ventilators = st.number_input("Available Ventilators", min_value=0, max_value=100000, value=int(cfg["available_ventilators"]), step=5)
        with c2:
            available_medicines = st.number_input("Available Medicine Stock (units)", min_value=0, max_value=10_000_000, value=int(cfg["available_medicines"]), step=500)
            available_supplies = st.number_input("Medical Supplies Stock (kits)", min_value=0, max_value=10_000_000, value=int(cfg.get("available_supplies", 6200)), step=200)
            medicine_per_patient = st.number_input("Medicine Units per Patient", min_value=1.0, max_value=200.0, value=float(cfg["medicine_per_patient"]), step=1.0)
        with c3:
            hospitalization_rate = st.slider("Hospitalization Rate", min_value=0.01, max_value=1.0, value=float(cfg["hospitalization_rate"]), step=0.01)
            critical_care_rate = st.slider("Critical-Care Rate", min_value=0.005, max_value=0.5, value=float(cfg["critical_care_rate"]), step=0.005)
            supplies_per_patient = st.number_input("Supplies Kits per Patient", min_value=0.5, max_value=50.0, value=float(cfg.get("supplies_per_patient", 4.5)), step=0.5)

        save_btn = st.form_submit_button("Calculate & Save Capacity Plan", type="primary")

    if save_btn:
        update_hospital_resources(
            selected_location,
            {
                "total_population": total_population,
                "available_beds": available_beds,
                "available_ventilators": available_ventilators,
                "available_medicines": available_medicines,
                "available_supplies": available_supplies,
                "hospitalization_rate": hospitalization_rate,
                "critical_care_rate": critical_care_rate,
                "medicine_per_patient": medicine_per_patient,
                "supplies_per_patient": supplies_per_patient,
            },
        )
        st.success(f"Updated hospital resource configuration for {selected_location} in SQLite.")

    calc = calculate_resource_requirements(
        location_name=selected_location,
        disease=disease,
        predicted_cases=predicted_cases,
        total_population=total_population,
        available_beds=available_beds,
        available_ventilators=available_ventilators,
        available_medicines=available_medicines,
        available_supplies=available_supplies,
        hospitalization_rate=hospitalization_rate,
        critical_care_rate=critical_care_rate,
        medicine_per_patient=medicine_per_patient,
        supplies_per_patient=supplies_per_patient,
        persist=save_btn,
    )

    if save_btn:
        risk_label = "HIGH RISK" if predicted_cases >= 240 else "MEDIUM RISK" if predicted_cases >= 110 else "LOW RISK"
        evaluate_and_store_alerts(
            location_name=selected_location,
            disease=disease,
            predicted_risk=risk_label,
            predicted_cases=predicted_cases,
            historical_cases=get_latest_disease_context(selected_location, disease)["latest_cases"],
            resources=calc,
        )

    m1, m2, m3, m4 = st.columns(4)
    m1.metric("Beds per 1,000 People", f"{calc['beds_per_1000']}")
    m2.metric("Ventilators per 1,000 People", f"{calc['ventilators_per_1000']}")
    m3.metric("Bed Capacity Status", calc["bed_status"])
    m4.metric("Ventilator Status", calc["ventilator_status"])

    summary_df = pd.DataFrame(
        [
            {"Resource": "Hospital Beds", "Required": calc["required_beds"], "Available": calc["available_beds"], "Surplus / Deficit": calc["bed_gap"], "Status": calc["bed_status"]},
            {"Resource": "Ventilators", "Required": calc["required_ventilators"], "Available": calc["available_ventilators"], "Surplus / Deficit": calc["ventilator_gap"], "Status": calc["ventilator_status"]},
            {"Resource": "Essential Medicines (units)", "Required": calc["required_medicines"], "Available": calc["available_medicines"], "Surplus / Deficit": calc["medicine_gap"], "Status": calc["medicine_status"]},
            {"Resource": "Medical Supplies (kits)", "Required": calc["required_supplies"], "Available": calc["available_supplies"], "Surplus / Deficit": calc["supplies_gap"], "Status": calc["supplies_status"]},
        ]
    )
    st.subheader("Required vs Available Resource Table")
    st.dataframe(summary_df, use_container_width=True, hide_index=True)

    c_a, c_b = st.columns(2)
    with c_a:
        fig1 = go.Figure(
            data=[
                go.Bar(name="Available", x=["Beds", "Ventilators"], y=[calc["available_beds"], calc["available_ventilators"]], marker_color="#0D9488"),
                go.Bar(name="Required", x=["Beds", "Ventilators"], y=[calc["required_beds"], calc["required_ventilators"]], marker_color="#0284C7"),
            ]
        )
        fig1.update_layout(title="Critical Capacity Comparison", barmode="group", height=320, plot_bgcolor="#FFFFFF")
        st.plotly_chart(fig1, use_container_width=True)
    with c_b:
        fig2 = go.Figure(
            data=[
                go.Bar(name="Available", x=["Medicines", "Supplies"], y=[calc["available_medicines"], calc["available_supplies"]], marker_color="#0D9488"),
                go.Bar(name="Required", x=["Medicines", "Supplies"], y=[calc["required_medicines"], calc["required_supplies"]], marker_color="#D97706"),
            ]
        )
        fig2.update_layout(title="Consumables & Stock Comparison", barmode="group", height=320, plot_bgcolor="#FFFFFF")
        st.plotly_chart(fig2, use_container_width=True)
