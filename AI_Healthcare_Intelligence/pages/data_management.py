"""SQLite Data Management Page (Full CRUD Operations)."""

from __future__ import annotations

import pandas as pd
import streamlit as st

from database.db_connection import (
    delete_disease_record,
    delete_location,
    delete_prediction,
    get_disease_records,
    get_locations,
    get_predictions,
    get_table_counts,
    insert_disease_record,
    update_disease_record,
    upsert_location,
)
from ml_models.preprocessing import compute_risk_from_cases, get_season_from_month


def render(selected_location: str) -> None:
    st.title("Database & Data Management")
    st.caption("Inspect and manage all 7 SQLite tables with full Create, Read, Update, and Delete operations.")

    counts = get_table_counts()
    cols = st.columns(4)
    for idx, (tbl, cnt) in enumerate(counts.items()):
        cols[idx % 4].metric(tbl.replace("_", " ").title(), f"{cnt:,}")

    tab_loc, tab_dis, tab_pred = st.tabs(["Locations", "Disease Records", "Predictions"])

    with tab_loc:
        st.subheader("Manage Locations")
        locs = get_locations()
        st.dataframe(pd.DataFrame(locs), use_container_width=True, hide_index=True)

        with st.form("add_location_form"):
            c1, c2, c3, c4, c5 = st.columns(5)
            name = c1.text_input("City Name")
            state = c2.text_input("State", value="Karnataka")
            lat = c3.number_input("Latitude", value=12.9, format="%.4f")
            lon = c4.number_input("Longitude", value=77.6, format="%.4f")
            pop = c5.number_input("Population", value=500000, min_value=1000, step=10000)
            if st.form_submit_button("Add / Update Location", type="primary"):
                if name.strip():
                    upsert_location(name, state, lat, lon, int(pop))
                    st.success(f"Saved location '{name}'.")
                    st.rerun()
                else:
                    st.error("City name is required.")

        if locs:
            del_loc = st.selectbox("Remove Location", [l["name"] for l in locs], key="del_loc_sel")
            if st.button("Delete Selected Location"):
                delete_location(del_loc)
                st.warning(f"Deleted {del_loc}.")
                st.rerun()

    with tab_dis:
        st.subheader(f"Disease Records — {selected_location}")
        records = get_disease_records(location_name=selected_location)
        if records:
            rdf = pd.DataFrame(records).tail(50)
            st.dataframe(rdf, use_container_width=True, hide_index=True)

            c_upd, c_del = st.columns(2)
            rec_ids = [r["id"] for r in records]
            with c_upd:
                with st.form("upd_disease_form"):
                    uid = st.selectbox("Record ID to Update", rec_ids[::-1])
                    new_cases = st.number_input("Updated Cases", min_value=0, max_value=500000, value=120)
                    new_risk = st.selectbox("Updated Risk", ["LOW RISK", "MEDIUM RISK", "HIGH RISK"])
                    if st.form_submit_button("Update Record"):
                        update_disease_record(int(uid), int(new_cases), new_risk)
                        st.success(f"Updated record #{uid}.")
                        st.rerun()
            with c_del:
                did = st.selectbox("Record ID to Delete", rec_ids[::-1], key="del_dis_id")
                if st.button("Delete Disease Record"):
                    delete_disease_record(int(did))
                    st.warning(f"Deleted record #{did}.")
                    st.rerun()

        with st.form("add_disease_form"):
            st.markdown("**Insert New Historical Record**")
            c1, c2, c3, c4 = st.columns(4)
            disease = c1.selectbox("Disease", ["Dengue", "Malaria", "Influenza"])
            year = c2.number_input("Year", min_value=2015, max_value=2035, value=2025)
            month = c3.number_input("Month", min_value=1, max_value=12, value=8)
            cases = c4.number_input("Cases", min_value=0, max_value=500000, value=145)
            w1, w2, w3 = st.columns(3)
            temp = w1.number_input("Temperature (°C)", value=27.5)
            hum = w2.number_input("Humidity (%)", value=78.0)
            rain = w3.number_input("Rainfall (mm)", value=160.0)
            if st.form_submit_button("Insert Disease Record", type="primary"):
                insert_disease_record(
                    {
                        "location_name": selected_location,
                        "disease": disease,
                        "record_date": f"{int(year)}-{int(month):02d}-01",
                        "year": int(year),
                        "month": int(month),
                        "season": get_season_from_month(int(month)),
                        "temperature": temp,
                        "humidity": hum,
                        "rainfall": rain,
                        "cases": int(cases),
                        "prev_month_cases": float(cases),
                        "prev_3m_avg_cases": float(cases),
                        "risk_level": compute_risk_from_cases(cases, disease),
                        "data_origin": "manual_entry",
                    }
                )
                st.success("Record inserted into SQLite.")
                st.rerun()

    with tab_pred:
        st.subheader("Saved Prediction History")
        preds = get_predictions(limit=50)
        if preds:
            st.dataframe(pd.DataFrame(preds), use_container_width=True, hide_index=True)
            pid = st.selectbox("Prediction ID to Delete", [p["id"] for p in preds])
            if st.button("Delete Prediction Record"):
                delete_prediction(int(pid))
                st.warning(f"Deleted prediction #{pid}.")
                st.rerun()
        else:
            st.info("No prediction rows recorded yet.")
