import { Upload } from 'lucide-react';
import { ChangeEvent, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { PredictionResult, SavedPrediction } from '../types';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function PredictionView({ location }: { location: string }) {
  const [disease, setDisease] = useState('Dengue');
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const [temperature, setTemperature] = useState(27.5);
  const [humidity, setHumidity] = useState(76);
  const [rainfall, setRainfall] = useState(145);
  const [historicalCases, setHistoricalCases] = useState(140);
  const [previousTrend, setPreviousTrend] = useState(128);
  const [result, setResult] = useState<PredictionResult | null>(null);
  const [history, setHistory] = useState<SavedPrediction[]>([]);
  const [busy, setBusy] = useState(false);
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);

  const loadHistory = async () => {
    const resp = await fetch(`/api/predictions?location=${encodeURIComponent(location)}`);
    if (resp.ok) {
      const json = await resp.json();
      setHistory(json.rows || []);
    }
  };

  useEffect(() => {
    loadHistory();
  }, [location]);

  const runPrediction = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const resp = await fetch('/api/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          location_name: location,
          disease,
          month,
          temperature,
          humidity,
          rainfall,
          historical_cases: historicalCases,
          previous_trend: previousTrend,
        }),
      });
      if (resp.ok) {
        const json = await resp.json();
        setResult(json.prediction);
        setHistory(json.history || []);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCsvUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadMsg('Uploading CSV and retraining Random Forest models...');
    const text = await file.text();
    const resp = await fetch('/api/upload-csv', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ csv: text }),
    });
    const json = await resp.json();
    if (resp.ok) {
      setUploadMsg(
        `Ingested ${json.inserted} rows into SQLite and retrained. Accuracy: ${(json.metrics.classifier.accuracy * 100).toFixed(1)}% · R²: ${json.metrics.regressor.r2_score}`
      );
    } else {
      setUploadMsg(`Error: ${json.error}`);
    }
    e.target.value = '';
  };

  const probData = result
    ? Object.entries(result.class_probabilities).map(([name, value]) => ({ name, value }))
    : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Disease Prediction (Random Forest)</h1>
        <p className="text-sm text-slate-500 mt-1">
          Dual Random Forest models predict risk category and case count for {location}.
        </p>
      </div>

      <div className="px-4 py-3 text-xs text-sky-900 bg-sky-50 border border-sky-200 rounded-xl">
        <strong>Transparency Notice:</strong> Models trained on synthetic demonstration CSV data are NOT clinically validated. Upload verified historical records below to retrain.
      </div>

      <form onSubmit={runPrediction} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <label className="block text-xs font-medium text-slate-600">
            Disease
            <select
              value={disease}
              onChange={(e) => setDisease(e.target.value)}
              className="mt-1 w-full h-9 px-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg"
            >
              <option value="Dengue">Dengue</option>
              <option value="Malaria">Malaria</option>
              <option value="Influenza">Influenza</option>
            </select>
          </label>
          <label className="block text-xs font-medium text-slate-600">
            Forecast Month
            <select
              value={month}
              onChange={(e) => setMonth(Number(e.target.value))}
              className="mt-1 w-full h-9 px-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg"
            >
              {MONTHS.map((m, i) => (
                <option key={m} value={i + 1}>
                  {i + 1} · {m}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-medium text-slate-600">
            Temperature (°C)
            <input
              type="number"
              step="0.1"
              value={temperature}
              onChange={(e) => setTemperature(Number(e.target.value))}
              className="mt-1 w-full h-9 px-2.5 text-sm text-slate-900 tabular-nums bg-slate-50 border border-slate-200 rounded-lg"
            />
          </label>
          <label className="block text-xs font-medium text-slate-600">
            Humidity (%)
            <input
              type="number"
              step="1"
              value={humidity}
              onChange={(e) => setHumidity(Number(e.target.value))}
              className="mt-1 w-full h-9 px-2.5 text-sm text-slate-900 tabular-nums bg-slate-50 border border-slate-200 rounded-lg"
            />
          </label>
          <label className="block text-xs font-medium text-slate-600">
            Rainfall (mm)
            <input
              type="number"
              step="1"
              value={rainfall}
              onChange={(e) => setRainfall(Number(e.target.value))}
              className="mt-1 w-full h-9 px-2.5 text-sm text-slate-900 tabular-nums bg-slate-50 border border-slate-200 rounded-lg"
            />
          </label>
          <label className="block text-xs font-medium text-slate-600">
            Previous Month Cases
            <input
              type="number"
              step="1"
              value={historicalCases}
              onChange={(e) => setHistoricalCases(Number(e.target.value))}
              className="mt-1 w-full h-9 px-2.5 text-sm text-slate-900 tabular-nums bg-slate-50 border border-slate-200 rounded-lg"
            />
          </label>
          <label className="block text-xs font-medium text-slate-600">
            3-Month Avg Trend
            <input
              type="number"
              step="1"
              value={previousTrend}
              onChange={(e) => setPreviousTrend(Number(e.target.value))}
              className="mt-1 w-full h-9 px-2.5 text-sm text-slate-900 tabular-nums bg-slate-50 border border-slate-200 rounded-lg"
            />
          </label>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={busy}
              className="w-full h-9 px-4 text-sm font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {busy ? 'Predicting...' : 'Run Prediction'}
            </button>
          </div>
        </div>
      </form>

      {result && (
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-slate-500">Classifier Prediction</p>
              <p
                className={`text-2xl font-bold mt-2 ${
                  result.predicted_risk === 'HIGH RISK'
                    ? 'text-red-700'
                    : result.predicted_risk === 'MEDIUM RISK'
                    ? 'text-amber-700'
                    : 'text-teal-700'
                }`}
              >
                {result.predicted_risk}
              </p>
              <p className="text-xs text-slate-500 mt-1">Confidence: {result.risk_confidence}% · {result.season}</p>
            </div>
            <div className="border-t border-slate-100 pt-4">
              <p className="text-xs font-medium text-slate-500">Regressor Prediction</p>
              <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {Math.round(result.predicted_cases).toLocaleString()} cases
              </p>
              <p className="text-xs text-slate-500 mt-1 tabular-nums">
                Tree spread interval: {Math.round(result.uncertainty_range[0])}–{Math.round(result.uncertainty_range[1])}
              </p>
            </div>
          </div>

          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-4">
            <h2 className="text-sm font-semibold text-slate-900 mb-3">Random Forest Class Probabilities (%)</h2>
            <div className="h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={probData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} width={36} />
                  <Tooltip />
                  <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                    {probData.map((entry) => (
                      <Cell
                        key={entry.name}
                        fill={
                          entry.name === 'HIGH RISK'
                            ? '#DC2626'
                            : entry.name === 'MEDIUM RISK'
                            ? '#D97706'
                            : '#0D9488'
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>
      )}

      <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Upload Historical CSV & Retrain Models</h2>
          <p className="text-xs text-slate-500 mt-1">
            Required columns: location, disease, temperature, humidity, rainfall, cases.
          </p>
          {uploadMsg && <p className="text-xs font-medium text-teal-700 mt-2">{uploadMsg}</p>}
        </div>
        <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap shrink-0 transition-colors">
          <Upload className="w-3.5 h-3.5" />
          Upload CSV
          <input type="file" accept=".csv" onChange={handleCsvUpload} className="hidden" />
        </label>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">Saved Prediction History (SQLite)</h2>
        </div>
        {history.length === 0 ? (
          <p className="px-4 py-6 text-sm text-slate-500">No saved predictions yet for {location}. Run a prediction above to persist it.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs font-medium text-slate-500">
                <tr>
                  <th className="text-left px-4 py-2.5">Disease</th>
                  <th className="text-left px-4 py-2.5">Season</th>
                  <th className="text-right px-4 py-2.5">Temp</th>
                  <th className="text-right px-4 py-2.5">Humidity</th>
                  <th className="text-right px-4 py-2.5">Rainfall</th>
                  <th className="text-right px-4 py-2.5">Pred. Cases</th>
                  <th className="text-left px-4 py-2.5">Risk</th>
                  <th className="text-right px-4 py-2.5">Conf.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((h) => (
                  <tr key={h.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-medium text-slate-900">{h.disease}</td>
                    <td className="px-4 py-2.5 text-slate-600">{h.season}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{h.temperature} °C</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{h.humidity}%</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{h.rainfall} mm</td>
                    <td className="px-4 py-2.5 text-right tabular-nums font-medium">{Math.round(h.predicted_cases)}</td>
                    <td
                      className={`px-4 py-2.5 text-xs font-semibold ${
                        h.predicted_risk === 'HIGH RISK'
                          ? 'text-red-700'
                          : h.predicted_risk === 'MEDIUM RISK'
                          ? 'text-amber-700'
                          : 'text-teal-700'
                      }`}
                    >
                      {h.predicted_risk}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{h.risk_confidence}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
