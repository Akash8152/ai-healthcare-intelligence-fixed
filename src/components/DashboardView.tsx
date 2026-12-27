import { RefreshCw } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { OverviewData } from '../types';

interface DashboardViewProps {
  data: OverviewData | null;
  loading: boolean;
  disease: string;
  onChangeDisease: (d: string) => void;
  onRefresh: () => void;
}

const RISK_COLORS: Record<string, string> = {
  'LOW RISK': '#0D9488',
  'MEDIUM RISK': '#D97706',
  'HIGH RISK': '#DC2626',
};

export function DashboardView({ data, loading, disease, onChangeDisease, onRefresh }: DashboardViewProps) {
  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-[104px] bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-[270px] bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (!data) return null;

  const { weather, prediction, resources, alerts } = data;
  const unresolvedShortages = alerts.filter((a) => a.alert_level === 'RED' || a.alert_level === 'YELLOW');
  const riskTextClass =
    prediction.predicted_risk === 'HIGH RISK'
      ? 'text-red-700'
      : prediction.predicted_risk === 'MEDIUM RISK'
      ? 'text-amber-700'
      : 'text-teal-700';

  const weatherChartRows = data.weatherHistory.slice(-24).map((w) => ({
    date: w.record_date.slice(0, 7),
    temperature: w.temperature,
    rainfall: w.rainfall,
    humidity: w.humidity,
  }));

  const diseaseTrend = data.diseaseHistory.slice(-18).map((d) => ({
    date: d.record_date.slice(0, 7),
    historical: d.cases,
    predicted: null as number | null,
  }));
  if (diseaseTrend.length > 0) {
    diseaseTrend[diseaseTrend.length - 1].predicted = diseaseTrend[diseaseTrend.length - 1].historical;
    diseaseTrend.push({
      date: 'Next Mo',
      historical: null as unknown as number,
      predicted: Math.round(prediction.predicted_cases),
    });
  }

  const bedData = [
    { name: 'Hospital Beds', Available: resources.available_beds, Required: resources.required_beds },
  ];
  const ventData = [
    { name: 'Ventilators', Available: resources.available_ventilators, Required: resources.required_ventilators },
  ];

  const kpis = [
    {
      label: 'Current Temperature',
      value: `${weather.temperature} °C`,
      sub: weather.condition,
      tone: 'text-slate-900',
    },
    {
      label: 'Humidity',
      value: `${weather.humidity}%`,
      sub: `${weather.latitude.toFixed(2)}°N · ${weather.longitude.toFixed(2)}°E`,
      tone: 'text-slate-900',
    },
    {
      label: 'Rainfall',
      value: `${weather.rainfall} mm`,
      sub: weather.is_live ? 'Open-Meteo live reading' : 'Sample fallback reading',
      tone: 'text-slate-900',
    },
    {
      label: 'Disease Risk Level',
      value: prediction.predicted_risk,
      sub: `${prediction.risk_confidence}% confidence · ${disease}`,
      tone: riskTextClass,
    },
    {
      label: 'Predicted Disease Cases',
      value: `${Math.round(prediction.predicted_cases).toLocaleString()}`,
      sub: `Range ${Math.round(prediction.uncertainty_range[0])}–${Math.round(prediction.uncertainty_range[1])} cases`,
      tone: 'text-slate-900',
    },
    {
      label: 'Available Hospital Beds',
      value: resources.available_beds.toLocaleString(),
      sub: `Req. ${resources.required_beds.toLocaleString()} · ${resources.beds_per_1000} / 1,000`,
      tone: 'text-slate-900',
    },
    {
      label: 'Available Ventilators',
      value: resources.available_ventilators.toLocaleString(),
      sub: `Req. ${resources.required_ventilators.toLocaleString()} · ${resources.ventilators_per_1000} / 1,000`,
      tone: 'text-slate-900',
    },
    {
      label: 'Active Shortage Alerts',
      value: String(unresolvedShortages.length),
      sub: unresolvedShortages.some((a) => a.alert_level === 'RED')
        ? 'Contains RED critical alerts'
        : unresolvedShortages.length > 0
        ? 'YELLOW warning items active'
        : 'All tracked resources nominal',
      tone: unresolvedShortages.some((a) => a.alert_level === 'RED')
        ? 'text-red-700'
        : unresolvedShortages.length > 0
        ? 'text-amber-700'
        : 'text-teal-700',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Healthcare Intelligence Overview</h1>
          <p className="text-sm text-slate-500 mt-1">
            {data.location} · {weather.is_live ? 'Live Open-Meteo API' : 'Offline Sample Weather (NOT Live)'} · Synthetic demonstration disease data
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
            {['Dengue', 'Malaria', 'Influenza'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => onChangeDisease(d)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  disease === d ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {d}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {!weather.is_live && (
        <div className="px-4 py-3 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl">
          <strong>Offline Fallback Active:</strong> {weather.source_label}. Real-time Open-Meteo API could not be reached from this sandbox.
        </div>
      )}

      {/* 8 KPI Metric Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4" aria-label="Key metrics">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
            <p className={`text-2xl font-bold mt-2 tabular-nums ${kpi.tone}`}>{kpi.value}</p>
            <p className="text-xs text-slate-500 mt-1.5 truncate">{kpi.sub}</p>
          </div>
        ))}
      </section>

      {/* Weather Trends (3 charts) */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Temperature Trend (°C)</h2>
          <div className="h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={weatherChartRows}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} minTickGap={18} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} width={34} />
                <Tooltip />
                <Line type="monotone" dataKey="temperature" stroke="#0284C7" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Rainfall Trend (mm)</h2>
          <div className="h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weatherChartRows}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} minTickGap={18} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} width={38} />
                <Tooltip />
                <Bar dataKey="rainfall" fill="#0EA5E9" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Humidity Trend (%)</h2>
          <div className="h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={weatherChartRows}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} minTickGap={18} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} width={34} domain={[0, 100]} />
                <Tooltip />
                <Area type="monotone" dataKey="humidity" stroke="#0D9488" fill="#CCFBF1" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Historical vs Predicted + Risk Distribution */}
      <section className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <div className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-4">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">
            Historical & Predicted {disease} Cases
          </h2>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={diseaseTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} minTickGap={16} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} width={40} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="historical" name="Historical Cases" stroke="#0284C7" strokeWidth={2.2} dot={{ r: 2.5 }} />
                <Line type="monotone" dataKey="predicted" name="Predicted Cases" stroke="#0D9488" strokeWidth={2.5} strokeDasharray="5 4" dot={{ r: 4 }} connectNulls />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-4">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Disease Risk Distribution</h2>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.riskDistribution}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={86}
                  paddingAngle={2}
                >
                  {data.riskDistribution.map((entry) => (
                    <Cell key={entry.name} fill={RISK_COLORS[entry.name] || '#64748B'} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Beds & Ventilators Comparison + Alerts */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Available vs Required Hospital Beds</h2>
          <div className="h-[230px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={bedData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Available" fill="#0D9488" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Required" fill="#0284C7" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Available vs Required Ventilators</h2>
          <div className="h-[230px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ventData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Available" fill="#0D9488" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Required" fill="#D97706" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Active Alerts for {data.location}</h2>
          <span className="text-xs text-slate-500 tabular-nums">{alerts.length} records</span>
        </div>
        {alerts.length === 0 ? (
          <p className="px-4 py-6 text-sm text-slate-500">No active alerts recorded.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {alerts.slice(0, 6).map((a) => (
              <div key={a.id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-medium text-slate-900">
                    <span
                      className={`mr-2 font-mono text-xs font-semibold ${
                        a.alert_level === 'RED'
                          ? 'text-red-700'
                          : a.alert_level === 'YELLOW'
                          ? 'text-amber-700'
                          : 'text-teal-700'
                      }`}
                    >
                      {a.alert_level}
                    </span>
                    {a.title}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">{a.message}</p>
                </div>
                <span className="text-xs text-slate-400 whitespace-nowrap">
                  {a.alert_type} · {a.disease}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
