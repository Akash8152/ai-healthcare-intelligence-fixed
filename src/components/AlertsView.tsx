import { Check, RotateCcw, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { AlertItem } from '../types';

export function AlertsView({ location }: { location: string }) {
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [scope, setScope] = useState<'active' | 'all'>('active');
  const [level, setLevel] = useState('All');
  const [showResolved, setShowResolved] = useState(false);

  const load = async () => {
    const loc = scope === 'active' ? location : 'All';
    const resp = await fetch(
      `/api/alerts?location=${encodeURIComponent(loc)}&level=${encodeURIComponent(level)}&includeResolved=${showResolved}`
    );
    if (resp.ok) {
      const json = await resp.json();
      setAlerts(json.rows || []);
    }
  };

  useEffect(() => {
    load();
  }, [location, scope, level, showResolved]);

  const toggleResolved = async (id: number, resolved: boolean) => {
    await fetch(`/api/alerts/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resolved }),
    });
    load();
  };

  const remove = async (id: number) => {
    await fetch(`/api/alerts/${id}`, { method: 'DELETE' });
    load();
  };

  const counts = {
    RED: alerts.filter((a) => a.alert_level === 'RED').length,
    YELLOW: alerts.filter((a) => a.alert_level === 'YELLOW').length,
    GREEN: alerts.filter((a) => a.alert_level === 'GREEN').length,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Resource & Outbreak Alerts</h1>
          <p className="text-sm text-slate-500 mt-1">
            GREEN (Normal), YELLOW (Warning), and RED (Critical) alerts stored in SQLite.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setScope('active')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                scope === 'active' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {location}
            </button>
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                scope === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              All Cities
            </button>
          </div>
          <select
            value={level}
            onChange={(e) => setLevel(e.target.value)}
            className="h-8 px-2.5 text-xs font-medium bg-white border border-slate-200 rounded-lg"
          >
            <option value="All">All Levels</option>
            <option value="RED">RED — Critical</option>
            <option value="YELLOW">YELLOW — Warning</option>
            <option value="GREEN">GREEN — Normal</option>
          </select>
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer ml-1">
            <input
              type="checkbox"
              checked={showResolved}
              onChange={(e) => setShowResolved(e.target.checked)}
              className="accent-sky-600"
            />
            Show resolved
          </label>
        </div>
      </div>

      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">RED — Critical Alerts</p>
          <p className="text-2xl font-bold text-red-700 mt-1.5 tabular-nums">{counts.RED}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">YELLOW — Warning Alerts</p>
          <p className="text-2xl font-bold text-amber-700 mt-1.5 tabular-nums">{counts.YELLOW}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">GREEN — Normal Signals</p>
          <p className="text-2xl font-bold text-teal-700 mt-1.5 tabular-nums">{counts.GREEN}</p>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {alerts.length === 0 ? (
          <p className="px-4 py-8 text-sm text-slate-500">No matching alerts found.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {alerts.map((a) => (
              <div key={a.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
                    <span
                      className={`font-mono font-bold ${
                        a.alert_level === 'RED'
                          ? 'text-red-700'
                          : a.alert_level === 'YELLOW'
                          ? 'text-amber-700'
                          : 'text-teal-700'
                      }`}
                    >
                      {a.alert_level}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{a.location_name}</span>
                    <span aria-hidden="true">·</span>
                    <span>{a.disease}</span>
                    <span aria-hidden="true">·</span>
                    <span>{a.alert_type}</span>
                    {a.is_resolved === 1 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-slate-700">Resolved</span>
                      </>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-slate-900">{a.title}</p>
                  <p className="text-xs text-slate-600 mt-0.5">{a.message}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => toggleResolved(a.id, a.is_resolved === 0)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                  >
                    {a.is_resolved === 0 ? <Check className="w-3.5 h-3.5" /> : <RotateCcw className="w-3.5 h-3.5" />}
                    {a.is_resolved === 0 ? 'Resolve' : 'Reopen'}
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(a.id)}
                    aria-label="Delete alert"
                    className="inline-flex items-center p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
