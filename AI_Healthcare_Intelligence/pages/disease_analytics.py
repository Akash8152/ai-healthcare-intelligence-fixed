"""Disease Analytics page with seasonal patterns, correlations, and Matplotlib/Plotly visuals."""

from __future__ import annotations

import matplotlib.pyplot as plt
import pandas as pd
import plotly.express as px
import streamlit as st

from backend.disease_service import get_seasonal_summary, load_disease_dataframe


def render(selected_location: str) -> None:
    st.title("Disease Analytics")
    st.caption("Explore outbreak patterns, weather correlations, and seasonal dynamics.")

    df = load_disease_dataframe()
    if df.empty:
        st.warning("No disease records found in SQLite.")
        return

    c1, c2 = st.columns(2)
    loc_filter = c1.selectbox("Location Scope", ["All", selected_location] + sorted([l for l in df["location_name"].unique() if l != selected_location]))
    dis_filter = c2.selectbox("Disease Filter", ["All"] + sorted(df["disease"].unique().tolist()))

    filtered = df.copy()
    if loc_filter != "All":
        filtered = filtered[filtered["location_name"] == loc_filter]
    if dis_filter != "All":
        filtered = filtered[filtered["disease"] == dis_filter]

    col_a, col_b = st.columns(2)
    with col_a:
        seasonal = get_seasonal_summary(filtered)
        fig_s = px.bar(
            seasonal,
            x="season",
            y="avg_cases",
            color="disease",
            barmode="group",
            title="Average Cases by Season",
            color_discrete_sequence=["#0284C7", "#0D9488", "#0EA5E9"],
        )
        fig_s.update_layout(height=340, plot_bgcolor="#FFFFFF")
        st.plotly_chart(fig_s, use_container_width=True)

    with col_b:
        fig_sc = px.scatter(
            filtered,
            x="rainfall",
            y="cases",
            color="disease",
            size="humidity",
            hover_data=["location_name", "temperature", "month"],
            title="Rainfall & Humidity vs Reported Cases",
            color_discrete_sequence=["#0284C7", "#0D9488", "#D97706"],
        )
        fig_sc.update_layout(height=340, plot_bgcolor="#FFFFFF")
        st.plotly_chart(fig_sc, use_container_width=True)

    st.subheader("Weather-Disease Correlation Heatmap (Matplotlib)")
    corr_cols = ["temperature", "humidity", "rainfall", "cases", "prev_month_cases", "prev_3m_avg_cases"]
    corr = filtered[corr_cols].corr()

    fig, ax = plt.subplots(figsize=(7.5, 3.6))
    im = ax.imshow(corr.values, cmap="YlGnBu", vmin=-1, vmax=1)
    ax.set_xticks(range(len(corr_cols)))
    ax.set_yticks(range(len(corr_cols)))
    ax.set_xticklabels(corr_cols, rotation=25, ha="right", fontsize=8.5)
    ax.set_yticklabels(corr_cols, fontsize=8.5)
    for i in range(len(corr_cols)):
        for j in range(len(corr_cols)):
            ax.text(j, i, f"{corr.values[i, j]:.2f}", ha="center", va="center", color="#0F172A", fontsize=8)
    fig.colorbar(im, ax=ax, shrink=0.8)
    fig.tight_layout()
    st.pyplot(fig)
    plt.close(fig)

    st.subheader("City-wise Case Burden Comparison")
    city_sum = df.groupby(["location_name", "disease"], as_index=False)["cases"].sum()
    fig_city = px.bar(
        city_sum,
        x="location_name",
        y="cases",
        color="disease",
        title="Cumulative Cases Across Locations",
        color_discrete_sequence=["#0284C7", "#0D9488", "#6366F1"],
    )
    fig_city.update_layout(height=320, plot_bgcolor="#FFFFFF")
    st.plotly_chart(fig_city, use_container_width=True)
