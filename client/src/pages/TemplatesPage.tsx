import React, { useState, useEffect, useRef } from 'react';
import {
  Plus,
  Save,
  Trash2,
  Copy,
  Bold,
  Italic,
  Strikethrough,
  Code,
  Link2,
  Image as ImageIcon,
  Volume2,
  FileText,
  Film,
  Type,
  Upload,
  Loader2,
  Sparkles,
  Smile,
  CheckCircle2,
} from 'lucide-react';
import { api } from '../lib/api';
import { MessageTemplate, TemplateButton } from '../types';
import { WhatsAppPreview } from '../components/WhatsAppPreview';

const EMPTY_TEMPLATE: Partial<MessageTemplate> = {
  name: '',
  category: 'announcement',
  header_type: 'none',
  header_text: '',
  media_url: '',
  media_name: '',
  audio_url: '',
  audio_name: '',
  body_text: '',
  footer_text: '',
  buttons: [],
  link_preview: true,
};

const VARIABLES = [
  { key: '{{name}}', label: 'Name' },
  { key: '{{designation}}', label: 'Designation' },
  { key: '{{district}}', label: 'District' },
  { key: '{{zone}}', label: 'Zone' },
  { key: '{{assembly}}', label: 'Assembly' },
  { key: '{{wing}}', label: 'Wing' },
  { key: '{{phone}}', label: 'Phone' },
];

const QUICK_EMOJIS = ['📢', '🗓️', '📍', '✅', '🙏', '🔥', '🎉', '📄', '📞', '🔗', '👉', '⭐'];

export const TemplatesPage: React.FC = () => {
  const [templates, setTemplates] = useState<MessageTemplate[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [form, setForm] = useState<Partial<MessageTemplate>>(EMPTY_TEMPLATE);
  const [saving, setSaving] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');
  const [showEmoji, setShowEmoji] = useState(false);

  const bodyRef = useRef<HTMLTextAreaElement | null>(null);

  const loadTemplates = async (selectId?: number) => {
    const res = await api.getTemplates();
    setTemplates(res.items);
    if (selectId) {
      const found = res.items.find((t) => t.id === selectId);
      if (found) {
        setSelectedId(found.id);
        setForm({ ...found });
      }
    } else if (res.items.length > 0 && selectedId === null) {
      setSelectedId(res.items[0].id);
      setForm({ ...res.items[0] });
    }
  };

  useEffect(() => {
    loadTemplates();
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2500);
  };

  const handleNewTemplate = () => {
    setSelectedId(null);
    setForm({
      ...EMPTY_TEMPLATE,
      name: 'New WhatsApp Template',
    });
    setError('');
  };

  const handleSelect = (t: MessageTemplate) => {
    setSelectedId(t.id);
    setForm({ ...t });
    setError('');
  };

  const wrapSelection = (before: string, after = before) => {
    const el = bodyRef.current;
    const text = form.body_text || '';
    if (!el) {
      setForm({ ...form, body_text: `${text}${before}text${after}` });
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = text.slice(start, end) || 'text';
    const next = text.slice(0, start) + before + selected + after + text.slice(end);
    setForm({ ...form, body_text: next });
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + before.length, start + before.length + selected.length);
    }, 10);
  };

  const insertAtCursor = (snippet: string) => {
    const el = bodyRef.current;
    const text = form.body_text || '';
    if (!el) {
      setForm({ ...form, body_text: text + snippet });
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const next = text.slice(0, start) + snippet + text.slice(end);
    setForm({ ...form, body_text: next });
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + snippet.length, start + snippet.length);
    }, 10);
  };

  const handleInsertLink = () => {
    const url = prompt('Enter hyperlink URL (e.g. https://example.com):', 'https://');
    if (url && url.trim()) {
      insertAtCursor(` ${url.trim()} `);
    }
  };

  const handleUploadMedia = async (file: File | null, target: 'header' | 'audio') => {
    if (!file) return;
    if (target === 'header') setUploadingMedia(true);
    else setUploadingAudio(true);
    setError('');
    try {
      const res = await api.uploadTemplateMedia(file);
      if (target === 'header') {
        setForm((prev) => ({ ...prev, media_url: res.url, media_name: res.originalName }));
      } else {
        setForm((prev) => ({ ...prev, audio_url: res.url, audio_name: res.originalName }));
      }
      showToast(`Uploaded ${res.originalName}`);
    } catch (err: any) {
      setError(err.message || 'Upload failed');
    } finally {
      if (target === 'header') setUploadingMedia(false);
      else setUploadingAudio(false);
    }
  };

  const addButton = (type: TemplateButton['type']) => {
    const cur = form.buttons || [];
    if (cur.length >= 3) return;
    const newBtn: TemplateButton = {
      id: `btn_${Date.now()}`,
      type,
      label: type === 'url' ? 'Visit Website' : type === 'call' ? 'Call Us' : 'Yes, Confirmed',
      value: type === 'url' ? 'https://example.com' : type === 'call' ? '+911800123456' : 'reply_1',
    };
    setForm({ ...form, buttons: [...cur, newBtn] });
  };

  const updateButton = (idx: number, patch: Partial<TemplateButton>) => {
    const next = [...(form.buttons || [])];
    next[idx] = { ...next[idx], ...patch };
    setForm({ ...form, buttons: next });
  };

  const removeButton = (idx: number) => {
    setForm({ ...form, buttons: (form.buttons || []).filter((_, i) => i !== idx) });
  };

  const handleSave = async () => {
    setSaving(true);
    setError('');
    try {
      if (selectedId) {
        const updated = await api.updateTemplate(selectedId, form);
        await loadTemplates(updated.id);
        showToast('Template updated successfully');
      } else {
        const created = await api.createTemplate(form);
        await loadTemplates(created.id);
        showToast('Template created successfully');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to save template');
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async (id: number) => {
    const copy = await api.duplicateTemplate(id);
    await loadTemplates(copy.id);
    showToast('Template duplicated');
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this template?')) return;
    setError('');
    try {
      await api.deleteTemplate(id);
      setSelectedId(null);
      await loadTemplates();
      showToast('Template deleted');
    } catch (err: any) {
      setError(err.message || 'Could not delete template');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Template Builder Studio
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Design rich WhatsApp messages with images, audio voice notes, formatted text, hyperlinks & interactive buttons
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          {toast && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" /> {toast}
            </span>
          )}
          <button
            onClick={handleNewTemplate}
            className="px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-semibold flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> New Template
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm shadow-emerald-600/20 flex items-center gap-2 disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {selectedId ? 'Save Changes' : 'Create Template'}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
          {error}
        </div>
      )}

      {/* 3-Column Studio Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Saved Templates List */}
        <div className="xl:col-span-3 bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Saved Templates ({templates.length})
            </span>
            <button
              onClick={handleNewTemplate}
              className="text-xs font-semibold text-emerald-600 hover:text-emerald-700"
            >
              + New
            </button>
          </div>
          <div className="divide-y divide-slate-100 max-h-[650px] overflow-y-auto">
            {templates.map((t) => {
              const active = selectedId === t.id;
              return (
                <div
                  key={t.id}
                  onClick={() => handleSelect(t)}
                  className={`p-3.5 cursor-pointer transition-colors ${
                    active ? 'bg-emerald-50/70 border-l-4 border-l-emerald-500' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">{t.name}</div>
                      <div className="text-[11px] text-slate-500 capitalize mt-0.5">
                        {t.category} • {t.header_type !== 'none' ? `${t.header_type} header` : 'text only'}
                        {t.buttons?.length ? ` • ${t.buttons.length} btn` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDuplicate(t.id);
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-white"
                        title="Duplicate"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDelete(t.id);
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-white"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Center Editor */}
        <div className="xl:col-span-5 bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-5 space-y-5">
          {/* Name & Category */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Template Name *
              </label>
              <input
                type="text"
                placeholder="e.g. Rally Invitation with Flyer"
                value={form.name || ''}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
              <select
                value={form.category || 'announcement'}
                onChange={(e) => setForm({ ...form, category: e.target.value as any })}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="announcement">Announcement</option>
                <option value="event">Event</option>
                <option value="marketing">Marketing</option>
                <option value="utility">Utility</option>
              </select>
            </div>
          </div>

          {/* Header Type Selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Message Header (Optional)
            </label>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              {[
                { id: 'none', label: 'None', icon: null },
                { id: 'text', label: 'Text', icon: Type },
                { id: 'image', label: 'Image', icon: ImageIcon },
                { id: 'audio', label: 'Audio', icon: Volume2 },
                { id: 'video', label: 'Video', icon: Film },
                { id: 'document', label: 'Doc', icon: FileText },
              ].map((opt) => {
                const Icon = opt.icon;
                const active = (form.header_type || 'none') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setForm({ ...form, header_type: opt.id as any })}
                    className={`py-2 px-2 rounded-xl border text-xs font-semibold flex flex-col items-center gap-1 transition-all ${
                      active
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-700'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {Icon ? <Icon className="w-3.5 h-3.5" /> : <span className="text-[11px]">—</span>}
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {form.header_type === 'text' && (
              <input
                type="text"
                placeholder="Header headline text (supports {{district}}, {{zone}}, etc.)"
                value={form.header_text || ''}
                onChange={(e) => setForm({ ...form, header_text: e.target.value })}
                className="mt-2.5 w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            )}

            {['image', 'audio', 'video', 'document'].includes(form.header_type || '') && (
              <div className="mt-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex items-center gap-2">
                  <label className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer flex items-center gap-1.5 shrink-0">
                    {uploadingMedia ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    Upload {form.header_type}
                    <input
                      type="file"
                      className="hidden"
                      accept={
                        form.header_type === 'image'
                          ? 'image/*'
                          : form.header_type === 'audio'
                          ? 'audio/*'
                          : form.header_type === 'video'
                          ? 'video/*'
                          : '.pdf,.doc,.docx,.xls,.xlsx'
                      }
                      onChange={(e) => handleUploadMedia(e.target.files?.[0] || null, 'header')}
                    />
                  </label>
                  <input
                    type="text"
                    placeholder="Or paste public media URL..."
                    value={form.media_url || ''}
                    onChange={(e) => setForm({ ...form, media_url: e.target.value })}
                    className="flex-1 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
                  />
                </div>
                {form.media_name && (
                  <div className="text-[11px] text-emerald-700 font-medium">
                    Attached: {form.media_name}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Rich Formatted Message Body */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-700">
                Message Body (WhatsApp Formatting + Hyperlinks)
              </label>
              <span className="text-[11px] text-slate-400">
                {(form.body_text || '').length} chars
              </span>
            </div>

            {/* Formatting Toolbar */}
            <div className="flex flex-wrap items-center gap-1 p-1.5 rounded-t-xl border border-b-0 border-slate-200 bg-slate-50">
              <button
                type="button"
                onClick={() => wrapSelection('*')}
                className="p-1.5 rounded-lg hover:bg-white text-slate-700"
                title="Bold (*text*)"
              >
                <Bold className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => wrapSelection('_')}
                className="p-1.5 rounded-lg hover:bg-white text-slate-700"
                title="Italic (_text_)"
              >
                <Italic className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => wrapSelection('~')}
                className="p-1.5 rounded-lg hover:bg-white text-slate-700"
                title="Strikethrough (~text~)"
              >
                <Strikethrough className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => wrapSelection('```')}
                className="p-1.5 rounded-lg hover:bg-white text-slate-700"
                title="Monospace (```text```)"
              >
                <Code className="w-4 h-4" />
              </button>
              <div className="w-px h-4 bg-slate-300 mx-1" />
              <button
                type="button"
                onClick={handleInsertLink}
                className="px-2 py-1 rounded-lg hover:bg-white text-slate-700 text-xs font-medium flex items-center gap-1"
                title="Insert Hyperlink"
              >
                <Link2 className="w-3.5 h-3.5 text-sky-600" /> Link
              </button>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowEmoji((s) => !s)}
                  className="px-2 py-1 rounded-lg hover:bg-white text-slate-700 text-xs font-medium flex items-center gap-1"
                >
                  <Smile className="w-3.5 h-3.5 text-amber-500" /> Emoji
                </button>
                {showEmoji && (
                  <div className="absolute left-0 top-full mt-1 z-20 bg-white border border-slate-200 rounded-xl shadow-lg p-2 flex flex-wrap gap-1 w-52">
                    {QUICK_EMOJIS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => {
                          insertAtCursor(em);
                          setShowEmoji(false);
                        }}
                        className="w-7 h-7 rounded hover:bg-slate-100 text-base"
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <textarea
              ref={bodyRef}
              rows={7}
              placeholder="Write your WhatsApp message here... Use *bold*, _italic_, ~strike~, links, and dynamic variables below."
              value={form.body_text || ''}
              onChange={(e) => setForm({ ...form, body_text: e.target.value })}
              className="w-full px-3.5 py-3 rounded-b-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-500 font-sans"
            />

            {/* Dynamic Variable Chips */}
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1 mr-1">
                <Sparkles className="w-3 h-3 text-emerald-600" /> Insert Variable:
              </span>
              {VARIABLES.map((v) => (
                <button
                  key={v.key}
                  type="button"
                  onClick={() => insertAtCursor(v.key)}
                  className="px-2 py-0.5 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/70 text-[11px] font-mono font-medium transition-colors"
                >
                  {v.key}
                </button>
              ))}
            </div>
          </div>

          {/* Optional Voice Note / Audio Attachment */}
          {form.header_type !== 'audio' && (
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <Volume2 className="w-4 h-4 text-emerald-600" />
                  Paired Audio / Voice Note Attachment (Optional)
                </span>
                {form.audio_url && (
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, audio_url: '', audio_name: '' })}
                    className="text-[11px] font-semibold text-rose-600 hover:underline"
                  >
                    Remove
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <label className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-emerald-400 text-slate-700 text-xs font-semibold cursor-pointer flex items-center gap-1.5 shrink-0">
                  {uploadingAudio ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5 text-emerald-600" />
                  )}
                  Upload Audio
                  <input
                    type="file"
                    accept="audio/*"
                    className="hidden"
                    onChange={(e) => handleUploadMedia(e.target.files?.[0] || null, 'audio')}
                  />
                </label>
                <input
                  type="text"
                  placeholder="Or paste audio URL (.mp3, .ogg, .wav)..."
                  value={form.audio_url || ''}
                  onChange={(e) => setForm({ ...form, audio_url: e.target.value })}
                  className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                />
              </div>
            </div>
          )}

          {/* Footer & Link Preview */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Footer Text (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Reply STOP to unsubscribe"
                value={form.footer_text || ''}
                onChange={(e) => setForm({ ...form, footer_text: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <label className="flex items-center gap-2 py-2.5 px-3 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={form.link_preview !== false}
                onChange={(e) => setForm({ ...form, link_preview: e.target.checked })}
                className="rounded text-emerald-600"
              />
              Link Preview
            </label>
          </div>

          {/* Interactive Buttons Builder */}
          <div className="space-y-2.5 pt-2 border-t border-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-700">
                Interactive Buttons ({(form.buttons || []).length}/3)
              </label>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={(form.buttons || []).length >= 3}
                  onClick={() => addButton('quick_reply')}
                  className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] font-semibold disabled:opacity-40"
                >
                  + Quick Reply
                </button>
                <button
                  type="button"
                  disabled={(form.buttons || []).length >= 3}
                  onClick={() => addButton('url')}
                  className="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 text-[11px] font-semibold disabled:opacity-40"
                >
                  + URL Link
                </button>
                <button
                  type="button"
                  disabled={(form.buttons || []).length >= 3}
                  onClick={() => addButton('call')}
                  className="px-2.5 py-1 rounded-lg bg-violet-50 hover:bg-violet-100 text-violet-700 text-[11px] font-semibold disabled:opacity-40"
                >
                  + Call Button
                </button>
              </div>
            </div>

            {(form.buttons || []).map((btn, idx) => (
              <div
                key={btn.id || idx}
                className="flex flex-wrap sm:flex-nowrap items-center gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200"
              >
                <span className="px-2 py-1 rounded-md bg-white border border-slate-200 text-[10px] font-bold uppercase text-slate-500 shrink-0">
                  {btn.type === 'quick_reply' ? 'Reply' : btn.type}
                </span>
                <input
                  type="text"
                  placeholder="Button Label"
                  value={btn.label}
                  onChange={(e) => updateButton(idx, { label: e.target.value })}
                  className="flex-1 min-w-[110px] px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                />
                <input
                  type="text"
                  placeholder={
                    btn.type === 'url'
                      ? 'https://...'
                      : btn.type === 'call'
                      ? '+91...'
                      : 'payload_id'
                  }
                  value={btn.value}
                  onChange={(e) => updateButton(idx, { value: e.target.value })}
                  className="flex-1 min-w-[120px] px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={() => removeButton(idx)}
                  className="p-1.5 text-slate-400 hover:text-rose-600"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Right Live WhatsApp Phone Preview */}
        <div className="xl:col-span-4 sticky top-6 flex flex-col items-center space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Live WhatsApp Preview (Interactive)
          </div>
          <WhatsAppPreview template={form} />
          <p className="text-[11px] text-slate-400 text-center max-w-xs">
            Variables like <code className="text-emerald-700">{'{{district}}'}</code> are automatically
            personalized for every contact when dispatched.
          </p>
        </div>
      </div>
    </div>
  );
};
