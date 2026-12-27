"""
AI Healthcare Intelligence — Main Streamlit Application
Project Title: AI-Based Weather Forecasting, Disease Prediction and Healthcare Resource Management System
Tagline: "Predict Diseases. Prepare Resources. Protect Communities."

Run locally with:
    pip install -r requirements.txt
    streamlit run app.py
"""

from __future__ import annotations

import sys
from pathlib import Path

import streamlit as st

BASE_DIR = Path(__file__).resolve().parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from database.db_connection import get_locations, init_database
from pages import (
    about,
    alerts,
    dashboard,
    data_management,
    disease_analytics,
    disease_prediction,
    healthcare_resources,
    historical_data,
    model_performance,
    weather,
)

st.set_page_config(
    page_title="AI Healthcare Intelligence",
    page_icon="✚",
    layout="wide",
    initial_sidebar_state="expanded",
)

# Initialize SQLite database & seed sample CSVs automatically on launch
init_database(seed_if_empty=True)

CUSTOM_CSS = """
<style>
    @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap');

    html, body, [class*="css"] {
        font-family: 'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif;
        color: #0F172A;
    }
    h1, h2, h3, h4 {
        font-family: 'Plus Jakarta Sans', sans-serif !important;
        letter-spacing: -0.02em;
        color: #0F172A;
    }
    .stApp {
        background-color: #F8FAFC;
    }
    section[data-testid="stSidebar"] {
        background-color: #FFFFFF;
        border-right: 1px solid #E2E8F0;
    }
    .metric-card {
        background: #FFFFFF;
        border: 1px solid #E2E8F0;
        border-radius: 12px;
        padding: 16px 18px;
        box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
        height: 100%;
    }
    .metric-label {
        font-size: 0.78rem;
        font-weight: 600;
        color: #64748B;
        margin-bottom: 6px;
    }
    .metric-value {
        font-size: 1.55rem;
        font-weight: 700;
        color: #0F172A;
        font-variant-numeric: tabular-nums;
        line-height: 1.2;
    }
    .metric-sub {
        font-size: 0.75rem;
        color: #64748B;
        margin-top: 6px;
    }
    .panel-box {
        background: #FFFFFF;
        border: 1px solid #E2E8F0;
        border-radius: 12px;
        padding: 20px;
        margin-bottom: 16px;
    }
    .disclaimer-bar {
        background: #F0F9FF;
        border: 1px solid #BAE6FD;
        color: #0C4A6E;
        padding: 10px 14px;
        border-radius: 10px;
        font-size: 0.84rem;
        margin-bottom: 16px;
    }
    .risk-low { color: #0F766E; font-weight: 700; }
    .risk-medium { color: #B45309; font-weight: 700; }
    .risk-high { color: #B91C1C; font-weight: 700; }
    div.stButton > button[kind="primary"] {
        background-color: #0284C7;
        border: none;
        border-radius: 8px;
        font-weight: 600;
    }
    div.stButton > button[kind="primary"]:hover {
        background-color: #0369A1;
    }
</style>
"""
st.markdown(CUSTOM_CSS, unsafe_allow_html=True)

LOGO_PATH = BASE_DIR / "assets" / "logo.svg"

with st.sidebar:
    if LOGO_PATH.exists():
        st.image(str(LOGO_PATH), width=46)
    st.markdown("### AI Healthcare Intelligence")
    st.caption("Predict Diseases. Prepare Resources. Protect Communities.")
    st.divider()

    NAV_ITEMS = [
        "Dashboard",
        "Weather Forecast",
        "Disease Prediction",
        "Disease Analytics",
        "Healthcare Resources",
        "Resource Alerts",
        "Historical Data",
        "Model Performance",
        "Data Management",
        "About Project",
    ]
    selected_page = st.radio("Navigation", NAV_ITEMS, label_visibility="collapsed")

    st.divider()
    locations = get_locations()
    location_names = [loc["name"] for loc in locations] or [
        "Mysuru",
        "Bengaluru",
        "Chennai",
        "Mumbai",
        "Delhi",
        "Hyderabad",
    ]
    selected_location = st.selectbox("Active Location", location_names, index=0)
    st.caption("Local SQLite Prototype · Random Forest ML")

PAGE_ROUTER = {
    "Dashboard": lambda: dashboard.render(selected_location),
    "Weather Forecast": lambda: weather.render(selected_location),
    "Disease Prediction": lambda: disease_prediction.render(selected_location),
    "Disease Analytics": lambda: disease_analytics.render(selected_location),
    "Healthcare Resources": lambda: healthcare_resources.render(selected_location),
    "Resource Alerts": lambda: alerts.render(selected_location),
    "Historical Data": lambda: historical_data.render(selected_location),
    "Model Performance": lambda: model_performance.render(),
    "Data Management": lambda: data_management.render(selected_location),
    "About Project": lambda: about.render(),
}

PAGE_ROUTER[selected_page]()
