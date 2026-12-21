import { type ReactNode } from 'react';
import {
  Database,
  FilePlus2,
  Files,
  Home,
  ReceiptText,
  Settings,
  Truck,
} from 'lucide-react';
import type { CompanySettings, NavTab } from '../types';
import { safeImageSrc } from '../lib/format';

interface AppShellProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  settings: CompanySettings;
  supabaseConnected: boolean;
  onOpenSetup: () => void;
  children: ReactNode;
}

const MAIN_NAV_ITEMS: Array<{ id: Exclude<NavTab, 'settings'>; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'HOME', icon: Home },
  { id: 'generate-lr', label: 'GENERATE LR', icon: FilePlus2 },
  { id: 'all-lrs', label: 'ALL LRs', icon: Files },
  { id: 'generate-bills', label: 'GENERATE BILLS', icon: ReceiptText },
];

export function AppShell({
  activeTab,
  onSelectTab,
  settings,
  supabaseConnected,
  onOpenSetup,
  children,
}: AppShellProps) {
  const logoSrc = safeImageSrc(settings.logo_url);

  const pageTitle: Record<NavTab, string> = {
    home: 'Dashboard',
    'generate-lr': 'Generate LR',
    'all-lrs': 'All LRs',
    'generate-bills': 'Generate Bills',
    settings: 'Company Settings',
  };

  return (
    <div className="min-h-screen bg-half-white text-slate-900 flex flex-col lg:flex-row print-root-reset">
      {/* Desktop Sidebar (Half White + Magenta theme) */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-half-white-card border-r border-magenta-border/70 lg:sticky lg:top-0 lg:h-screen">
        <div className="h-16 px-5 border-b border-magenta-border/60 flex items-center gap-3 shrink-0">
          {logoSrc ? (
            <img
              src={logoSrc}
              alt={settings.company_name}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-lg object-contain border border-magenta-border bg-white shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-lg bg-magenta-primary text-white flex items-center justify-center shrink-0">
              <Truck className="w-5 h-5" />
            </div>
          )}
          <div className="min-w-0">
            <div className="font-display font-bold text-sm text-magenta-deep truncate">
              {settings.company_name || 'Ammaiyappa Transport'}
            </div>
            <div className="text-[11px] text-slate-500 truncate">LR &amp; Billing Desk</div>
          </div>
        </div>

        {/* Exactly four main navigation tabs */}
        <nav className="flex-1 px-3 py-5 space-y-1" aria-label="Main navigation">
          {MAIN_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-xs font-semibold tracking-wide transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-magenta-primary text-white'
                    : 'text-slate-700 hover:text-magenta-deep hover:bg-magenta-soft'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Utility footer */}
        <div className="p-3 border-t border-magenta-border/60 space-y-1">
          <button
            type="button"
            onClick={() => onSelectTab('settings')}
            className={`w-full flex items-center gap-3 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'settings'
                ? 'bg-magenta-soft text-magenta-primary font-semibold'
                : 'text-slate-700 hover:text-magenta-deep hover:bg-magenta-soft/70'
            }`}
          >
            <Settings className="w-4 h-4 shrink-0" />
            <span>Company Settings</span>
          </button>
          {!supabaseConnected && (
            <button
              type="button"
              onClick={onOpenSetup}
              className="w-full flex items-center gap-3 px-3.5 py-2 rounded-lg text-xs font-medium text-magenta-primary hover:bg-magenta-soft transition-colors cursor-pointer whitespace-nowrap"
            >
              <Database className="w-4 h-4 shrink-0" />
              <span>Database Setup Guide</span>
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="no-print lg:hidden sticky top-0 z-30 h-14 bg-half-white-card border-b border-magenta-border/70 px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {logoSrc ? (
            <img
              src={logoSrc}
              alt={settings.company_name}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-md object-contain border border-magenta-border shrink-0"
            />
          ) : (
            <div className="w-8 h-8 rounded-md bg-magenta-primary text-white flex items-center justify-center shrink-0">
              <Truck className="w-4 h-4" />
            </div>
          )}
          <span className="font-display font-bold text-sm text-magenta-deep truncate">
            {settings.company_name || 'Ammaiyappa Transport'}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {!supabaseConnected && (
            <button
              type="button"
              aria-label="Database Setup Guide"
              onClick={onOpenSetup}
              className="p-2 rounded-lg text-magenta-primary hover:bg-magenta-soft cursor-pointer"
            >
              <Database className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            aria-label="Company Settings"
            onClick={() => onSelectTab('settings')}
            className={`p-2 rounded-lg cursor-pointer ${
              activeTab === 'settings'
                ? 'bg-magenta-soft text-magenta-primary'
                : 'text-slate-700 hover:bg-magenta-soft/70'
            }`}
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col print-root-reset">
        {/* Desktop Contextual Header */}
        <header className="no-print hidden lg:flex h-16 bg-half-white-card border-b border-magenta-border/70 px-8 items-center justify-between gap-8 shrink-0">
          <h1 className="text-lg font-bold text-slate-900 whitespace-nowrap shrink-0">
            {pageTitle[activeTab]}
          </h1>
          <div className="flex items-center gap-2 text-xs text-slate-500 whitespace-nowrap shrink-0">
            <span className="text-magenta-deep font-medium">
              {settings.company_name || 'Ammaiyappa Transport'}
            </span>
          </div>
        </header>

        <main className="flex-1 px-4 py-5 pb-24 lg:px-8 lg:py-7 lg:pb-10 max-w-[1360px] w-full mx-auto print-root-reset">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation (4 main tabs) */}
      <nav
        className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-half-white-card border-t border-magenta-border/70 grid grid-cols-4"
        aria-label="Mobile navigation"
      >
        {MAIN_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`flex flex-col items-center justify-center gap-1 text-[10px] font-semibold cursor-pointer ${
                isActive ? 'text-magenta-primary' : 'text-slate-500'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="whitespace-nowrap">
                {item.id === 'generate-lr'
                  ? 'NEW LR'
                  : item.id === 'generate-bills'
                    ? 'BILLS'
                    : item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
