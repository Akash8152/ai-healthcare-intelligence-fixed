import { Search } from 'lucide-react';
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
import type { WeatherInfo } from '../types';

export function WeatherView({ location }: { location: string }) {
  const [cityInput, setCityInput] = useState(location);
  const [weather, setWeather] = useState<WeatherInfo | null>(null);
  const [loading, setLoading] = useState(false);

  const loadCity = async (city: string) => {
    setLoading(true);
    try {
      const resp = await fetch(`/api/weather?city=${encodeURIComponent(city)}`);
      if (resp.ok) {
        setWeather(await resp.json());
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setCityInput(location);
    loadCity(location);
  }, [location]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Weather Forecasting</h1>
        <p className="text-sm text-slate-500 mt-1">
          Open-Meteo live weather lookup, 7-day daily forecast, and local historical records.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          loadCity(cityInput.trim() || location);
        }}
        className="flex flex-col sm:flex-row gap-2 max-w-xl"
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={cityInput}
            onChange={(e) => setCityInput(e.target.value)}
            placeholder="Search any city (e.g., Mysuru, Kochi, Pune)"
            className="w-full h-10 pl-9 pr-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="h-10 px-5 text-sm font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
        >
          {loading ? 'Fetching...' : 'Retrieve Weather'}
        </button>
      </form>

      {weather && (
        <>
          <div
            className={`px-4 py-3 text-xs rounded-xl border ${
              weather.is_live
                ? 'bg-teal-50 border-teal-200 text-teal-900'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            <strong>{weather.is_live ? 'Live API Connected:' : 'Offline Fallback:'}</strong>{' '}
            {weather.source_label} · {weather.city} ({weather.latitude.toFixed(3)}, {weather.longitude.toFixed(3)})
          </div>

          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Temperature', value: `${weather.temperature} °C` },
              { label: 'Humidity', value: `${weather.humidity}%` },
              { label: 'Precipitation', value: `${weather.rainfall} mm` },
              { label: 'Condition', value: weather.condition },
            ].map((m) => (
              <div key={m.label} className="bg-white border border-slate-200 rounded-xl p-4">
                <p className="text-xs font-medium text-slate-500">{m.label}</p>
                <p className="text-xl font-bold text-slate-900 mt-2 tabular-nums">{m.value}</p>
              </div>
            ))}
          </section>

          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <h2 className="text-sm font-semibold text-slate-900 mb-3">7-Day Temperature Forecast (°C)</h2>
              <div className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={weather.forecast}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} width={36} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Line type="monotone" dataKey="temp_max" name="Max Temp" stroke="#0284C7" strokeWidth={2.2} />
                    <Line type="monotone" dataKey="temp_min" name="Min Temp" stroke="#0D9488" strokeWidth={2.2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <h2 className="text-sm font-semibold text-slate-900 mb-3">7-Day Precipitation Forecast (mm)</h2>
              <div className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weather.forecast}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} width={36} />
                    <Tooltip />
                    <Bar dataKey="rainfall" name="Rainfall (mm)" fill="#0EA5E9" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200">
              <h2 className="text-sm font-semibold text-slate-900">7-Day Forecast Schedule</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs font-medium text-slate-500">
                  <tr>
                    <th className="text-left px-4 py-2.5">Date</th>
                    <th className="text-right px-4 py-2.5">Max Temp (°C)</th>
                    <th className="text-right px-4 py-2.5">Min Temp (°C)</th>
                    <th className="text-right px-4 py-2.5">Humidity (%)</th>
                    <th className="text-right px-4 py-2.5">Rainfall (mm)</th>
                    <th className="text-left px-4 py-2.5">Condition</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {weather.forecast.map((d) => (
                    <tr key={d.date} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-700">{d.date}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{d.temp_max}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{d.temp_min}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{d.humidity}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{d.rainfall}</td>
                      <td className="px-4 py-2.5 text-slate-600">{d.condition}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
