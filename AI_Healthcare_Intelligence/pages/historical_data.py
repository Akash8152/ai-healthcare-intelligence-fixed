"""Historical Data Analytics Page with CSV upload, filters, Plotly & Matplotlib."""

from __future__ import annotations

import matplotlib.pyplot as plt
import pandas as pd
import plotly.express as px
import streamlit as st

from backend.disease_service import ingest_uploaded_disease_csv, load_disease_dataframe


def render(selected_location: str) -> None:
    st.title("Historical Data Analytics")
    st.caption("Upload CSV datasets, filter records by location/disease/date, and inspect seasonal patterns.")

    with st.expander("Upload New Historical CSV Dataset", expanded=False):
        st.caption("Expected columns: location, disease, temperature, humidity, rainfall, cases (optional: date, year, month, season, risk_level).")
        uploaded = st.file_uploader("Choose CSV file", type=["csv"], key="hist_csv_upload")
        if uploaded is not None:
            try:
                raw_df = pd.read_csv(uploaded)
                st.dataframe(raw_df.head(5), use_container_width=True)
                if st.button("Import CSV into SQLite", type="primary"):
                    res = ingest_uploaded_disease_csv(raw_df, data_origin="user_upload")
                    st.success(f"Imported {res['inserted_rows']} rows across {res['locations']}.")
                    st.rerun()
            except Exception as exc:
                st.error(f"Upload failed: {exc}")

    df = load_disease_dataframe()
    if df.empty:
        st.info("No historical disease records available.")
        return

    min_d = df["record_date"].min().date()
    max_d = df["record_date"].max().date()

    c1, c2, c3 = st.columns(3)
    loc_sel = c1.selectbox("Filter Location", ["All"] + sorted(df["location_name"].unique().tolist()), index=0)
    dis_sel = c2.selectbox("Filter Disease", ["All"] + sorted(df["disease"].unique().tolist()), index=0)
    date_range = c3.date_input("Date Range", value=(min_d, max_d), min_value=min_d, max_value=max_d)

    start_d = date_range[0].isoformat() if isinstance(date_range, (tuple, list)) and len(date_range) >= 1 else min_d.isoformat()
    end_d = date_range[1].isoformat() if isinstance(date_range, (tuple, list)) and len(date_range) == 2 else max_d.isoformat()

    filtered = load_disease_dataframe(location=loc_sel, disease=dis_sel, start_date=start_d, end_date=end_d)
    if filtered.empty:
        st.warning("No records match your selected filters.")
        return

    col_a, col_b = st.columns(2)
    with col_a:
        trend = filtered.groupby(["record_date", "disease"], as_index=False)["cases"].sum()
        fig_t = px.line(trend, x="record_date", y="cases", color="disease", title="Historical Disease Case Trends", markers=True)
        fig_t.update_layout(height=330, plot_bgcolor="#FFFFFF")
        st.plotly_chart(fig_t, use_container_width=True)
    with col_b:
        monthly = filtered.groupby("month", as_index=False)[["temperature", "humidity", "rainfall", "cases"]].mean()
        fig_m, ax1 = plt.subplots(figsize=(6.4, 3.3))
        ax1.bar(monthly["month"], monthly["rainfall"], color="#BAE6FD", label="Avg Rainfall (mm)")
        ax1.set_xlabel("Month")
        ax1.set_ylabel("Rainfall (mm)", color="#0284C7")
        ax2 = ax1.twinx()
        ax2.plot(monthly["month"], monthly["cases"], color="#0D9488", marker="o", linewidth=2, label="Avg Cases")
        ax2.set_ylabel("Avg Cases", color="#0D9488")
        ax1.set_title("Monthly Rainfall vs Average Cases (Matplotlib)")
        fig_m.tight_layout()
        st.pyplot(fig_m)
        plt.close(fig_m)

    st.subheader(f"Filtered Historical Records ({len(filtered):,} rows)")
    display_cols = ["record_date", "location_name", "disease", "season", "temperature", "humidity", "rainfall", "cases", "risk_level", "data_origin"]
    st.dataframe(filtered[display_cols].sort_values("record_date", ascending=False), use_container_width=True, hide_index=True)

    csv_bytes = filtered[display_cols].to_csv(index=False).encode("utf-8")
    st.download_button("Download Filtered Data (CSV)", data=csv_bytes, file_name="filtered_healthcare_data.csv", mime="text/csv")
