import React, { useState, useEffect, useCallback } from 'react';
import {
  Save,
  Send,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ShieldCheck,
  Webhook,
  Cpu,
  QrCode,
  Smartphone,
  Power,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { api } from '../lib/api';
import { AppSettings, MessageTemplate, WaQrStatus } from '../types';

export const SettingsPage: React.FC = () => {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [waQr, setWaQr] = useState<WaQrStatus | null>(null);
  const [templates, setTemplates] = useState<MessageTemplate[]>([]);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [qrLoading, setQrLoading] = useState(false);
  const [qrError, setQrError] = useState('');

  // Test send state
  const [testPhone, setTestPhone] = useState('+919813777100');
  const [testTemplateId, setTestTemplateId] = useState<number | ''>('');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<any>(null);
  const [testError, setTestError] = useState('');

  const pollQrStatus = useCallback(async () => {
    try {
      const st = await api.getWaQrStatus();
      setWaQr(st);
    } catch {}
  }, []);

  useEffect(() => {
    api.getSettings().then((res) => {
      setSettings(res.settings);
      if (res.waQr) setWaQr(res.waQr);
    });
    api.getTemplates().then((res) => {
      setTemplates(res.items);
      if (res.items.length > 0) setTestTemplateId(res.items[0].id);
    });
  }, []);

  // Poll QR status every 2.5s while connecting / waiting for scan / connected
  useEffect(() => {
    if (!settings || settings.provider !== 'whatsapp_qr') return;
    pollQrStatus();
    const id = setInterval(pollQrStatus, 2500);
    return () => clearInterval(id);
  }, [settings?.provider, pollQrStatus]);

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

  const handleConnectQr = async () => {
    setQrLoading(true);
    setQrError('');
    try {
      const st = await api.connectWaQr();
      setWaQr(st);
      setSettings((prev) => (prev ? { ...prev, provider: 'whatsapp_qr' } : prev));
    } catch (err: any) {
      setQrError(err.message || 'Failed to generate QR code');
    } finally {
      setQrLoading(false);
    }
  };

  const handleDisconnectQr = async () => {
    if (!confirm('Log out and unlink this WhatsApp account from the portal?')) return;
    setQrLoading(true);
    setQrError('');
    try {
      const st = await api.disconnectWaQr();
      setWaQr(st);
    } catch (err: any) {
      setQrError(err.message || 'Failed to disconnect');
    } finally {
      setQrLoading(false);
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
          Link your WhatsApp via QR Code (Free), test locally with Sandbox Simulator, or connect Meta Cloud API / Webhook
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Provider Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              id: 'whatsapp_qr',
              title: 'WhatsApp QR Connect',
              badge: 'FREE',
              desc: 'Scan QR from your phone just like WhatsApp Web. Sends directly from your linked number with anti-ban throttling.',
              icon: QrCode,
            },
            {
              id: 'simulator',
              title: 'Sandbox Simulator',
              badge: 'TEST',
              desc: 'Test scheduling, variable personalization & delivery logs locally without sending real messages.',
              icon: Cpu,
            },
            {
              id: 'meta_cloud',
              title: 'Meta Cloud API',
              badge: 'OFFICIAL',
              desc: 'Official Meta Graph API for high-volume business broadcasts with interactive buttons.',
              icon: ShieldCheck,
            },
            {
              id: 'webhook',
              title: 'Custom Webhook',
              badge: 'API',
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
                className={`text-left p-4 rounded-2xl border-2 transition-all flex flex-col ${
                  active
                    ? 'border-emerald-500 bg-emerald-50/40 shadow-sm'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between mb-3">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                      active ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      active
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {p.badge}
                  </span>
                </div>
                <div className="font-bold text-slate-900 text-sm">{p.title}</div>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">{p.desc}</p>
              </button>
            );
          })}
        </div>

        {/* Provider Specific Config */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-5">
          <h2 className="font-bold text-slate-900">Provider Configuration</h2>

          {settings.provider === 'whatsapp_qr' && (
            <div className="space-y-5">
              {/* Live QR Connection Box */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                  {/* Left: QR / Connected Status */}
                  <div className="md:col-span-5 flex flex-col items-center justify-center">
                    {waQr?.status === 'connected' ? (
                      <div className="w-full rounded-2xl bg-emerald-50 border border-emerald-200 p-6 text-center space-y-2.5">
                        <div className="w-14 h-14 mx-auto rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-lg shadow-emerald-500/30">
                          <CheckCircle2 className="w-8 h-8" />
                        </div>
                        <div className="text-sm font-extrabold text-emerald-900">
                          WhatsApp Connected!
                        </div>
                        <div className="font-mono text-base font-bold text-emerald-700">
                          {waQr.connectedPhone || 'Linked Device'}
                        </div>
                        <div className="text-xs text-emerald-700/80">{waQr.connectedName}</div>
                        <button
                          type="button"
                          disabled={qrLoading}
                          onClick={handleDisconnectQr}
                          className="mt-2 px-4 py-2 rounded-xl bg-white border border-rose-200 hover:bg-rose-50 text-rose-600 text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          <Power className="w-3.5 h-3.5" />
                          Disconnect / Logout
                        </button>
                      </div>
                    ) : waQr?.status === 'qr_ready' && waQr.qrDataUrl ? (
                      <div className="bg-white p-4 rounded-2xl shadow-md border border-slate-200 text-center space-y-2">
                        <img
                          src={waQr.qrDataUrl}
                          alt="WhatsApp Login QR Code"
                          className="w-56 h-56 mx-auto rounded-lg"
                        />
                        <div className="text-[11px] font-semibold text-emerald-700 flex items-center justify-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                          Scan with WhatsApp on your phone
                        </div>
                      </div>
                    ) : (
                      <div className="w-full rounded-2xl bg-white border-2 border-dashed border-slate-300 p-6 text-center space-y-3">
                        <QrCode className="w-12 h-12 text-slate-300 mx-auto" />
                        <div className="text-sm font-bold text-slate-700">
                          {waQr?.status === 'connecting'
                            ? 'Generating fresh QR code...'
                            : 'Not Connected Yet'}
                        </div>
                        <button
                          type="button"
                          disabled={qrLoading}
                          onClick={handleConnectQr}
                          className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm inline-flex items-center gap-2 disabled:opacity-60"
                        >
                          {qrLoading || waQr?.status === 'connecting' ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <QrCode className="w-4 h-4" />
                          )}
                          Generate QR Code
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Right: Step-by-step Phone Instructions */}
                  <div className="md:col-span-7 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-slate-900 flex items-center gap-2 text-sm">
                        <Smartphone className="w-4 h-4 text-emerald-600" />
                        How to Link Your WhatsApp
                      </h3>
                      {waQr?.status === 'qr_ready' && (
                        <button
                          type="button"
                          onClick={handleConnectQr}
                          className="text-xs font-semibold text-emerald-700 hover:underline flex items-center gap-1"
                        >
                          <RefreshCw className="w-3 h-3" /> Refresh QR
                        </button>
                      )}
                    </div>
                    <ol className="text-xs text-slate-600 space-y-2 list-decimal list-inside">
                      <li>
                        Click <strong>Generate QR Code</strong> on the left.
                      </li>
                      <li>
                        Open <strong>WhatsApp</strong> on your phone and tap{' '}
                        <strong>Menu (⋮)</strong> or <strong>Settings</strong>.
                      </li>
                      <li>
                        Tap <strong>Linked Devices → Link a Device</strong>.
                      </li>
                      <li>
                        Point your phone camera at the QR code — status will flip to{' '}
                        <strong className="text-emerald-700">Connected</strong> automatically!
                      </li>
                    </ol>

                    {(qrError || waQr?.lastError) && (
                      <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        {qrError || waQr?.lastError}
                      </div>
                    )}

                    <div className="p-3 rounded-xl bg-amber-50/80 border border-amber-200/80 text-[11px] text-amber-900 flex items-start gap-2">
                      <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <strong>Anti-Ban Tip:</strong> Use a dedicated / secondary WhatsApp number for
                        large broadcasts. Safe randomized delays and batch cooldowns below are
                        automatically enforced during scheduled sends.
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Anti-Ban Safe Throttling Controls */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                  Anti-Ban Safe Throttling (Active Automatically in QR Mode)
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Min Gap (sec)
                    </label>
                    <input
                      type="number"
                      min={2}
                      max={60}
                      value={settings.qr_min_delay_sec || '4'}
                      onChange={(e) =>
                        setSettings({ ...settings, qr_min_delay_sec: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Max Gap (sec)
                    </label>
                    <input
                      type="number"
                      min={3}
                      max={120}
                      value={settings.qr_max_delay_sec || '9'}
                      onChange={(e) =>
                        setSettings({ ...settings, qr_max_delay_sec: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Batch Size (msgs)
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={200}
                      value={settings.qr_batch_size || '40'}
                      onChange={(e) => setSettings({ ...settings, qr_batch_size: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Batch Cooldown (sec)
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={600}
                      value={settings.qr_batch_pause_sec || '30'}
                      onChange={(e) =>
                        setSettings({ ...settings, qr_batch_pause_sec: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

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
                Default Dispatch Rate Limit (msgs/sec for API/Simulator)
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
            Verify your active gateway (including your linked WhatsApp QR) by sending a single test message right now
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
