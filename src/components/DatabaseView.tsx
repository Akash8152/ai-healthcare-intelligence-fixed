import { Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { LocationItem, SavedPrediction } from '../types';

export function DatabaseView({ location }: { location: string }) {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [locations, setLocations] = useState<LocationItem[]>([]);
  const [predictions, setPredictions] = useState<SavedPrediction[]>([]);
  const [tab, setTab] = useState<'locations' | 'disease' | 'predictions'>('locations');

  const [newCity, setNewCity] = useState('');
  const [newState, setNewState] = useState('Karnataka');
  const [newLat, setNewLat] = useState(12.91);
  const [newLon, setNewLon] = useState(74.85);
  const [newPop, setNewPop] = useState(650000);

  const [dDisease, setDDisease] = useState('Dengue');
  const [dYear, setDYear] = useState(2025);
  const [dMonth, setDMonth] = useState(9);
  const [dCases, setDCases] = useState(150);
  const [dTemp, setDTemp] = useState(27.2);
  const [dHum, setDHum] = useState(78);
  const [dRain, setDRain] = useState(175);
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    const resp = await fetch('/api/db/summary');
    if (resp.ok) {
      const json = await resp.json();
      setCounts(json.counts || {});
      setLocations(json.locations || []);
      setPredictions(json.predictions || []);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const addLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCity.trim()) return;
    await fetch('/api/db/locations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newCity.trim(), state: newState, latitude: newLat, longitude: newLon, population: newPop }),
    });
    setMsg(`Saved location "${newCity.trim()}" in SQLite.`);
    setNewCity('');
    load();
  };

  const removeLocation = async (name: string) => {
    await fetch(`/api/db/locations/${encodeURIComponent(name)}`, { method: 'DELETE' });
    setMsg(`Deleted location "${name}".`);
    load();
  };

  const addDisease = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch('/api/db/disease', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        location_name: location,
        disease: dDisease,
        year: dYear,
        month: dMonth,
        cases: dCases,
        temperature: dTemp,
        humidity: dHum,
        rainfall: dRain,
      }),
    });
    setMsg(`Inserted ${dDisease} record for ${location} into SQLite.`);
    load();
  };

  const removePrediction = async (id: number) => {
    await fetch(`/api/db/predictions/${id}`, { method: 'DELETE' });
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">SQLite Data Management</h1>
        <p className="text-sm text-slate-500 mt-1">
          Live CRUD operations on <span className="font-mono text-xs">AI_Healthcare_Intelligence/database/healthcare_intelligence.db</span>.
        </p>
      </div>

      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {Object.entries(counts).map(([table, count]) => (
          <div key={table} className="bg-white border border-slate-200 rounded-xl p-3.5">
            <p className="text-xs text-slate-500 capitalize">{table.replace(/_/g, ' ')}</p>
            <p className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{count.toLocaleString()}</p>
          </div>
        ))}
      </section>

      <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
        {(
          [
            ['locations', 'Locations'],
            ['disease', 'Insert Disease Record'],
            ['predictions', 'Prediction Results'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              tab === k ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {msg && <p className="text-xs font-medium text-teal-700">{msg}</p>}

      {tab === 'locations' && (
        <div className="space-y-4">
          <form onSubmit={addLocation} className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-6 gap-3 items-end">
            <label className="text-xs font-medium text-slate-600">
              City
              <input value={newCity} onChange={(e) => setNewCity(e.target.value)} required placeholder="Mangaluru" className="mt-1 w-full h-9 px-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg" />
            </label>
            <label className="text-xs font-medium text-slate-600">
              State
              <input value={newState} onChange={(e) => setNewState(e.target.value)} className="mt-1 w-full h-9 px-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg" />
            </label>
            <label className="text-xs font-medium text-slate-600">
              Latitude
              <input type="number" step="0.0001" value={newLat} onChange={(e) => setNewLat(Number(e.target.value))} className="mt-1 w-full h-9 px-2.5 text-sm tabular-nums bg-slate-50 border border-slate-200 rounded-lg" />
            </label>
            <label className="text-xs font-medium text-slate-600">
              Longitude
              <input type="number" step="0.0001" value={newLon} onChange={(e) => setNewLon(Number(e.target.value))} className="mt-1 w-full h-9 px-2.5 text-sm tabular-nums bg-slate-50 border border-slate-200 rounded-lg" />
            </label>
            <label className="text-xs font-medium text-slate-600">
              Population
              <input type="number" min={1000} value={newPop} onChange={(e) => setNewPop(Number(e.target.value))} className="mt-1 w-full h-9 px-2.5 text-sm tabular-nums bg-slate-50 border border-slate-200 rounded-lg" />
            </label>
            <button type="submit" className="h-9 px-4 text-xs font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700 cursor-pointer">
              Save City
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs font-medium text-slate-500">
                <tr>
                  <th className="text-left px-4 py-2.5">Name</th>
                  <th className="text-left px-4 py-2.5">State</th>
                  <th className="text-right px-4 py-2.5">Latitude</th>
                  <th className="text-right px-4 py-2.5">Longitude</th>
                  <th className="text-right px-4 py-2.5">Population</th>
                  <th className="text-right px-4 py-2.5">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {locations.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-medium text-slate-900">{l.name}</td>
                    <td className="px-4 py-2.5 text-slate-600">{l.state}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{l.latitude}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{l.longitude}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{l.population.toLocaleString()}</td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => removeLocation(l.name)}
                        aria-label={`Delete ${l.name}`}
                        className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'disease' && (
        <form onSubmit={addDisease} className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-4 gap-4">
          <label className="text-xs font-medium text-slate-600">
            Disease ({location})
            <select value={dDisease} onChange={(e) => setDDisease(e.target.value)} className="mt-1 w-full h-9 px-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg">
              <option value="Dengue">Dengue</option>
              <option value="Malaria">Malaria</option>
              <option value="Influenza">Influenza</option>
            </select>
          </label>
          <label className="text-xs font-medium text-slate-600">
            Year
            <input type="number" value={dYear} onChange={(e) => setDYear(Number(e.target.value))} className="mt-1 w-full h-9 px-2.5 text-sm tabular-nums bg-slate-50 border border-slate-200 rounded-lg" />
          </label>
          <label className="text-xs font-medium text-slate-600">
            Month
            <input type="number" min={1} max={12} value={dMonth} onChange={(e) => setDMonth(Number(e.target.value))} className="mt-1 w-full h-9 px-2.5 text-sm tabular-nums bg-slate-50 border border-slate-200 rounded-lg" />
          </label>
          <label className="text-xs font-medium text-slate-600">
            Cases
            <input type="number" min={0} value={dCases} onChange={(e) => setDCases(Number(e.target.value))} className="mt-1 w-full h-9 px-2.5 text-sm tabular-nums bg-slate-50 border border-slate-200 rounded-lg" />
          </label>
          <label className="text-xs font-medium text-slate-600">
            Temperature (°C)
            <input type="number" step="0.1" value={dTemp} onChange={(e) => setDTemp(Number(e.target.value))} className="mt-1 w-full h-9 px-2.5 text-sm tabular-nums bg-slate-50 border border-slate-200 rounded-lg" />
          </label>
          <label className="text-xs font-medium text-slate-600">
            Humidity (%)
            <input type="number" value={dHum} onChange={(e) => setDHum(Number(e.target.value))} className="mt-1 w-full h-9 px-2.5 text-sm tabular-nums bg-slate-50 border border-slate-200 rounded-lg" />
          </label>
          <label className="text-xs font-medium text-slate-600">
            Rainfall (mm)
            <input type="number" value={dRain} onChange={(e) => setDRain(Number(e.target.value))} className="mt-1 w-full h-9 px-2.5 text-sm tabular-nums bg-slate-50 border border-slate-200 rounded-lg" />
          </label>
          <div className="flex items-end">
            <button type="submit" className="w-full h-9 px-4 text-sm font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700 cursor-pointer">
              Insert Record
            </button>
          </div>
        </form>
      )}

      {tab === 'predictions' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {predictions.length === 0 ? (
            <p className="px-4 py-6 text-sm text-slate-500">No prediction results stored yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs font-medium text-slate-500">
                <tr>
                  <th className="text-left px-4 py-2.5">City</th>
                  <th className="text-left px-4 py-2.5">Disease</th>
                  <th className="text-left px-4 py-2.5">Risk</th>
                  <th className="text-right px-4 py-2.5">Cases</th>
                  <th className="text-left px-4 py-2.5">Created</th>
                  <th className="text-right px-4 py-2.5">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {predictions.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-medium text-slate-900">{p.location_name}</td>
                    <td className="px-4 py-2.5 text-slate-700">{p.disease}</td>
                    <td className="px-4 py-2.5 text-xs font-semibold text-slate-700">{p.predicted_risk}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{Math.round(p.predicted_cases)}</td>
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-500">{p.created_at}</td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => removePrediction(p.id)}
                        className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
