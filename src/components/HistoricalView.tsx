import { Download, Upload } from 'lucide-react';
import { ChangeEvent, useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DiseaseRow } from '../types';

export function HistoricalView() {
  const [rows, setRows] = useState<DiseaseRow[]>([]);
  const [locFilter, setLocFilter] = useState('All');
  const [disFilter, setDisFilter] = useState('All');
  const [searchDate, setSearchDate] = useState('');
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);

  const load = async () => {
    const resp = await fetch('/api/historical');
    if (resp.ok) {
      const json = await resp.json();
      setRows(json.rows || []);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const locations = useMemo(() => ['All', ...Array.from(new Set(rows.map((r) => r.location_name))).sort()], [rows]);
  const diseases = useMemo(() => ['All', ...Array.from(new Set(rows.map((r) => r.disease))).sort()], [rows]);

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (locFilter !== 'All' && r.location_name !== locFilter) return false;
      if (disFilter !== 'All' && r.disease !== disFilter) return false;
      if (searchDate && !r.record_date.includes(searchDate)) return false;
      return true;
    });
  }, [rows, locFilter, disFilter, searchDate]);

  const trendData = useMemo(() => {
    const byDate = new Map<string, { date: string; Dengue: number; Malaria: number; Influenza: number }>();
    for (const r of filtered) {
      const key = r.record_date.slice(0, 7);
      const cur = byDate.get(key) || { date: key, Dengue: 0, Malaria: 0, Influenza: 0 };
      if (r.disease === 'Dengue') cur.Dengue += r.cases;
      else if (r.disease === 'Malaria') cur.Malaria += r.cases;
      else if (r.disease === 'Influenza') cur.Influenza += r.cases;
      byDate.set(key, cur);
    }
    return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
  }, [filtered]);

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadStatus('Importing CSV into SQLite...');
    const text = await file.text();
    const resp = await fetch('/api/upload-csv', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ csv: text }),
    });
    const json = await resp.json();
    if (resp.ok) {
      setUploadStatus(`Imported ${json.inserted} rows and retrained models.`);
      load();
    } else {
      setUploadStatus(`Import failed: ${json.error}`);
    }
    e.target.value = '';
  };

  const handleExport = () => {
    const headers = ['record_date', 'location_name', 'disease', 'season', 'temperature', 'humidity', 'rainfall', 'cases', 'risk_level', 'data_origin'];
    const lines = [
      headers.join(','),
      ...filtered.map((r) => headers.map((h) => String(r[h as keyof DiseaseRow] ?? '')).join(',')),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'historical_healthcare_data.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Historical Data Analytics</h1>
          <p className="text-sm text-slate-500 mt-1">
            Filter stored records, upload custom CSV datasets, and export filtered subsets.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap">
            <Upload className="w-3.5 h-3.5" />
            Upload CSV
            <input type="file" accept=".csv" onChange={handleUpload} className="hidden" />
          </label>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {uploadStatus && (
        <div className="px-4 py-2.5 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg">
          {uploadStatus}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="text-xs font-medium text-slate-600">
          Location
          <select
            value={locFilter}
            onChange={(e) => setLocFilter(e.target.value)}
            className="mt-1 w-full h-9 px-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg"
          >
            {locations.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-slate-600">
          Disease
          <select
            value={disFilter}
            onChange={(e) => setDisFilter(e.target.value)}
            className="mt-1 w-full h-9 px-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg"
          >
            {diseases.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-slate-600">
          Filter Date (YYYY-MM)
          <input
            type="text"
            value={searchDate}
            onChange={(e) => setSearchDate(e.target.value)}
            placeholder="e.g., 2025-07"
            className="mt-1 w-full h-9 px-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg"
          />
        </label>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <h2 className="text-sm font-semibold text-slate-900 mb-3">Historical Case Trends</h2>
        <div className="h-[260px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trendData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} minTickGap={18} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Line type="monotone" dataKey="Dengue" stroke="#0284C7" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="Malaria" stroke="#0D9488" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="Influenza" stroke="#6366F1" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Records Table</h2>
          <span className="text-xs text-slate-500 tabular-nums">{filtered.length} matching rows (showing latest 60)</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs font-medium text-slate-500">
              <tr>
                <th className="text-left px-4 py-2.5">Date</th>
                <th className="text-left px-4 py-2.5">Location</th>
                <th className="text-left px-4 py-2.5">Disease</th>
                <th className="text-left px-4 py-2.5">Season</th>
                <th className="text-right px-4 py-2.5">Temp</th>
                <th className="text-right px-4 py-2.5">Rain</th>
                <th className="text-right px-4 py-2.5">Cases</th>
                <th className="text-left px-4 py-2.5">Risk</th>
                <th className="text-left px-4 py-2.5">Origin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.slice(-60).reverse().map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2 font-mono text-xs text-slate-600">{r.record_date}</td>
                  <td className="px-4 py-2 text-slate-900">{r.location_name}</td>
                  <td className="px-4 py-2 text-slate-700">{r.disease}</td>
                  <td className="px-4 py-2 text-slate-600">{r.season}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{r.temperature}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{r.rainfall}</td>
                  <td className="px-4 py-2 text-right tabular-nums font-medium">{r.cases}</td>
                  <td className="px-4 py-2 text-xs font-medium text-slate-700">{r.risk_level}</td>
                  <td className="px-4 py-2 text-xs text-slate-500">{r.data_origin}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
