import React, { useState, useEffect } from 'react';
import {
  Save,
  Send,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ShieldCheck,
  Webhook,
  Cpu,
} from 'lucide-react';
import { api } from '../lib/api';
import { AppSettings, MessageTemplate } from '../types';

export const SettingsPage: React.FC = () => {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [templates, setTemplates] = useState<MessageTemplate[]>([]);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  // Test send state
  const [testPhone, setTestPhone] = useState('+919813777100');
  const [testTemplateId, setTestTemplateId] = useState<number | ''>('');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<any>(null);
  const [testError, setTestError] = useState('');

  useEffect(() => {
    api.getSettings().then((res) => setSettings(res.settings));
    api.getTemplates().then((res) => {
      setTemplates(res.items);
      if (res.items.length > 0) setTestTemplateId(res.items[0].id);
    });
  }, []);

  if (!settings) {
    return <div className="p-8 text-sm text-slate-400">Loading gateway settings...</div>;
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.updateSettings(settings);
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  const handleTestSend = async () => {
    setTesting(true);
    setTestResult(null);
    setTestError('');
    try {
      const res = await api.testSend({
        phone: testPhone,
        template_id: testTemplateId ? Number(testTemplateId) : undefined,
      });
      setTestResult(res);
    } catch (err: any) {
      setTestError(err.message || 'Test dispatch failed');
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
          WhatsApp Gateway & Engine Settings
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Choose between Built-in Simulator for instant testing, Official Meta WhatsApp Cloud API, or Custom Webhook
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Provider Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              id: 'simulator',
              title: 'Sandbox Simulator',
              desc: 'Test scheduling, variable interpolation & delivery logs locally with zero API setup.',
              icon: Cpu,
            },
            {
              id: 'meta_cloud',
              title: 'Meta WhatsApp Cloud API',
              desc: 'Official Meta Graph API for production broadcasts with media, audio & interactive buttons.',
              icon: ShieldCheck,
            },
            {
              id: 'webhook',
              title: 'Custom Webhook Gateway',
              desc: 'POST rendered payloads to WATI, AiSensy, Evolution API, Twilio, Gupshup, or n8n.',
              icon: Webhook,
            },
          ].map((p) => {
            const Icon = p.icon;
            const active = settings.provider === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setSettings({ ...settings, provider: p.id as any })}
                className={`text-left p-5 rounded-2xl border-2 transition-all ${
                  active
                    ? 'border-emerald-500 bg-emerald-50/40 shadow-sm'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center mb-3 ${
                    active ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <div className="font-bold text-slate-900 text-sm">{p.title}</div>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">{p.desc}</p>
              </button>
            );
          })}
        </div>

        {/* Provider Specific Config */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-4">
          <h2 className="font-bold text-slate-900">Provider Configuration</h2>

          {settings.provider === 'meta_cloud' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Phone Number ID *
                </label>
                <input
                  type="text"
                  placeholder="e.g. 105948273645123"
                  value={settings.meta_phone_number_id}
                  onChange={(e) =>
                    setSettings({ ...settings, meta_phone_number_id: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Graph API Version
                </label>
                <input
                  type="text"
                  value={settings.meta_api_version}
                  onChange={(e) => setSettings({ ...settings, meta_api_version: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Permanent Access Token *
                </label>
                <input
                  type="password"
                  placeholder="EAAG..."
                  value={settings.meta_access_token}
                  onChange={(e) => setSettings({ ...settings, meta_access_token: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono"
                />
              </div>
            </div>
          )}

          {settings.provider === 'webhook' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Webhook Endpoint URL *
                </label>
                <input
                  type="url"
                  placeholder="https://your-gateway.example.com/send-whatsapp"
                  value={settings.webhook_url}
                  onChange={(e) => setSettings({ ...settings, webhook_url: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Authorization Header (Optional)
                </label>
                <input
                  type="password"
                  placeholder="Bearer your-secret-token"
                  value={settings.webhook_auth_header}
                  onChange={(e) =>
                    setSettings({ ...settings, webhook_auth_header: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono"
                />
              </div>
            </div>
          )}

          {settings.provider === 'simulator' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Simulated Latency (ms)
                </label>
                <input
                  type="number"
                  min={5}
                  max={2000}
                  value={settings.simulator_delay_ms}
                  onChange={(e) => setSettings({ ...settings, simulator_delay_ms: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Simulated Failure Rate (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={settings.simulator_failure_rate}
                  onChange={(e) =>
                    setSettings({ ...settings, simulator_failure_rate: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-100">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Default Country Calling Code (for 10-digit numbers)
              </label>
              <input
                type="text"
                value={settings.default_country_code}
                onChange={(e) =>
                  setSettings({ ...settings, default_country_code: e.target.value })
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Default Dispatch Rate Limit (msgs/sec)
              </label>
              <input
                type="number"
                min={1}
                max={100}
                value={settings.default_rate_limit}
                onChange={(e) => setSettings({ ...settings, default_rate_limit: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            {savedToast && (
              <span className="text-xs font-semibold text-emerald-700 flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4" /> Settings saved
              </span>
            )}
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center gap-2"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save Settings
            </button>
          </div>
        </div>
      </form>

      {/* Instant Test Dispatch */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-4">
        <div>
          <h2 className="font-bold text-slate-900">Instant Test Dispatch</h2>
          <p className="text-xs text-slate-500">
            Verify your active gateway configuration by sending a single test message right now
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            placeholder="+91 98137 77100"
            value={testPhone}
            onChange={(e) => setTestPhone(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono"
          />
          <select
            value={testTemplateId}
            onChange={(e) => setTestTemplateId(Number(e.target.value))}
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
          >
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={testing}
            onClick={handleTestSend}
            className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold flex items-center justify-center gap-2"
          >
            {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            Send Test Message
          </button>
        </div>

        {testError && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {testError}
          </div>
        )}
        {testResult && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs space-y-1">
            <div className="font-bold flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              Dispatched via {testResult.provider} to {testResult.phone}
            </div>
            <div className="font-mono text-[11px] text-emerald-700">
              Message ID: {testResult.messageId}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
