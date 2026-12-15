import React, { useState, useEffect, useCallback } from 'react';
import { X, Search, RefreshCw, CheckCircle2, XCircle, Clock, RotateCcw } from 'lucide-react';
import { Campaign, CampaignLog } from '../types';
import { api } from '../lib/api';

interface CampaignLogsModalProps {
  campaign: Campaign | null;
  onClose: () => void;
  onRetried: () => void;
}

export const CampaignLogsModal: React.FC<CampaignLogsModalProps> = ({
  campaign,
  onClose,
  onRetried,
}) => {
  const [logs, setLogs] = useState<CampaignLog[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);

  const loadLogs = useCallback(async () => {
    if (!campaign) return;
    setLoading(true);
    try {
      const res = await api.getCampaignLogs(campaign.id, { page, limit: 30, status, search });
      setLogs(res.items);
      setTotal(res.total);
      setTotalPages(res.totalPages);
    } finally {
      setLoading(false);
    }
  }, [campaign, page, status, search]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  if (!campaign) return null;

  const handleRetryFailed = async () => {
    await api.retryCampaignFailed(campaign.id);
    onRetried();
    loadLogs();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[88vh] flex flex-col overflow-hidden border border-slate-200">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Delivery Logs — {campaign.name}
            </h2>
            <p className="text-xs text-slate-500">
              {total.toLocaleString()} recipient records • Template: {campaign.template_name}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {campaign.failed_count > 0 && (
              <button
                onClick={handleRetryFailed}
                className="px-3 py-1.5 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 text-xs font-semibold hover:bg-amber-100 flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Retry Failed ({campaign.failed_count})
              </button>
            )}
            <button
              onClick={loadLogs}
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
              title="Refresh logs"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="px-6 py-3 bg-slate-50 border-b border-slate-100 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search phone, name, or error..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
            />
          </div>
          <div className="flex gap-1.5">
            {['all', 'sent', 'queued', 'failed'].map((st) => (
              <button
                key={st}
                onClick={() => {
                  setStatus(st);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize ${
                  status === st
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-500 sticky top-0 border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5 text-left">Recipient</th>
                <th className="px-4 py-2.5 text-left">Status</th>
                <th className="px-4 py-2.5 text-left">Personalized Message</th>
                <th className="px-4 py-2.5 text-left">Provider / ID</th>
                <th className="px-4 py-2.5 text-left">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-slate-400">
                    No delivery logs yet. Logs populate automatically when the campaign runs.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-slate-900">{log.contact_name || 'Contact'}</div>
                      <div className="font-mono text-slate-500">{log.phone}</div>
                    </td>
                    <td className="px-4 py-2.5">
                      {log.status === 'sent' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold">
                          <CheckCircle2 className="w-3 h-3" /> Sent
                        </span>
                      )}
                      {log.status === 'failed' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 font-semibold">
                          <XCircle className="w-3 h-3" /> Failed
                        </span>
                      )}
                      {log.status === 'queued' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-semibold">
                          <Clock className="w-3 h-3" /> Queued
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 max-w-sm">
                      <div className="line-clamp-2 text-slate-700">
                        {log.error_message ? (
                          <span className="text-rose-600">{log.error_message}</span>
                        ) : (
                          log.rendered_body || '—'
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">
                      <div>{log.provider}</div>
                      <div className="truncate max-w-[140px]">{log.provider_message_id || '—'}</div>
                    </td>
                    <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">
                      {log.sent_at ? new Date(log.sent_at).toLocaleString() : 'Pending'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="px-6 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600 bg-slate-50/50">
          <span>
            Page {page} of {totalPages} ({total.toLocaleString()} total)
          </span>
          <div className="flex gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white disabled:opacity-40"
            >
              Previous
            </button>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
