"""Dashboard overview page with 8 KPI cards and 8 interactive Plotly visualizations."""

from __future__ import annotations

from datetime import date

import pandas as pd
import plotly.express as px
import plotly.graph_objects as go
import streamlit as st

from backend.alert_service import evaluate_and_store_alerts
from backend.disease_service import get_latest_disease_context, load_disease_dataframe
from backend.resource_service import calculate_resource_requirements
from backend.weather_service import fetch_weather_for_city
from database.db_connection import get_alerts, get_hospital_resources, get_weather_records
from ml_models.predict import predict_disease_outcome


def _metric_card(label: str, value: str, sub: str, color: str = "#0F172A") -> str:
    return f"""
    <div class="metric-card">
        <div class="metric-label">{label}</div>
        <div class="metric-value" style="color:{color};">{value}</div>
        <div class="metric-sub">{sub}</div>
    </div>
    """


def render(selected_location: str) -> None:
    st.title("Healthcare Intelligence Dashboard")
    st.caption(f"Integrated weather, Random Forest disease risk, and resource readiness for {selected_location}.")

    col_d, col_btn = st.columns([3, 1])
    with col_d:
        selected_disease = st.selectbox(
            "Target Disease",
            ["Dengue", "Malaria", "Influenza"],
            index=0,
            key="dash_disease_select",
        )
    with col_btn:
        st.write("")
        refresh_weather = st.button("Refresh Live Weather", type="primary", use_container_width=True)

    # 1. Fetch Weather (Open-Meteo or clearly labeled sample fallback)
    cache_key = f"weather_{selected_location}"
    if refresh_weather or cache_key not in st.session_state:
        with st.spinner(f"Fetching weather for {selected_location}..."):
            st.session_state[cache_key] = fetch_weather_for_city(selected_location)
    weather_info = st.session_state[cache_key]

    source_prefix = "Live Weather:" if weather_info["is_live"] else "Offline Fallback:"
    st.markdown(
        f'<div class="disclaimer-bar"><strong>{source_prefix}</strong> {weather_info["source_label"]} '
        f'· Predictions and resource figures below are academic planning estimates trained on synthetic demonstration data unless you upload real CSVs.</div>',
        unsafe_allow_html=True,
    )

    # 2. Load historical disease & weather records
    disease_df = load_disease_dataframe(location=selected_location, disease=selected_disease)
    weather_df = pd.DataFrame(get_weather_records(selected_location))
    context = get_latest_disease_context(selected_location, selected_disease)

    # 3. Run Random Forest Classifier + Regressor
    current_month = date.today().month
    prediction = predict_disease_outcome(
        temperature=weather_info["temperature"],
        rainfall=weather_info["rainfall"],
        humidity=weather_info["humidity"],
        month=current_month,
        disease=selected_disease,
        historical_cases=context["latest_cases"],
        previous_trend=context["prev_3m_avg"],
    )

    # 4. Calculate healthcare resources & alerts
    res_cfg = get_hospital_resources(selected_location) or {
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
    resources = calculate_resource_requirements(
        location_name=selected_location,
        disease=selected_disease,
        predicted_cases=prediction["predicted_cases"],
        total_population=res_cfg["total_population"],
        available_beds=res_cfg["available_beds"],
        available_ventilators=res_cfg["available_ventilators"],
        available_medicines=res_cfg["available_medicines"],
        available_supplies=res_cfg.get("available_supplies", 6200),
        hospitalization_rate=res_cfg["hospitalization_rate"],
        critical_care_rate=res_cfg["critical_care_rate"],
        medicine_per_patient=res_cfg["medicine_per_patient"],
        supplies_per_patient=res_cfg.get("supplies_per_patient", 4.5),
        persist=False,
    )
    evaluate_and_store_alerts(
        location_name=selected_location,
        disease=selected_disease,
        predicted_risk=prediction["predicted_risk"],
        predicted_cases=prediction["predicted_cases"],
        historical_cases=context["latest_cases"],
        resources=resources,
    )
    active_alerts = get_alerts(location_name=selected_location, include_resolved=False)
    shortage_alerts = [a for a in active_alerts if a["alert_level"] in ("RED", "YELLOW")]

    # 5. Eight Primary Metric Cards
    risk_color = (
        "#B91C1C"
        if prediction["predicted_risk"] == "HIGH RISK"
        else "#B45309"
        if prediction["predicted_risk"] == "MEDIUM RISK"
        else "#0F766E"
    )
    r1 = st.columns(4)
    r1[0].markdown(_metric_card("Current Temperature", f"{weather_info['temperature']} °C", weather_info["condition"]), unsafe_allow_html=True)
    r1[1].markdown(_metric_card("Humidity", f"{weather_info['humidity']}%", f"Lat {weather_info['latitude']:.2f}, Lon {weather_info['longitude']:.2f}"), unsafe_allow_html=True)
    r1[2].markdown(_metric_card("Rainfall", f"{weather_info['rainfall']} mm", weather_info["source_label"].split("(")[0].strip()), unsafe_allow_html=True)
    r1[3].markdown(_metric_card("Disease Risk Level", prediction["predicted_risk"], f"Confidence {prediction['risk_confidence']}% · {selected_disease}", risk_color), unsafe_allow_html=True)

    st.write("")
    r2 = st.columns(4)
    r2[0].markdown(_metric_card("Predicted Disease Cases", f"{prediction['predicted_cases']:.0f}", f"Range {prediction['uncertainty_range'][0]:.0f}–{prediction['uncertainty_range'][1]:.0f} cases"), unsafe_allow_html=True)
    r2[1].markdown(_metric_card("Available Hospital Beds", f"{resources['available_beds']:,}", f"Required: {resources['required_beds']:,} ({resources['beds_per_1000']} / 1,000)"), unsafe_allow_html=True)
    r2[2].markdown(_metric_card("Available Ventilators", f"{resources['available_ventilators']:,}", f"Required: {resources['required_ventilators']:,} ({resources['ventilators_per_1000']} / 1,000)"), unsafe_allow_html=True)
    alert_color = "#B91C1C" if any(a["alert_level"] == "RED" for a in shortage_alerts) else "#B45309" if shortage_alerts else "#0F766E"
    r2[3].markdown(_metric_card("Active Shortage Alerts", str(len(shortage_alerts)), "RED / YELLOW unresolved", alert_color), unsafe_allow_html=True)

    st.divider()

    # 6. Eight Interactive Plotly Visualizations
    if not weather_df.empty:
        weather_df["record_date"] = pd.to_datetime(weather_df["record_date"])
        weather_df = weather_df.sort_values("record_date").tail(36)

        c1, c2, c3 = st.columns(3)
        with c1:
            fig_temp = px.line(weather_df, x="record_date", y="temperature", title="Temperature Trend (°C)", markers=True, color_discrete_sequence=["#0284C7"])
            fig_temp.update_layout(height=280, margin=dict(l=16, r=16, t=42, b=16), plot_bgcolor="#FFFFFF")
            st.plotly_chart(fig_temp, use_container_width=True)
        with c2:
            fig_rain = px.bar(weather_df, x="record_date", y="rainfall", title="Rainfall Trend (mm)", color_discrete_sequence=["#0EA5E9"])
            fig_rain.update_layout(height=280, margin=dict(l=16, r=16, t=42, b=16), plot_bgcolor="#FFFFFF")
            st.plotly_chart(fig_rain, use_container_width=True)
        with c3:
            fig_hum = px.area(weather_df, x="record_date", y="humidity", title="Humidity Trend (%)", color_discrete_sequence=["#0D9488"])
            fig_hum.update_layout(height=280, margin=dict(l=16, r=16, t=42, b=16), plot_bgcolor="#FFFFFF")
            st.plotly_chart(fig_hum, use_container_width=True)

    c4, c5 = st.columns([3, 2])
    with c4:
        if not disease_df.empty:
            disease_df = disease_df.sort_values("record_date")
            fig_cases = go.Figure()
            fig_cases.add_trace(
                go.Scatter(
                    x=disease_df["record_date"],
                    y=disease_df["cases"],
                    mode="lines+markers",
                    name="Historical Cases",
                    line=dict(color="#0284C7", width=2.5),
                )
            )
            next_date = disease_df["record_date"].max() + pd.DateOffset(months=1)
            fig_cases.add_trace(
                go.Scatter(
                    x=[disease_df["record_date"].iloc[-1], next_date],
                    y=[disease_df["cases"].iloc[-1], prediction["predicted_cases"]],
                    mode="lines+markers",
                    name="Predicted Cases",
                    line=dict(color="#0D9488", width=2.5, dash="dash"),
                    marker=dict(size=9),
                )
            )
            fig_cases.update_layout(
                title=f"Historical & Predicted {selected_disease} Cases",
                height=330,
                margin=dict(l=16, r=16, t=46, b=16),
                plot_bgcolor="#FFFFFF",
                legend=dict(orientation="h", y=1.12),
            )
            st.plotly_chart(fig_cases, use_container_width=True)

    with c5:
        all_loc_df = load_disease_dataframe(location=selected_location)
        if not all_loc_df.empty:
            risk_counts = all_loc_df["risk_level"].value_counts().reset_index()
            risk_counts.columns = ["risk_level", "count"]
            fig_risk = px.pie(
                risk_counts,
                names="risk_level",
                values="count",
                hole=0.52,
                title="Disease Risk Distribution",
                color="risk_level",
                color_discrete_map={
                    "LOW RISK": "#0D9488",
                    "MEDIUM RISK": "#D97706",
                    "HIGH RISK": "#DC2626",
                },
            )
            fig_risk.update_layout(height=330, margin=dict(l=16, r=16, t=46, b=16))
            st.plotly_chart(fig_risk, use_container_width=True)

    c6, c7 = st.columns(2)
    with c6:
        fig_beds = go.Figure(
            data=[
                go.Bar(name="Available Beds", x=["Hospital Beds"], y=[resources["available_beds"]], marker_color="#0D9488"),
                go.Bar(name="Required Beds", x=["Hospital Beds"], y=[resources["required_beds"]], marker_color="#0284C7"),
            ]
        )
        fig_beds.update_layout(title="Available vs Required Hospital Beds", barmode="group", height=300, plot_bgcolor="#FFFFFF")
        st.plotly_chart(fig_beds, use_container_width=True)

    with c7:
        fig_vents = go.Figure(
            data=[
                go.Bar(name="Available Ventilators", x=["Ventilators"], y=[resources["available_ventilators"]], marker_color="#0D9488"),
                go.Bar(name="Required Ventilators", x=["Ventilators"], y=[resources["required_ventilators"]], marker_color="#D97706"),
            ]
        )
        fig_vents.update_layout(title="Available vs Required Ventilators", barmode="group", height=300, plot_bgcolor="#FFFFFF")
        st.plotly_chart(fig_vents, use_container_width=True)

    st.subheader("Active Alerts Summary")
    if not active_alerts:
        st.info("No active alerts recorded for this location.")
    else:
        for alert in active_alerts[:6]:
            lvl = alert["alert_level"]
            if lvl == "RED":
                st.error(f"**RED · {alert['title']}** — {alert['message']}")
            elif lvl == "YELLOW":
                st.warning(f"**YELLOW · {alert['title']}** — {alert['message']}")
            else:
                st.success(f"**GREEN · {alert['title']}** — {alert['message']}")
