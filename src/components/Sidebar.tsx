import {
  Activity,
  BarChart3,
  Bell,
  CloudRain,
  Database,
  FileSpreadsheet,
  Gauge,
  Hospital,
  Info,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { BrandLogo } from './Logo';
import type { PageKey } from '../types';

export const NAV_ITEMS: Array<{ key: PageKey; label: string; icon: typeof LayoutDashboard }> = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'weather', label: 'Weather Forecast', icon: CloudRain },
  { key: 'prediction', label: 'Disease Prediction', icon: Activity },
  { key: 'analytics', label: 'Disease Analytics', icon: BarChart3 },
  { key: 'resources', label: 'Healthcare Resources', icon: Hospital },
  { key: 'alerts', label: 'Resource Alerts', icon: Bell },
  { key: 'historical', label: 'Historical Data', icon: FileSpreadsheet },
  { key: 'performance', label: 'Model Performance', icon: Gauge },
  { key: 'database', label: 'Data Management', icon: Database },
  { key: 'about', label: 'About Project', icon: Info },
];

interface SidebarProps {
  activePage: PageKey;
  onSelectPage: (p: PageKey) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  location: string;
  locations: string[];
  onChangeLocation: (loc: string) => void;
}

export function Sidebar({
  activePage,
  onSelectPage,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  location,
  locations,
  onChangeLocation,
}: SidebarProps) {
  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/30 lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex flex-col bg-white border-r border-slate-200 transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        } ${collapsed ? 'w-[72px]' : 'w-[252px]'}`}
      >
        <div className="flex items-center justify-between gap-2 px-4 h-16 border-b border-slate-200 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo size={32} />
            {!collapsed && (
              <span className="font-display text-sm font-bold text-slate-900 truncate whitespace-nowrap">
                AI Healthcare Intelligence
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden lg:inline-flex p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        {!collapsed && (
          <div className="px-4 py-3 border-b border-slate-100">
            <label htmlFor="sidebar-location" className="block text-[11px] font-medium text-slate-500 mb-1.5">
              Active Location
            </label>
            <select
              id="sidebar-location"
              value={location}
              onChange={(e) => onChangeLocation(e.target.value)}
              className="w-full h-9 px-2.5 text-sm font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
            >
              {locations.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>
        )}

        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-0.5" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  onSelectPage(item.key);
                  onCloseMobile();
                }}
                title={collapsed ? item.label : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2 text-[13px] font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-sky-50 text-sky-800'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                } ${collapsed ? 'justify-center px-0' : ''}`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-sky-600' : 'text-slate-400'}`} />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {!collapsed && (
          <div className="px-4 py-3 border-t border-slate-200 text-[11px] text-slate-500 leading-relaxed">
            <p className="font-medium text-slate-700">Python · Streamlit · SQLite</p>
            <p>Random Forest ML Prototype</p>
          </div>
        )}
      </aside>
    </>
  );
}
