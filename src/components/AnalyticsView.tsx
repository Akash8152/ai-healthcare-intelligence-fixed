import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import type { DiseaseRow } from '../types';

function pearson(xs: number[], ys: number[]): number {
  const n = xs.length;
  if (n < 2) return 0;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i++) {
    const a = xs[i] - mx;
    const b = ys[i] - my;
    num += a * b;
    dx += a * a;
    dy += b * b;
  }
  const den = Math.sqrt(dx * dy);
  return den === 0 ? 0 : Math.round((num / den) * 100) / 100;
}

export function AnalyticsView({ location }: { location: string }) {
  const [rows, setRows] = useState<DiseaseRow[]>([]);
  const [scope, setScope] = useState('All');

  useEffect(() => {
    fetch('/api/historical')
      .then((r) => r.json())
      .then((j) => setRows(j.rows || []));
  }, []);

  const filtered = useMemo(
    () => (scope === 'All' ? rows : rows.filter((r) => r.location_name === scope)),
    [rows, scope]
  );

  const seasonalData = useMemo(() => {
    const seasons = ['Winter', 'Summer', 'Monsoon', 'Post-Monsoon'];
    return seasons.map((s) => {
      const bucket = filtered.filter((r) => r.season === s);
      const avg = (d: string) => {
        const sub = bucket.filter((r) => r.disease === d);
        return sub.length ? Math.round(sub.reduce((a, b) => a + b.cases, 0) / sub.length) : 0;
      };
      return { season: s, Dengue: avg('Dengue'), Malaria: avg('Malaria'), Influenza: avg('Influenza') };
    });
  }, [filtered]);

  const cityData = useMemo(() => {
    const cities = Array.from(new Set(rows.map((r) => r.location_name))).sort();
    return cities.map((c) => {
      const sub = rows.filter((r) => r.location_name === c);
      const sum = (d: string) => sub.filter((r) => r.disease === d).reduce((a, b) => a + b.cases, 0);
      return { city: c, Dengue: sum('Dengue'), Malaria: sum('Malaria'), Influenza: sum('Influenza') };
    });
  }, [rows]);

  const corrMatrix = useMemo(() => {
    const cols: Array<{ key: keyof DiseaseRow; label: string }> = [
      { key: 'temperature', label: 'Temp' },
      { key: 'humidity', label: 'Humidity' },
      { key: 'rainfall', label: 'Rainfall' },
      { key: 'cases', label: 'Cases' },
      { key: 'prev_month_cases', label: 'Prev 1M' },
    ];
    return {
      cols,
      values: cols.map((a) =>
        cols.map((b) =>
          pearson(
            filtered.map((r) => Number(r[a.key])),
            filtered.map((r) => Number(r[b.key]))
          )
        )
      ),
    };
  }, [filtered]);

  const scatterDengue = filtered
    .filter((r) => r.disease === 'Dengue')
    .slice(-120)
    .map((r) => ({ rainfall: r.rainfall, cases: r.cases, humidity: r.humidity }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Disease Analytics</h1>
          <p className="text-sm text-slate-500 mt-1">
            Seasonal transmission patterns, rainfall correlations, and city-wise burden analysis.
          </p>
        </div>
        <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
          {['All', location].map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setScope(opt)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                scope === opt ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt === 'All' ? 'All Cities' : opt}
            </button>
          ))}
        </div>
      </div>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Average Monthly Cases by Season</h2>
          <div className="h-[270px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={seasonalData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="season" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Dengue" fill="#0284C7" radius={[3, 3, 0, 0]} />
                <Bar dataKey="Malaria" fill="#0D9488" radius={[3, 3, 0, 0]} />
                <Bar dataKey="Influenza" fill="#6366F1" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Rainfall vs Dengue Cases (Bubble = Humidity)</h2>
          <div className="h-[270px]">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis type="number" dataKey="rainfall" name="Rainfall (mm)" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis type="number" dataKey="cases" name="Cases" tick={{ fontSize: 11, fill: '#64748B' }} />
                <ZAxis type="number" dataKey="humidity" range={[25, 180]} name="Humidity (%)" />
                <Tooltip cursor={{ strokeDasharray: '3 3' }} />
                <Scatter name="Dengue Records" data={scatterDengue} fill="#0284C7" fillOpacity={0.65} />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 overflow-x-auto">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Weather–Disease Correlation Matrix</h2>
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr>
                <th className="p-2 text-left text-slate-500 font-medium" />
                {corrMatrix.cols.map((c) => (
                  <th key={c.key} className="p-2 text-center text-slate-600 font-medium">
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {corrMatrix.cols.map((rowCol, i) => (
                <tr key={rowCol.key}>
                  <td className="p-2 font-medium text-slate-700 whitespace-nowrap">{rowCol.label}</td>
                  {corrMatrix.values[i].map((val, j) => {
                    const intensity = Math.min(1, Math.abs(val));
                    const bg =
                      val >= 0
                        ? `rgba(13, 148, 136, ${0.12 + intensity * 0.65})`
                        : `rgba(2, 132, 199, ${0.12 + intensity * 0.45})`;
                    return (
                      <td
                        key={`${i}-${j}`}
                        className="p-2.5 text-center font-mono tabular-nums border border-white rounded"
                        style={{
                          backgroundColor: bg,
                          color: intensity > 0.55 ? '#FFFFFF' : '#0F172A',
                        }}
                      >
                        {val.toFixed(2)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Cumulative Case Burden by City</h2>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={cityData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="city" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Dengue" stackId="a" fill="#0284C7" />
                <Bar dataKey="Malaria" stackId="a" fill="#0D9488" />
                <Bar dataKey="Influenza" stackId="a" fill="#6366F1" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>
    </div>
  );
}
