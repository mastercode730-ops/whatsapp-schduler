import React from 'react';
import {
  LayoutDashboard,
  Users,
  FileText,
  CalendarClock,
  Settings,
  MessageSquareText,
  Activity,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { AuthUser, NavTab } from '../types';

interface LayoutProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  workerRunning: boolean;
  provider: string;
  user: AuthUser;
  onLogout: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: NavTab; label: string; desc: string; icon: React.ComponentType<any> }[] = [
  { id: 'dashboard', label: 'Dashboard', desc: 'Overview & analytics', icon: LayoutDashboard },
  { id: 'contacts', label: 'Contacts & Excel', desc: 'CRUD & bulk import', icon: Users },
  { id: 'templates', label: 'Template Studio', desc: 'Media, text & buttons', icon: FileText },
  { id: 'scheduler', label: 'Scheduler', desc: 'Campaigns & automation', icon: CalendarClock },
  { id: 'settings', label: 'Gateway Settings', desc: 'API & test dispatch', icon: Settings },
];

export const Layout: React.FC<LayoutProps> = ({
  activeTab,
  onTabChange,
  workerRunning,
  provider,
  user,
  onLogout,
  children,
}) => {
  const providerLabel =
    provider === 'whatsapp_qr'
      ? 'WhatsApp QR'
      : provider === 'meta_cloud'
      ? 'Meta Cloud API'
      : provider === 'webhook'
      ? 'Custom Webhook'
      : 'Sandbox Simulator';

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Sidebar */}
      <aside className="w-68 shrink-0 bg-[#0B1120] text-slate-200 flex flex-col border-r border-slate-800/80 sticky top-0 h-screen">
        <div className="px-6 py-5 border-b border-slate-800/80 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center shadow-lg shadow-emerald-500/20">
            <MessageSquareText className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="font-bold text-white tracking-tight text-lg leading-tight">PulseWA</div>
            <div className="text-[11px] font-medium text-emerald-400/90 tracking-wide uppercase">
              Scheduler Portal
            </div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1.5 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onTabChange(item.id)}
                className={`w-full flex items-center gap-3.5 px-3.5 py-3 rounded-xl text-left transition-all duration-150 group ${
                  active
                    ? 'bg-emerald-500/15 text-white border border-emerald-500/30 shadow-sm'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 border border-transparent'
                }`}
              >
                <div
                  className={`p-2 rounded-lg transition-colors ${
                    active
                      ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/30'
                      : 'bg-slate-800/80 text-slate-400 group-hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">{item.label}</div>
                  <div className="text-[11px] text-slate-400 truncate">{item.desc}</div>
                </div>
              </button>
            );
          })}
        </nav>

        {/* Worker Status Footer */}
        <div className="p-4 border-t border-slate-800/80 space-y-2.5">
          <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] uppercase tracking-wider font-semibold text-slate-400 flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-emerald-400" />
                Scheduler Engine
              </span>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-400">
                <span
                  className={`w-2 h-2 rounded-full ${
                    workerRunning ? 'bg-emerald-400 animate-pulse' : 'bg-rose-500'
                  }`}
                />
                {workerRunning ? 'Live' : 'Offline'}
              </span>
            </div>
            <div className="mt-2 pt-2 border-t border-slate-800/80 flex items-center justify-between text-xs">
              <span className="text-slate-400">Gateway</span>
              <span className="font-medium text-slate-200">{providerLabel}</span>
            </div>
          </div>

          <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate">{user.username}</div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400 flex items-center gap-1 mt-0.5">
                <ShieldCheck className="w-3 h-3" />
                {user.role}
              </div>
            </div>
            <button
              onClick={onLogout}
              className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition-colors"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 flex flex-col">
        <div className="flex-1 p-6 lg:p-8 max-w-[1600px] w-full mx-auto">{children}</div>
      </main>
    </div>
  );
};
