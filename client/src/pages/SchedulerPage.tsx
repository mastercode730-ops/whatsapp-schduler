import React, { useState, useEffect, useCallback } from 'react';
import {
  CalendarClock,
  Send,
  Users,
  Filter,
  UserCheck,
  Play,
  Pause,
  XCircle,
  Trash2,
  Eye,
  Clock,
  CheckCircle2,
  Loader2,
  Search,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  AudienceFilter,
  Campaign,
  Contact,
  ContactFacets,
  MessageTemplate,
} from '../types';
import { CampaignLogsModal } from '../components/CampaignLogsModal';

function toLocalDateTimeInput(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

function formatCountdown(iso: string, nowMs: number) {
  const diff = Date.parse(iso) - nowMs;
  if (diff <= 0) return 'Dispatching...';
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (days > 0) return `in ${days}d ${pad(hrs)}h ${pad(mins)}m`;
  return `in ${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
}

export const SchedulerPage: React.FC = () => {
  const [templates, setTemplates] = useState<MessageTemplate[]>([]);
  const [facets, setFacets] = useState<ContactFacets | null>(null);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [nowMs, setNowMs] = useState(Date.now());

  // New Campaign Form
  const [name, setName] = useState('');
  const [templateId, setTemplateId] = useState<number | ''>('');
  const [audienceType, setAudienceType] = useState<'all' | 'filter' | 'manual'>('filter');
  const [filter, setFilter] = useState<AudienceFilter>({});
  const [manualSearch, setManualSearch] = useState('');
  const [manualResults, setManualResults] = useState<Contact[]>([]);
  const [selectedContacts, setSelectedContacts] = useState<Contact[]>([]);
  const [audienceCount, setAudienceCount] = useState(0);

  const [sendNow, setSendNow] = useState(false);
  const [scheduledLocal, setScheduledLocal] = useState(() => {
    const d = new Date(Date.now() + 2 * 60 * 1000);
    return toLocalDateTimeInput(d);
  });
  const [recurrence, setRecurrence] = useState<'once' | 'daily' | 'weekly'>('once');
  const [rateLimit, setRateLimit] = useState(15);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [logsCampaign, setLogsCampaign] = useState<Campaign | null>(null);

  const loadCampaigns = useCallback(async () => {
    const res = await api.getCampaigns(statusFilter);
    setCampaigns(res.items);
  }, [statusFilter]);

  useEffect(() => {
    api.getTemplates().then((res) => {
      setTemplates(res.items);
      if (res.items.length > 0 && templateId === '') {
        setTemplateId(res.items[0].id);
      }
    });
  }, []);

  useEffect(() => {
    api.getContactFacets(filter.zone, filter.district).then(setFacets).catch(() => {});
  }, [filter.zone, filter.district]);

  useEffect(() => {
    loadCampaigns();
    const poll = setInterval(loadCampaigns, 2000);
    return () => clearInterval(poll);
  }, [loadCampaigns]);

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Update live recipient count
  useEffect(() => {
    api
      .getAudienceCount({
        audience_type: audienceType,
        audience_filter: filter,
        manual_contact_ids: selectedContacts.map((c) => c.id),
      })
      .then((res) => setAudienceCount(res.count))
      .catch(() => setAudienceCount(0));
  }, [audienceType, filter, selectedContacts]);

  // Manual contact search
  useEffect(() => {
    if (audienceType !== 'manual') return;
    const id = setTimeout(() => {
      api
        .getContacts({ search: manualSearch, status: 'active', limit: 20 })
        .then((res) => setManualResults(res.items))
        .catch(() => {});
    }, 200);
    return () => clearTimeout(id);
  }, [audienceType, manualSearch]);

  const toggleManualContact = (c: Contact) => {
    setSelectedContacts((prev) =>
      prev.some((x) => x.id === c.id) ? prev.filter((x) => x.id !== c.id) : [...prev, c]
    );
  };

  const applyPreset = (minutesFromNow: number | 'tomorrow9') => {
    setSendNow(false);
    if (minutesFromNow === 'tomorrow9') {
      const d = new Date();
      d.setDate(d.getDate() + 1);
      d.setHours(9, 0, 0, 0);
      setScheduledLocal(toLocalDateTimeInput(d));
    } else {
      const d = new Date(Date.now() + minutesFromNow * 60 * 1000);
      setScheduledLocal(toLocalDateTimeInput(d));
    }
  };

  const handleSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setSubmitting(true);
    try {
      const iso = sendNow ? new Date().toISOString() : new Date(scheduledLocal).toISOString();
      await api.createCampaign({
        name: name.trim() || `Broadcast ${new Date().toLocaleTimeString()}`,
        template_id: Number(templateId),
        audience_type: audienceType,
        audience_filter: filter,
        manual_contact_ids: selectedContacts.map((c) => c.id),
        scheduled_at: iso,
        send_now: sendNow,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
        recurrence,
        rate_limit_per_sec: rateLimit,
      });
      setName('');
      setSuccessMsg(
        sendNow
          ? 'Broadcast started immediately! Watch live progress on the right.'
          : 'Campaign scheduled! It will automatically dispatch at the exact scheduled time.'
      );
      loadCampaigns();
    } catch (err: any) {
      setError(err.message || 'Failed to schedule campaign');
    } finally {
      setSubmitting(false);
    }
  };

  const statusBadge = (st: Campaign['status']) => {
    const styles: Record<string, string> = {
      scheduled: 'bg-sky-50 text-sky-700 border-sky-200',
      running: 'bg-emerald-50 text-emerald-700 border-emerald-200 animate-pulse',
      paused: 'bg-amber-50 text-amber-700 border-amber-200',
      completed: 'bg-emerald-100 text-emerald-800 border-emerald-200',
      partial: 'bg-orange-50 text-orange-700 border-orange-200',
      failed: 'bg-rose-50 text-rose-700 border-rose-200',
      cancelled: 'bg-slate-100 text-slate-500 border-slate-200',
    };
    return (
      <span
        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase border ${
          styles[st] || 'bg-slate-100 text-slate-600'
        }`}
      >
        {st}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
          Message Scheduler & Campaigns
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Select recipients, assign a WhatsApp template, pick date & time — our background engine dispatches automatically
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Create Schedule Form */}
        <form
          onSubmit={handleSchedule}
          className="xl:col-span-5 bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-5 space-y-5"
        >
          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CalendarClock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-slate-900">Create New Schedule</h2>
              <p className="text-xs text-slate-500">Automated WhatsApp dispatch job</p>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {error}
            </div>
          )}
          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-medium flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {successMsg}
            </div>
          )}

          {/* Campaign Name & Template */}
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Campaign Name *
              </label>
              <input
                required
                type="text"
                placeholder="e.g. Kaithal District Meeting Reminder"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Assign WhatsApp Template *
              </label>
              <select
                required
                value={templateId}
                onChange={(e) => setTemplateId(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-500"
              >
                <option value="">Select a saved template...</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.header_type !== 'none' ? t.header_type : 'text'}
                    {t.buttons?.length ? `, ${t.buttons.length} buttons` : ''})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Audience Selector */}
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700">Select Recipients</label>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold">
                <Sparkles className="w-3 h-3" />
                {audienceCount.toLocaleString()} matched
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'filter', label: 'By Segment', icon: Filter },
                { id: 'manual', label: 'Pick Users', icon: UserCheck },
                { id: 'all', label: 'All Active', icon: Users },
              ].map((opt) => {
                const Icon = opt.icon;
                const active = audienceType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAudienceType(opt.id as any)}
                    className={`py-2.5 px-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {audienceType === 'filter' && (
              <div className="grid grid-cols-2 gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <select
                  value={filter.zone || ''}
                  onChange={(e) =>
                    setFilter({ ...filter, zone: e.target.value, district: '', assembly: '' })
                  }
                  className="px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-xs"
                >
                  <option value="">All Zones</option>
                  {facets?.zones.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
                <select
                  value={filter.district || ''}
                  onChange={(e) =>
                    setFilter({ ...filter, district: e.target.value, assembly: '' })
                  }
                  className="px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-xs"
                >
                  <option value="">All Districts</option>
                  {facets?.districts.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <select
                  value={filter.assembly || ''}
                  onChange={(e) => setFilter({ ...filter, assembly: e.target.value })}
                  className="px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-xs"
                >
                  <option value="">All Assemblies</option>
                  {facets?.assemblies.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
                <select
                  value={filter.wing || ''}
                  onChange={(e) => setFilter({ ...filter, wing: e.target.value })}
                  className="px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-xs"
                >
                  <option value="">All Wings</option>
                  {facets?.wings.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
                <select
                  value={filter.body || ''}
                  onChange={(e) => setFilter({ ...filter, body: e.target.value })}
                  className="col-span-2 px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-xs"
                >
                  <option value="">All Bodies (State / District / etc.)</option>
                  {facets?.bodies.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {audienceType === 'manual' && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search contacts to add..."
                    value={manualSearch}
                    onChange={(e) => setManualSearch(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                  />
                </div>
                {selectedContacts.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedContacts.map((c) => (
                      <span
                        key={c.id}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-medium"
                      >
                        {c.name || c.phone}
                        <button
                          type="button"
                          onClick={() => toggleManualContact(c)}
                          className="hover:text-rose-600 font-bold"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 bg-white rounded-lg border border-slate-200">
                  {manualResults.map((c) => {
                    const picked = selectedContacts.some((x) => x.id === c.id);
                    return (
                      <label
                        key={c.id}
                        className="flex items-center gap-2.5 px-3 py-2 text-xs cursor-pointer hover:bg-slate-50"
                      >
                        <input
                          type="checkbox"
                          checked={picked}
                          onChange={() => toggleManualContact(c)}
                          className="rounded text-emerald-600"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-slate-800 truncate">{c.name}</div>
                          <div className="text-[11px] text-slate-400 font-mono">
                            {c.phone} {c.district ? `• ${c.district}` : ''}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Date, Time & Recurrence */}
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700">Schedule Date & Time</label>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sendNow}
                  onChange={(e) => setSendNow(e.target.checked)}
                  className="rounded text-emerald-600"
                />
                Send Immediately
              </label>
            </div>

            {!sendNow && (
              <>
                <input
                  type="datetime-local"
                  required
                  value={scheduledLocal}
                  onChange={(e) => setScheduledLocal(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-500"
                />
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: '+1 min', val: 1 },
                    { label: '+5 mins', val: 5 },
                    { label: '+30 mins', val: 30 },
                    { label: '+1 hour', val: 60 },
                    { label: 'Tomorrow 9 AM', val: 'tomorrow9' as const },
                  ].map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => applyPreset(p.val)}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 text-slate-600 text-[11px] font-semibold transition-colors"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Recurrence
                </label>
                <select
                  value={recurrence}
                  onChange={(e) => setRecurrence(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium"
                >
                  <option value="once">One-time</option>
                  <option value="daily">Repeat Daily</option>
                  <option value="weekly">Repeat Weekly</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Speed: {rateLimit} msgs/sec
                </label>
                <input
                  type="range"
                  min={1}
                  max={50}
                  value={rateLimit}
                  onChange={(e) => setRateLimit(Number(e.target.value))}
                  className="w-full accent-emerald-600 mt-2"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || audienceCount === 0 || !templateId}
            className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-md shadow-emerald-600/20 flex items-center justify-center gap-2 disabled:opacity-50 transition-all"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            {sendNow
              ? `Dispatch Now to ${audienceCount.toLocaleString()} Contacts`
              : `Schedule for ${audienceCount.toLocaleString()} Contacts`}
          </button>
        </form>

        {/* Right: Campaign Queue & Live Monitor */}
        <div className="xl:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white rounded-2xl border border-slate-200/80 p-3 shadow-2xs">
            <div className="flex flex-wrap gap-1.5">
              {['all', 'scheduled', 'running', 'completed', 'paused', 'failed'].map((st) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize transition-colors ${
                    statusFilter === st
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
            <span className="text-xs text-slate-400 px-2">Auto-refreshing live</span>
          </div>

          {campaigns.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-14 text-center">
              <CalendarClock className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <div className="font-bold text-slate-800">No campaigns in this view</div>
              <p className="text-xs text-slate-400 mt-1">
                Create a scheduled broadcast on the left to watch it execute automatically!
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {campaigns.map((c) => {
                const processed = c.sent_count + c.failed_count;
                const pct =
                  c.total_recipients > 0
                    ? Math.min(100, Math.round((processed / c.total_recipients) * 100))
                    : 0;
                return (
                  <div
                    key={c.id}
                    className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-3.5 hover:border-emerald-300/80 transition-colors"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <h3 className="font-bold text-slate-900 text-base">{c.name}</h3>
                          {statusBadge(c.status)}
                          {c.recurrence !== 'once' && (
                            <span className="px-2 py-0.5 rounded-md bg-violet-50 text-violet-700 text-[10px] font-bold uppercase">
                              {c.recurrence}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span>
                            Template:{' '}
                            <strong className="text-slate-700">{c.template_name}</strong>
                          </span>
                          <span>•</span>
                          <span>
                            Scheduled:{' '}
                            <strong className="text-slate-700">
                              {new Date(c.scheduled_at).toLocaleString()}
                            </strong>
                          </span>
                        </div>
                      </div>

                      {c.status === 'scheduled' && (
                        <div className="px-3 py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-700 text-xs font-mono font-bold flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5" />
                          {formatCountdown(c.scheduled_at, nowMs)}
                        </div>
                      )}
                    </div>

                    {/* Progress Bar */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-600 font-medium">
                          Sent: <strong className="text-emerald-700">{c.sent_count.toLocaleString()}</strong>
                          {c.failed_count > 0 && (
                            <>
                              {' '}
                              • Failed:{' '}
                              <strong className="text-rose-600">{c.failed_count.toLocaleString()}</strong>
                            </>
                          )}{' '}
                          / {c.total_recipients.toLocaleString()} recipients
                        </span>
                        <span className="font-bold text-slate-800">{pct}%</span>
                      </div>
                      <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            c.status === 'failed'
                              ? 'bg-rose-500'
                              : c.status === 'running'
                              ? 'bg-emerald-500'
                              : 'bg-emerald-600'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    {/* Action Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {c.status === 'scheduled' && (
                          <button
                            onClick={() => api.runCampaignNow(c.id).then(loadCampaigns)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold flex items-center gap-1"
                          >
                            <Play className="w-3.5 h-3.5" /> Run Now
                          </button>
                        )}
                        {(c.status === 'scheduled' || c.status === 'running') && (
                          <button
                            onClick={() => api.pauseCampaign(c.id).then(loadCampaigns)}
                            className="px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 text-xs font-semibold flex items-center gap-1"
                          >
                            <Pause className="w-3.5 h-3.5" /> Pause
                          </button>
                        )}
                        {c.status === 'paused' && (
                          <button
                            onClick={() => api.resumeCampaign(c.id).then(loadCampaigns)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold flex items-center gap-1"
                          >
                            <Play className="w-3.5 h-3.5" /> Resume
                          </button>
                        )}
                        {['scheduled', 'running', 'paused'].includes(c.status) && (
                          <button
                            onClick={() => api.cancelCampaign(c.id).then(loadCampaigns)}
                            className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-semibold flex items-center gap-1"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Cancel
                          </button>
                        )}
                        {c.failed_count > 0 && (
                          <button
                            onClick={() => api.retryCampaignFailed(c.id).then(loadCampaigns)}
                            className="px-3 py-1.5 rounded-lg bg-orange-50 hover:bg-orange-100 text-orange-700 text-xs font-semibold flex items-center gap-1"
                          >
                            <RotateCcw className="w-3.5 h-3.5" /> Retry Failed
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => setLogsCampaign(c)}
                          className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" /> Delivery Logs
                        </button>
                        <button
                          onClick={async () => {
                            if (!confirm('Delete this campaign and its logs?')) return;
                            await api.deleteCampaign(c.id);
                            loadCampaigns();
                          }}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                          title="Delete campaign"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <CampaignLogsModal
        campaign={logsCampaign}
        onClose={() => setLogsCampaign(null)}
        onRetried={loadCampaigns}
      />
    </div>
  );
};
