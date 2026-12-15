import React, { useEffect, useState } from 'react';
import {
  Users,
  FileText,
  CalendarClock,
  Send,
  ArrowUpRight,
  Upload,
  Plus,
  Clock,
  CheckCircle2,
  Activity,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { api } from '../lib/api';
import { DashboardData, NavTab } from '../types';

interface DashboardPageProps {
  onNavigate: (tab: NavTab) => void;
  onOpenImport: () => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ onNavigate, onOpenImport }) => {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const res = await api.getDashboard();
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const id = setInterval(load, 5000);
    return () => clearInterval(id);
  }, []);

  if (loading || !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-10 w-64 bg-slate-200 rounded-xl" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 bg-white rounded-2xl border border-slate-200" />
          ))}
        </div>
      </div>
    );
  }

  const kpis = [
    {
      label: 'Total WhatsApp Contacts',
      value: data.kpis.totalContacts.toLocaleString(),
      sub: `${data.kpis.activeContacts.toLocaleString()} active recipients`,
      icon: Users,
      color: 'from-emerald-500 to-teal-600',
      onClick: () => onNavigate('contacts'),
    },
    {
      label: 'Saved Templates',
      value: data.kpis.totalTemplates.toLocaleString(),
      sub: 'Rich media, audio & buttons',
      icon: FileText,
      color: 'from-sky-500 to-indigo-600',
      onClick: () => onNavigate('templates'),
    },
    {
      label: 'Active / Scheduled Jobs',
      value: (data.kpis.scheduledCampaigns + data.kpis.runningCampaigns).toLocaleString(),
      sub: `${data.kpis.runningCampaigns} running now • ${data.kpis.completedCampaigns} completed`,
      icon: CalendarClock,
      color: 'from-violet-500 to-purple-600',
      onClick: () => onNavigate('scheduler'),
    },
    {
      label: 'Messages Dispatched',
      value: data.kpis.totalMessagesSent.toLocaleString(),
      sub: `${data.kpis.deliveryRate}% delivery rate`,
      icon: Send,
      color: 'from-amber-500 to-orange-600',
      onClick: () => onNavigate('scheduler'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Command Center
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Real-time overview of your WhatsApp directory, templates, and scheduled dispatches
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={onOpenImport}
            className="px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:border-emerald-400 text-slate-700 text-sm font-semibold shadow-2xs flex items-center gap-2 transition-colors"
          >
            <Upload className="w-4 h-4 text-emerald-600" />
            Import Excel
          </button>
          <button
            onClick={() => onNavigate('templates')}
            className="px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:border-slate-300 text-slate-700 text-sm font-semibold shadow-2xs flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            New Template
          </button>
          <button
            onClick={() => onNavigate('scheduler')}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm shadow-emerald-600/20 flex items-center gap-2"
          >
            <CalendarClock className="w-4 h-4" />
            Schedule Broadcast
          </button>
        </div>
      </div>

      {/* Empty Contacts Quick-Import Banner */}
      {data.kpis.totalContacts === 0 && (
        <div className="rounded-2xl bg-gradient-to-r from-[#0B1120] via-slate-900 to-emerald-950 text-white p-6 flex flex-wrap items-center justify-between gap-4 shadow-lg">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-400">
              <Activity className="w-3.5 h-3.5" /> Ready to Populate
            </div>
            <h2 className="text-lg font-bold">
              Your workspace Excel file (`mobile numbers-1.xlsx`) is ready for 1-click import!
            </h2>
            <p className="text-sm text-slate-300">
              Import 14,000+ contacts with automatic Zone, District, Assembly, Wing & Designation segmentation.
            </p>
          </div>
          <button
            onClick={onOpenImport}
            className="px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm shadow-lg shadow-emerald-500/25 flex items-center gap-2 shrink-0"
          >
            <Upload className="w-4 h-4" />
            Import Workspace Excel Now
          </button>
        </div>
      )}

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <button
              key={k.label}
              onClick={k.onClick}
              className="text-left bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs hover:shadow-md hover:border-emerald-300/80 transition-all group"
            >
              <div className="flex items-start justify-between">
                <div
                  className={`w-11 h-11 rounded-xl bg-gradient-to-br ${k.color} text-white flex items-center justify-center shadow-sm`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <ArrowUpRight className="w-4 h-4 text-slate-300 group-hover:text-emerald-600 transition-colors" />
              </div>
              <div className="mt-4">
                <div className="text-3xl font-extrabold text-slate-900 tracking-tight">
                  {k.value}
                </div>
                <div className="text-xs font-semibold text-slate-600 mt-1">{k.label}</div>
                <div className="text-[11px] text-slate-400 mt-0.5">{k.sub}</div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Charts + Upcoming */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Top Districts Distribution */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-slate-900">Contacts by Top Districts</h3>
              <p className="text-xs text-slate-500">Audience segmentation across your imported directory</p>
            </div>
            <button
              onClick={() => onNavigate('contacts')}
              className="text-xs font-semibold text-emerald-600 hover:text-emerald-700"
            >
              View Directory →
            </button>
          </div>

          {data.topDistricts.length > 0 ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.topDistricts} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" name="Contacts" fill="#10b981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-64 flex flex-col items-center justify-center text-slate-400 text-sm">
              Import contacts to visualize district distribution
            </div>
          )}
        </div>

        {/* Upcoming Scheduled Queue */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-slate-900">Upcoming Queue</h3>
              <p className="text-xs text-slate-500">Auto-dispatched by background worker</p>
            </div>
            <button
              onClick={() => onNavigate('scheduler')}
              className="text-xs font-semibold text-emerald-600 hover:text-emerald-700"
            >
              Manage →
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto">
            {data.upcoming.length === 0 ? (
              <div className="h-48 flex flex-col items-center justify-center text-center text-slate-400 text-xs px-4">
                <Clock className="w-8 h-8 mb-2 text-slate-300" />
                No upcoming scheduled campaigns. Create one in the Scheduler module!
              </div>
            ) : (
              data.upcoming.map((c) => (
                <div
                  key={c.id}
                  className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900 truncate">{c.name}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        c.status === 'running'
                          ? 'bg-emerald-100 text-emerald-700 animate-pulse'
                          : 'bg-sky-100 text-sky-700'
                      }`}
                    >
                      {c.status}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 truncate">
                    Template: <span className="font-medium text-slate-700">{c.template_name}</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                    <span>{new Date(c.scheduled_at).toLocaleString()}</span>
                    <span className="font-semibold text-slate-700">
                      {c.total_recipients.toLocaleString()} users
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Recent Campaigns */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-slate-900">Recent Broadcast Activity</h3>
          <button
            onClick={() => onNavigate('scheduler')}
            className="text-xs font-semibold text-emerald-600 hover:text-emerald-700"
          >
            All Campaigns →
          </button>
        </div>

        {data.recentCampaigns.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-400">
            No broadcast history yet. Schedule your first WhatsApp campaign!
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-slate-500 border-b border-slate-100">
                <tr>
                  <th className="py-2.5 text-left font-semibold">Campaign</th>
                  <th className="py-2.5 text-left font-semibold">Template</th>
                  <th className="py-2.5 text-left font-semibold">Scheduled Time</th>
                  <th className="py-2.5 text-left font-semibold">Progress</th>
                  <th className="py-2.5 text-left font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.recentCampaigns.map((c) => {
                  const pct =
                    c.total_recipients > 0
                      ? Math.round(((c.sent_count + c.failed_count) / c.total_recipients) * 100)
                      : 0;
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="py-3 font-semibold text-slate-900">{c.name}</td>
                      <td className="py-3 text-slate-600">{c.template_name}</td>
                      <td className="py-3 text-slate-500 text-xs">
                        {new Date(c.scheduled_at).toLocaleString()}
                      </td>
                      <td className="py-3">
                        <div className="flex items-center gap-2">
                          <div className="w-24 h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-emerald-500 rounded-full"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="text-xs font-medium text-slate-600">
                            {c.sent_count}/{c.total_recipients}
                          </span>
                        </div>
                      </td>
                      <td className="py-3">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize bg-slate-100 text-slate-700">
                          {c.status === 'completed' && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          )}
                          {c.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
