import { RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ModelMetrics } from '../types';

export function PerformanceView() {
  const [metrics, setMetrics] = useState<ModelMetrics | null>(null);
  const [training, setTraining] = useState(false);

  const load = async () => {
    const resp = await fetch('/api/metrics');
    if (resp.ok) setMetrics(await resp.json());
  };

  useEffect(() => {
    load();
  }, []);

  const retrain = async () => {
    setTraining(true);
    try {
      const resp = await fetch('/api/retrain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ n_estimators: 70, max_depth: 11 }),
      });
      if (resp.ok) setMetrics(await resp.json());
    } finally {
      setTraining(false);
    }
  };

  if (!metrics) {
    return <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />;
  }

  const { classifier, regressor } = metrics;
  const featureRows = Object.keys(classifier.feature_importance).map((k) => ({
    feature: k,
    Classifier: Number((classifier.feature_importance[k] * 100).toFixed(1)),
    Regressor: Number(((regressor.feature_importance[k] || 0) * 100).toFixed(1)),
  }));

  const holdoutRows = metrics.holdout_preview.map((h, i) => ({
    idx: i + 1,
    actual: h.cases,
    predicted: h.predicted_cases,
  }));

  const maxCm = Math.max(1, ...classifier.confusion_matrix.flat());

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Model Performance Dashboard</h1>
          <p className="text-sm text-slate-500 mt-1">
            {metrics.split_strategy} · Train {metrics.train_samples} ({metrics.train_date_range}) · Test {metrics.test_samples} ({metrics.test_date_range})
          </p>
        </div>
        <button
          type="button"
          onClick={retrain}
          disabled={training}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700 disabled:opacity-60 cursor-pointer whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${training ? 'animate-spin' : ''}`} />
          {training ? 'Retraining...' : 'Retrain Models'}
        </button>
      </div>

      <div className="px-4 py-3 text-xs text-sky-900 bg-sky-50 border border-sky-200 rounded-xl">
        <strong>Dataset Origin:</strong> {metrics.data_origin} · {metrics.disclaimer}
      </div>

      <section>
        <h2 className="text-sm font-semibold text-slate-900 mb-3">Model 1: Random Forest Classifier</h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Accuracy', value: `${(classifier.accuracy * 100).toFixed(2)}%` },
            { label: 'Precision (Weighted)', value: `${(classifier.precision * 100).toFixed(2)}%` },
            { label: 'Recall (Weighted)', value: `${(classifier.recall * 100).toFixed(2)}%` },
            { label: 'F1-Score (Weighted)', value: `${(classifier.f1_score * 100).toFixed(2)}%` },
          ].map((m) => (
            <div key={m.label} className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">{m.label}</p>
              <p className="text-2xl font-bold text-slate-900 mt-1.5 tabular-nums">{m.value}</p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-sm font-semibold text-slate-900 mb-3">Model 2: Random Forest Regressor</h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'MAE', value: regressor.mae.toFixed(2) },
            { label: 'MSE', value: regressor.mse.toFixed(2) },
            { label: 'RMSE', value: regressor.rmse.toFixed(2) },
            { label: 'R-Squared (R²)', value: regressor.r2_score.toFixed(4) },
          ].map((m) => (
            <div key={m.label} className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">{m.label}</p>
              <p className="text-2xl font-bold text-slate-900 mt-1.5 tabular-nums">{m.value}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 overflow-x-auto">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Confusion Matrix (Holdout Test Set)</h2>
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr>
                <th className="p-2 text-left text-slate-500 font-medium">Actual \ Pred</th>
                {classifier.labels.map((l) => (
                  <th key={l} className="p-2 text-center text-slate-600 font-medium">
                    {l.replace(' RISK', '')}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {classifier.confusion_matrix.map((row, i) => (
                <tr key={classifier.labels[i]}>
                  <td className="p-2 font-medium text-slate-700 whitespace-nowrap">
                    {classifier.labels[i].replace(' RISK', '')}
                  </td>
                  {row.map((val, j) => {
                    const alpha = 0.08 + (val / maxCm) * 0.8;
                    return (
                      <td
                        key={`${i}-${j}`}
                        className="p-4 text-center font-mono text-sm font-semibold tabular-nums border border-white rounded"
                        style={{
                          backgroundColor: `rgba(2, 132, 199, ${alpha})`,
                          color: val / maxCm > 0.5 ? '#FFFFFF' : '#0F172A',
                        }}
                      >
                        {val}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Feature Importance (%)</h2>
          <div className="h-[270px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={featureRows} layout="vertical" margin={{ left: 26 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis type="category" dataKey="feature" tick={{ fontSize: 11, fill: '#475569' }} width={115} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Classifier" fill="#0284C7" radius={[0, 3, 3, 0]} />
                <Bar dataKey="Regressor" fill="#0D9488" radius={[0, 3, 3, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-4">
        <h2 className="text-sm font-semibold text-slate-900 mb-3">Actual vs Predicted Cases (Holdout Window)</h2>
        <div className="h-[260px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={holdoutRows}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="idx" tick={{ fontSize: 11, fill: '#64748B' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Line type="monotone" dataKey="actual" name="Actual Cases" stroke="#0284C7" strokeWidth={2} dot={{ r: 2 }} />
              <Line type="monotone" dataKey="predicted" name="Predicted Cases" stroke="#0D9488" strokeWidth={2} strokeDasharray="4 4" dot={{ r: 2 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
