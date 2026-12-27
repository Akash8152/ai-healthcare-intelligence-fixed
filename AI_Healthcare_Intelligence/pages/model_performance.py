"""Model Performance Dashboard for Random Forest Classifier & Regressor."""

from __future__ import annotations

import pandas as pd
import plotly.express as px
import plotly.graph_objects as go
import streamlit as st

from ml_models.predict import get_model_metrics
from ml_models.train_model import train_and_evaluate


def render() -> None:
    st.title("Model Performance Dashboard")
    st.caption("Actual evaluation metrics from the trained Scikit-learn Random Forest Classifier and Regressor.")

    col_info, col_btn = st.columns([3, 1])
    with col_btn:
        if st.button("Retrain Both Models", type="primary", use_container_width=True):
            with st.spinner("Training models with time-aware split and saving via Joblib..."):
                metrics = train_and_evaluate()
            st.success("Models retrained and persisted.")
        else:
            metrics = get_model_metrics()

    with col_info:
        st.markdown(
            f'<div class="disclaimer-bar"><strong>Split Strategy:</strong> {metrics["split_strategy"]} '
            f'· Train: {metrics["train_samples"]} rows ({metrics["train_date_range"]}) '
            f'· Test: {metrics["test_samples"]} rows ({metrics["test_date_range"]}) · Origin: <strong>{metrics["data_origin"]}</strong></div>',
            unsafe_allow_html=True,
        )

    st.caption(metrics.get("disclaimer", ""))

    clf = metrics["classifier"]
    reg = metrics["regressor"]

    st.subheader("Model 1: Random Forest Classifier (Risk Category)")
    c1, c2, c3, c4 = st.columns(4)
    c1.metric("Accuracy", f"{clf['accuracy'] * 100:.2f}%")
    c2.metric("Precision (Weighted)", f"{clf['precision'] * 100:.2f}%")
    c3.metric("Recall (Weighted)", f"{clf['recall'] * 100:.2f}%")
    c4.metric("F1-Score (Weighted)", f"{clf['f1_score'] * 100:.2f}%")

    st.subheader("Model 2: Random Forest Regressor (Disease Cases)")
    r1, r2, r3, r4 = st.columns(4)
    r1.metric("MAE", f"{reg['mae']:.2f}")
    r2.metric("MSE", f"{reg['mse']:.2f}")
    r3.metric("RMSE", f"{reg['rmse']:.2f}")
    r4.metric("R-Squared (R²)", f"{reg['r2_score']:.4f}")

    st.divider()
    col_cm, col_imp = st.columns(2)
    with col_cm:
        labels = clf["labels"]
        cm_fig = px.imshow(
            clf["confusion_matrix"],
            text_auto=True,
            x=labels,
            y=labels,
            color_continuous_scale="Blues",
            labels=dict(x="Predicted Risk", y="Actual Risk", color="Count"),
            title="Confusion Matrix (Holdout Test Set)",
        )
        cm_fig.update_layout(height=360)
        st.plotly_chart(cm_fig, use_container_width=True)

    with col_imp:
        imp_df = pd.DataFrame(
            [
                {"Feature": k, "Importance": v, "Model": "Classifier"}
                for k, v in clf["feature_importance"].items()
            ]
            + [
                {"Feature": k, "Importance": v, "Model": "Regressor"}
                for k, v in reg["feature_importance"].items()
            ]
        )
        fig_imp = px.bar(
            imp_df,
            x="Importance",
            y="Feature",
            color="Model",
            orientation="h",
            barmode="group",
            title="Feature Importance Comparison",
            color_discrete_sequence=["#0284C7", "#0D9488"],
        )
        fig_imp.update_layout(height=360, plot_bgcolor="#FFFFFF", yaxis=dict(categoryorder="total ascending"))
        st.plotly_chart(fig_imp, use_container_width=True)

    holdout = metrics.get("holdout_preview", [])
    if holdout:
        st.subheader("Actual vs Predicted Cases (Holdout Test Set)")
        hdf = pd.DataFrame(holdout)
        fig_ap = go.Figure()
        fig_ap.add_trace(go.Scatter(x=list(range(len(hdf))), y=hdf["cases"], name="Actual Cases", mode="lines+markers", line=dict(color="#0284C7")))
        fig_ap.add_trace(go.Scatter(x=list(range(len(hdf))), y=hdf["predicted_cases"], name="Predicted Cases", mode="lines+markers", line=dict(color="#0D9488", dash="dash")))
        fig_ap.update_layout(height=320, xaxis_title="Holdout Sample Index", yaxis_title="Disease Cases", plot_bgcolor="#FFFFFF")
        st.plotly_chart(fig_ap, use_container_width=True)
