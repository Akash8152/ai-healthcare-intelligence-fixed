"""Weather Forecasting Module with Open-Meteo API integration."""

from __future__ import annotations

import pandas as pd
import plotly.express as px
import plotly.graph_objects as go
import streamlit as st

from backend.weather_service import fetch_historical_archive, fetch_weather_for_city
from database.db_connection import get_weather_records


def render(selected_location: str) -> None:
    st.title("Weather Forecasting Module")
    st.caption("Live Open-Meteo weather integration with city search, 7-day forecast, and historical trends.")

    c1, c2 = st.columns([3, 1])
    with c1:
        city_query = st.text_input("Search any city", value=selected_location, placeholder="e.g., Mysuru, Mangaluru, Kochi, Pune")
    with c2:
        st.write("")
        search_clicked = st.button("Retrieve Weather", type="primary", use_container_width=True)

    if search_clicked or "weather_module_result" not in st.session_state or st.session_state.get("weather_module_city") != city_query:
        with st.spinner(f"Querying Open-Meteo API for {city_query}..."):
            res = fetch_weather_for_city(city_query.strip() or selected_location)
            st.session_state["weather_module_result"] = res
            st.session_state["weather_module_city"] = city_query

    info = st.session_state["weather_module_result"]

    if info["is_live"]:
        st.success(f"Connected to **{info['source_label']}** — Showing current conditions for {info['city']}.")
    else:
        st.warning(
            f"**{info['source_label']}** — Live weather could not be retrieved ({info.get('error', 'Offline')}). "
            "Displayed values are synthetic sample records stored locally, NOT real-time weather."
        )

    m1, m2, m3, m4 = st.columns(4)
    m1.metric("Temperature", f"{info['temperature']} °C")
    m2.metric("Humidity", f"{info['humidity']}%")
    m3.metric("Rainfall / Precip.", f"{info['rainfall']} mm")
    m4.metric("Condition", info["condition"])

    forecast_df = pd.DataFrame(info["forecast"])
    if not forecast_df.empty:
        col_a, col_b = st.columns(2)
        with col_a:
            fig_t = go.Figure()
            fig_t.add_trace(go.Scatter(x=forecast_df["date"], y=forecast_df["temp_max"], name="Max Temp (°C)", mode="lines+markers", line=dict(color="#0284C7")))
            fig_t.add_trace(go.Scatter(x=forecast_df["date"], y=forecast_df["temp_min"], name="Min Temp (°C)", mode="lines+markers", line=dict(color="#0D9488")))
            fig_t.update_layout(title="7-Day Temperature Forecast", height=320, plot_bgcolor="#FFFFFF")
            st.plotly_chart(fig_t, use_container_width=True)
        with col_b:
            fig_r = px.bar(forecast_df, x="date", y="rainfall", title="7-Day Precipitation Forecast (mm)", color_discrete_sequence=["#0EA5E9"])
            fig_r.update_layout(height=320, plot_bgcolor="#FFFFFF")
            st.plotly_chart(fig_r, use_container_width=True)

        st.subheader("Forecast Details")
        st.dataframe(forecast_df, use_container_width=True, hide_index=True)

    st.divider()
    st.subheader("Historical Weather Trends")
    if st.button("Load 30-Day Open-Meteo Archive"):
        archive = fetch_historical_archive(info["latitude"], info["longitude"], days_back=30)
        if archive["is_live"] and archive["rows"]:
            adf = pd.DataFrame(archive["rows"])
            fig_arch = px.line(adf, x="date", y=["temperature", "humidity"], title=f"Past 30 Days — {info['city']} (Open-Meteo Archive)")
            fig_arch.update_layout(height=320, plot_bgcolor="#FFFFFF")
            st.plotly_chart(fig_arch, use_container_width=True)
        else:
            st.info(f"Historical archive unavailable while offline: {archive.get('error')}")

    local_records = get_weather_records(selected_location)
    if local_records:
        ldf = pd.DataFrame(local_records)
        ldf["record_date"] = pd.to_datetime(ldf["record_date"])
        fig_loc = px.line(
            ldf.sort_values("record_date"),
            x="record_date",
            y="rainfall",
            title=f"Stored Local Monthly Rainfall History — {selected_location} (SQLite)",
            markers=True,
            color_discrete_sequence=["#0D9488"],
        )
        fig_loc.update_layout(height=300, plot_bgcolor="#FFFFFF")
        st.plotly_chart(fig_loc, use_container_width=True)
