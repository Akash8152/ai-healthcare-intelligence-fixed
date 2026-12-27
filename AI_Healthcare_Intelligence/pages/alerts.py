"""Intelligent Alert Management Page (GREEN / YELLOW / RED)."""

from __future__ import annotations

import pandas as pd
import plotly.express as px
import streamlit as st

from database.db_connection import delete_alert, get_alerts, set_alert_resolved


def render(selected_location: str) -> None:
    st.title("Resource & Outbreak Alerts")
    st.caption("Manage GREEN (Normal), YELLOW (Warning), and RED (Critical) alerts stored in SQLite.")

    c1, c2, c3 = st.columns(3)
    scope = c1.selectbox("Location Scope", [selected_location, "All"])
    level_filter = c2.selectbox("Alert Level", ["All", "RED", "YELLOW", "GREEN"])
    show_resolved = c3.checkbox("Show Resolved Alerts", value=False)

    alerts_list = get_alerts(
        location_name=scope,
        level=level_filter,
        include_resolved=show_resolved,
    )

    all_for_count = get_alerts(location_name=scope, include_resolved=False)
    red_count = sum(1 for a in all_for_count if a["alert_level"] == "RED")
    yellow_count = sum(1 for a in all_for_count if a["alert_level"] == "YELLOW")
    green_count = sum(1 for a in all_for_count if a["alert_level"] == "GREEN")

    m1, m2, m3 = st.columns(3)
    m1.metric("RED — Critical Alerts", red_count)
    m2.metric("YELLOW — Warning Alerts", yellow_count)
    m3.metric("GREEN — Normal Signals", green_count)

    if all_for_count:
        adf = pd.DataFrame(all_for_count)
        fig = px.histogram(
            adf,
            x="alert_type",
            color="alert_level",
            barmode="group",
            title="Active Alert Breakdown by Category",
            color_discrete_map={"RED": "#DC2626", "YELLOW": "#D97706", "GREEN": "#0D9488"},
        )
        fig.update_layout(height=280, plot_bgcolor="#FFFFFF")
        st.plotly_chart(fig, use_container_width=True)

    st.subheader("Alert Feed")
    if not alerts_list:
        st.info("No matching alerts found. Run a prediction from Dashboard or Disease Prediction to generate fresh alerts.")
        return

    for alert in alerts_list:
        lvl = alert["alert_level"]
        status_txt = "Resolved" if alert["is_resolved"] else "Active"
        header = f"{lvl} · {alert['title']} ({alert['location_name']} · {alert['disease']}) — {status_txt}"
        with st.container(border=True):
            col_txt, col_act = st.columns([4, 1])
            with col_txt:
                if lvl == "RED":
                    st.error(f"**{header}**\n\n{alert['message']}")
                elif lvl == "YELLOW":
                    st.warning(f"**{header}**\n\n{alert['message']}")
                else:
                    st.success(f"**{header}**\n\n{alert['message']}")
                st.caption(f"Category: {alert['alert_type']} · Recorded: {alert['created_at']}")
            with col_act:
                if not alert["is_resolved"]:
                    if st.button("Resolve", key=f"res_alert_{alert['id']}", use_container_width=True):
                        set_alert_resolved(alert["id"], True)
                        st.rerun()
                else:
                    if st.button("Reopen", key=f"reopen_alert_{alert['id']}", use_container_width=True):
                        set_alert_resolved(alert["id"], False)
                        st.rerun()
                if st.button("Delete", key=f"del_alert_{alert['id']}", use_container_width=True):
                    delete_alert(alert["id"])
                    st.rerun()
