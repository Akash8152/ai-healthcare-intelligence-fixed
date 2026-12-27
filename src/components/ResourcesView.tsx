import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { OverviewData } from '../types';

function stockStatus(req: number, avail: number): string {
  if (avail <= 0 || req > avail) return 'Critical Shortage';
  if (avail < req * 1.2) return 'Low Stock';
  return 'Sufficient';
}

export function ResourcesView({ location, overview }: { location: string; overview: OverviewData | null }) {
  const [disease, setDisease] = useState('Dengue');
  const [cases, setCases] = useState(210);
  const [population, setPopulation] = useState(1250000);
  const [beds, setBeds] = useState(1450);
  const [ventilators, setVentilators] = useState(92);
  const [medicines, setMedicines] = useState(18000);
  const [supplies, setSupplies] = useState(6200);
  const [hospRate, setHospRate] = useState(0.22);
  const [critRate, setCritRate] = useState(0.06);
  const [medPerPat, setMedPerPat] = useState(14);
  const [supPerPat, setSupPerPat] = useState(4.5);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (overview?.resourceConfig && overview.location === location) {
      const c = overview.resourceConfig;
      setPopulation(c.total_population || 1250000);
      setBeds(c.available_beds || 1450);
      setVentilators(c.available_ventilators || 92);
      setMedicines(c.available_medicines || 18000);
      setSupplies(c.available_supplies || 6200);
      setHospRate(c.hospitalization_rate || 0.22);
      setCritRate(c.critical_care_rate || 0.06);
      setMedPerPat(c.medicine_per_patient || 14);
      setSupPerPat(c.supplies_per_patient || 4.5);
      setCases(Math.round(overview.prediction.predicted_cases));
    }
  }, [location, overview?.location]);

  const reqBeds = Math.ceil(cases * hospRate);
  const reqVents = Math.ceil(cases * critRate);
  const reqMeds = Math.ceil(cases * medPerPat);
  const reqSup = Math.ceil(cases * supPerPat);
  const bedsPer1k = Math.round((beds / Math.max(1, population)) * 100000) / 100;
  const ventsPer1k = Math.round((ventilators / Math.max(1, population)) * 100000) / 100;

  const rows = [
    { name: 'Hospital Beds', required: reqBeds, available: beds, status: stockStatus(reqBeds, beds) },
    { name: 'Ventilators', required: reqVents, available: ventilators, status: stockStatus(reqVents, ventilators) },
    { name: 'Essential Medicines (units)', required: reqMeds, available: medicines, status: stockStatus(reqMeds, medicines) },
    { name: 'Medical Supplies (kits)', required: reqSup, available: supplies, status: stockStatus(reqSup, supplies) },
  ];

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const resp = await fetch('/api/resources/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          location_name: location,
          disease,
          predicted_cases: cases,
          total_population: population,
          available_beds: beds,
          available_ventilators: ventilators,
          available_medicines: medicines,
          available_supplies: supplies,
          hospitalization_rate: hospRate,
          critical_care_rate: critRate,
          medicine_per_patient: medPerPat,
          supplies_per_patient: supPerPat,
        }),
      });
      if (resp.ok) {
        setNotice(`Saved capacity configuration and refreshed alerts in SQLite for ${location}.`);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Healthcare Resource Management</h1>
        <p className="text-sm text-slate-500 mt-1">
          Configure demand assumptions and evaluate capacity adequacy for {location}.
        </p>
      </div>

      <div className="px-4 py-3 text-xs text-sky-900 bg-sky-50 border border-sky-200 rounded-xl">
        <strong>Planning Estimates Only:</strong> All capacity ratios and resource requirements are user-configurable formulas for academic planning and NOT medically validated recommendations.
      </div>

      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <label className="block text-xs font-medium text-slate-600">
            Disease Context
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
            Projected Cases
            <input
              type="number"
              min={0}
              value={cases}
              onChange={(e) => setCases(Number(e.target.value))}
              className="mt-1 w-full h-9 px-2.5 text-sm text-slate-900 tabular-nums bg-slate-50 border border-slate-200 rounded-lg"
            />
          </label>
          <label className="block text-xs font-medium text-slate-600">
            Total Population
            <input
              type="number"
              min={1000}
              value={population}
              onChange={(e) => setPopulation(Number(e.target.value))}
              className="mt-1 w-full h-9 px-2.5 text-sm text-slate-900 tabular-nums bg-slate-50 border border-slate-200 rounded-lg"
            />
          </label>
          <label className="block text-xs font-medium text-slate-600">
            Available Hospital Beds
            <input
              type="number"
              min={0}
              value={beds}
              onChange={(e) => setBeds(Number(e.target.value))}
              className="mt-1 w-full h-9 px-2.5 text-sm text-slate-900 tabular-nums bg-slate-50 border border-slate-200 rounded-lg"
            />
          </label>
          <label className="block text-xs font-medium text-slate-600">
            Available Ventilators
            <input
              type="number"
              min={0}
              value={ventilators}
              onChange={(e) => setVentilators(Number(e.target.value))}
              className="mt-1 w-full h-9 px-2.5 text-sm text-slate-900 tabular-nums bg-slate-50 border border-slate-200 rounded-lg"
            />
          </label>
          <label className="block text-xs font-medium text-slate-600">
            Available Medicines (units)
            <input
              type="number"
              min={0}
              value={medicines}
              onChange={(e) => setMedicines(Number(e.target.value))}
              className="mt-1 w-full h-9 px-2.5 text-sm text-slate-900 tabular-nums bg-slate-50 border border-slate-200 rounded-lg"
            />
          </label>
          <label className="block text-xs font-medium text-slate-600">
            Medical Supplies (kits)
            <input
              type="number"
              min={0}
              value={supplies}
              onChange={(e) => setSupplies(Number(e.target.value))}
              className="mt-1 w-full h-9 px-2.5 text-sm text-slate-900 tabular-nums bg-slate-50 border border-slate-200 rounded-lg"
            />
          </label>
          <label className="block text-xs font-medium text-slate-600">
            Medicine per Patient
            <input
              type="number"
              step="0.5"
              min={1}
              value={medPerPat}
              onChange={(e) => setMedPerPat(Number(e.target.value))}
              className="mt-1 w-full h-9 px-2.5 text-sm text-slate-900 tabular-nums bg-slate-50 border border-slate-200 rounded-lg"
            />
          </label>
          <label className="block text-xs font-medium text-slate-600">
            Hospitalization Rate ({Math.round(hospRate * 100)}%)
            <input
              type="range"
              min={0.01}
              max={1}
              step={0.01}
              value={hospRate}
              onChange={(e) => setHospRate(Number(e.target.value))}
              className="mt-2.5 w-full accent-sky-600"
            />
          </label>
          <label className="block text-xs font-medium text-slate-600">
            Critical-Care Rate ({(critRate * 100).toFixed(1)}%)
            <input
              type="range"
              min={0.005}
              max={0.5}
              step={0.005}
              value={critRate}
              onChange={(e) => setCritRate(Number(e.target.value))}
              className="mt-2.5 w-full accent-teal-600"
            />
          </label>
          <label className="block text-xs font-medium text-slate-600">
            Supplies Kits per Patient
            <input
              type="number"
              step="0.5"
              min={0.5}
              value={supPerPat}
              onChange={(e) => setSupPerPat(Number(e.target.value))}
              className="mt-1 w-full h-9 px-2.5 text-sm text-slate-900 tabular-nums bg-slate-50 border border-slate-200 rounded-lg"
            />
          </label>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={saving}
              className="w-full h-9 px-4 text-sm font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Plan to SQLite'}
            </button>
          </div>
        </div>
        {notice && <p className="text-xs font-medium text-teal-700">{notice}</p>}
      </form>

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Beds per 1,000 People</p>
          <p className="text-2xl font-bold text-slate-900 mt-1.5 tabular-nums">{bedsPer1k}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Ventilators per 1,000 People</p>
          <p className="text-2xl font-bold text-slate-900 mt-1.5 tabular-nums">{ventsPer1k}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Bed Status</p>
          <p className="text-lg font-bold text-slate-900 mt-2">{rows[0].status}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Ventilator Status</p>
          <p className="text-lg font-bold text-slate-900 mt-2">{rows[1].status}</p>
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Beds & Ventilators: Available vs Required</h2>
          <div className="h-[250px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={[
                  { name: 'Hospital Beds', Available: beds, Required: reqBeds },
                  { name: 'Ventilators', Available: ventilators, Required: reqVents },
                ]}
              >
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
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Medicines & Supplies: Available vs Required</h2>
          <div className="h-[250px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={[
                  { name: 'Medicines', Available: medicines, Required: reqMeds },
                  { name: 'Supplies', Available: supplies, Required: reqSup },
                ]}
              >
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
        <div className="px-4 py-3 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">Resource Adequacy Breakdown</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs font-medium text-slate-500">
              <tr>
                <th className="text-left px-4 py-2.5">Resource</th>
                <th className="text-right px-4 py-2.5">Required</th>
                <th className="text-right px-4 py-2.5">Available</th>
                <th className="text-right px-4 py-2.5">Surplus / Deficit</th>
                <th className="text-left px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => {
                const gap = r.available - r.required;
                return (
                  <tr key={r.name} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-medium text-slate-900">{r.name}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{r.required.toLocaleString()}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{r.available.toLocaleString()}</td>
                    <td className={`px-4 py-2.5 text-right tabular-nums font-medium ${gap < 0 ? 'text-red-700' : 'text-teal-700'}`}>
                      {gap >= 0 ? `+${gap.toLocaleString()}` : gap.toLocaleString()}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-xs font-semibold ${
                        r.status === 'Critical Shortage'
                          ? 'text-red-700'
                          : r.status === 'Low Stock'
                          ? 'text-amber-700'
                          : 'text-teal-700'
                      }`}
                    >
                      {r.status}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
