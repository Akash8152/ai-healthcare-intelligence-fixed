import { Menu } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AboutCodeView } from './components/AboutCodeView';
import { AlertsView } from './components/AlertsView';
import { AnalyticsView } from './components/AnalyticsView';
import { DashboardView } from './components/DashboardView';
import { DatabaseView } from './components/DatabaseView';
import { HistoricalView } from './components/HistoricalView';
import { PerformanceView } from './components/PerformanceView';
import { PredictionView } from './components/PredictionView';
import { ResourcesView } from './components/ResourcesView';
import { NAV_ITEMS, Sidebar } from './components/Sidebar';
import { WeatherView } from './components/WeatherView';
import type { OverviewData, PageKey } from './types';

const DEFAULT_LOCATIONS = ['Mysuru', 'Bengaluru', 'Chennai', 'Mumbai', 'Delhi', 'Hyderabad'];

export default function App() {
  const [activePage, setActivePage] = useState<PageKey>('dashboard');
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [location, setLocation] = useState('Mysuru');
  const [disease, setDisease] = useState('Dengue');
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchOverview = useCallback(async (loc: string, dis: string) => {
    setLoading(true);
    try {
      const resp = await fetch(
        `/api/overview?location=${encodeURIComponent(loc)}&disease=${encodeURIComponent(dis)}`
      );
      if (resp.ok) {
        setOverview(await resp.json());
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOverview(location, disease);
  }, [location, disease, fetchOverview]);

  const locationNames = overview?.locations?.map((l) => l.name) || DEFAULT_LOCATIONS;
  const activeLabel = NAV_ITEMS.find((n) => n.key === activePage)?.label || 'Dashboard';

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar
        activePage={activePage}
        onSelectPage={setActivePage}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((v) => !v)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        location={location}
        locations={locationNames}
        onChangeLocation={setLocation}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 whitespace-nowrap">
              <span className="text-slate-400 hidden sm:inline">AI Healthcare Intelligence</span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">/</span>
              <span className="font-semibold text-slate-900 truncate">{activeLabel}</span>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">
          {activePage === 'dashboard' && (
            <DashboardView
              data={overview}
              loading={loading}
              disease={disease}
              onChangeDisease={setDisease}
              onRefresh={() => fetchOverview(location, disease)}
            />
          )}
          {activePage === 'weather' && <WeatherView location={location} />}
          {activePage === 'prediction' && <PredictionView location={location} />}
          {activePage === 'analytics' && <AnalyticsView location={location} />}
          {activePage === 'resources' && <ResourcesView location={location} overview={overview} />}
          {activePage === 'alerts' && <AlertsView location={location} />}
          {activePage === 'historical' && <HistoricalView />}
          {activePage === 'performance' && <PerformanceView />}
          {activePage === 'database' && <DatabaseView location={location} />}
          {activePage === 'about' && <AboutCodeView />}
        </main>
      </div>
    </div>
  );
}
