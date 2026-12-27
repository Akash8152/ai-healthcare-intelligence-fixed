"""About Project & VTU Evaluation Reference Page."""

from __future__ import annotations

import streamlit as st


def render() -> None:
    st.title("About AI Healthcare Intelligence")
    st.markdown("**AI-Based Weather Forecasting, Disease Prediction and Healthcare Resource Management System**")
    st.caption('Tagline: "Predict Diseases. Prepare Resources. Protect Communities."')

    st.divider()
    c1, c2 = st.columns(2)
    with c1:
        st.subheader("Project Synopsis & Technology Stack")
        st.markdown(
            """
            - **Language & Backend:** Python 3.11+
            - **Frontend Dashboard:** Streamlit
            - **Machine Learning:** Scikit-learn (`RandomForestClassifier` & `RandomForestRegressor`)
            - **Model Serialization:** Joblib
            - **Data Processing:** Pandas & NumPy
            - **Visualizations:** Plotly & Matplotlib
            - **Database:** SQLite (local prototype) with normalized schema adaptable to MySQL
            - **Weather Integration:** Open-Meteo API with transparent offline fallback
            """
        )
    with c2:
        st.subheader("End-to-End Evaluation Workflow")
        st.markdown(
            """
            1. Select geographical location and target disease.
            2. Retrieve current weather and 7-day forecast from Open-Meteo.
            3. Load historical weather & disease records from SQLite.
            4. Preprocess features (season encoding, lagged case counts, rolling trends).
            5. Predict risk category (`LOW`, `MEDIUM`, `HIGH`) via Random Forest Classifier.
            6. Predict case volume via Random Forest Regressor.
            7. Calculate hospital beds, ventilators, medicines, and supplies per configurable formulas.
            8. Generate `GREEN` / `YELLOW` / `RED` alerts and persist all outputs to SQLite.
            """
        )

    st.info(
        "**Academic & Medical Disclaimer:** This local B.Tech Artificial Intelligence & Data Science "
        "prototype uses synthetic demonstration CSV datasets by default. Model outputs and capacity "
        "calculations are planning estimates for educational demonstration only and are NOT clinically "
        "validated medical recommendations."
    )

    st.subheader("Local Execution Commands")
    st.code("pip install -r requirements.txt\npython data/generate_sample_data.py\npython ml_models/train_model.py\nstreamlit run app.py", language="bash")
