import React, { useState } from 'react';
import {
  CheckCheck,
  ExternalLink,
  Phone,
  Reply,
  FileText,
  Volume2,
  Play,
  Film,
  Wifi,
  Battery,
} from 'lucide-react';
import { MessageTemplate } from '../types';
import { resolveAppUrl } from '../lib/api';

interface WhatsAppPreviewProps {
  template: Partial<MessageTemplate>;
  sampleContact?: Record<string, string>;
}

const DEFAULT_SAMPLE: Record<string, string> = {
  name: 'Rajesh Sharma',
  phone: '+919813777100',
  zone: 'Ambala Zone',
  district: 'Kaithal',
  assembly: '17-Kaithal',
  body: 'State',
  wing: 'Backward Classes Cell',
  designation: 'State Senior Vice President',
  designation_local: 'जिला अध्यक्ष',
};

function interpolate(text: string, sample: Record<string, string>) {
  return (text || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, k) => {
    const key = k.toLowerCase();
    return sample[key] ?? `{{${k}}}`;
  });
}

function renderFormattedText(text: string) {
  // Split by URLs first, then apply WhatsApp markdown (*bold*, _italic_, ~strike~, ```code```)
  const lines = text.split('\n');
  return lines.map((line, lineIdx) => {
    const tokens = line.split(/(https?:\/\/[^\s]+)/g);
    return (
      <React.Fragment key={lineIdx}>
        {tokens.map((tok, i) => {
          if (/^https?:\/\//.test(tok)) {
            return (
              <a
                key={i}
                href={tok}
                target="_blank"
                rel="noreferrer"
                className="text-sky-600 underline hover:text-sky-700 break-all"
              >
                {tok}
              </a>
            );
          }
          // Parse simple WhatsApp inline formatting
          const parts = tok.split(/(```[^`]+```|\*[^*]+\*|_[^_]+_|~[^~]+~)/g);
          return parts.map((p, j) => {
            if (p.startsWith('```') && p.endsWith('```') && p.length > 6) {
              return (
                <code
                  key={`${i}-${j}`}
                  className="bg-slate-200/80 text-slate-800 px-1 py-0.5 rounded text-[11px] font-mono"
                >
                  {p.slice(3, -3)}
                </code>
              );
            }
            if (p.startsWith('*') && p.endsWith('*') && p.length > 2) {
              return (
                <strong key={`${i}-${j}`} className="font-semibold text-slate-900">
                  {p.slice(1, -1)}
                </strong>
              );
            }
            if (p.startsWith('_') && p.endsWith('_') && p.length > 2) {
              return (
                <em key={`${i}-${j}`} className="italic">
                  {p.slice(1, -1)}
                </em>
              );
            }
            if (p.startsWith('~') && p.endsWith('~') && p.length > 2) {
              return (
                <del key={`${i}-${j}`} className="line-through text-slate-500">
                  {p.slice(1, -1)}
                </del>
              );
            }
            return <React.Fragment key={`${i}-${j}`}>{p}</React.Fragment>;
          });
        })}
        {lineIdx < lines.length - 1 && <br />}
      </React.Fragment>
    );
  });
}

export const WhatsAppPreview: React.FC<WhatsAppPreviewProps> = ({
  template,
  sampleContact = DEFAULT_SAMPLE,
}) => {
  const [clickedBtn, setClickedBtn] = useState<string | null>(null);

  const headerType = template.header_type || 'none';
  const headerText = interpolate(template.header_text || '', sampleContact);
  const bodyText = interpolate(template.body_text || '', sampleContact);
  const footerText = interpolate(template.footer_text || '', sampleContact);
  const buttons = template.buttons || [];
  const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const handleBtnClick = (label: string, type: string, value: string) => {
    setClickedBtn(
      type === 'url'
        ? `Opens link: ${value || 'https://...'}`
        : type === 'call'
        ? `Dials: ${value || '+91...'}`
        : `Quick reply sent: "${label}"`
    );
    setTimeout(() => setClickedBtn(null), 2600);
  };

  return (
    <div className="w-[330px] mx-auto rounded-[36px] bg-slate-900 p-2.5 shadow-2xl border-[3px] border-slate-800 select-none">
      {/* Phone inner screen */}
      <div className="rounded-[28px] overflow-hidden bg-[#efeae2] flex flex-col h-[610px]">
        {/* Status bar */}
        <div className="bg-[#075E54] text-white/90 px-5 pt-2.5 pb-1 flex items-center justify-between text-[10px] font-medium">
          <span>{timeStr}</span>
          <div className="w-16 h-3.5 bg-slate-950/60 rounded-full" />
          <div className="flex items-center gap-1.5">
            <Wifi className="w-3 h-3" />
            <Battery className="w-3.5 h-3.5" />
          </div>
        </div>

        {/* WhatsApp Chat Header */}
        <div className="bg-[#075E54] text-white px-3.5 py-2.5 flex items-center gap-2.5 shadow-sm">
          <div className="w-8 h-8 rounded-full bg-emerald-400/25 border border-emerald-300/40 flex items-center justify-center text-xs font-bold">
            PW
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold leading-tight flex items-center gap-1">
              PulseWA Broadcast
              <span className="inline-block w-3.5 h-3.5 rounded-full bg-emerald-400 text-[#075E54] text-[9px] font-black text-center leading-[14px]">
                ✓
              </span>
            </div>
            <div className="text-[10px] text-emerald-100/80">Official Business Account</div>
          </div>
        </div>

        {/* Chat Area */}
        <div className="flex-1 wa-chat-bg p-3 overflow-y-auto space-y-2.5">
          <div className="flex justify-center">
            <span className="bg-white/85 backdrop-blur-xs text-slate-600 text-[10px] font-medium px-2.5 py-0.5 rounded-lg shadow-2xs">
              TODAY
            </span>
          </div>

          {/* Main Message Bubble */}
          <div className="bg-white rounded-xl rounded-tl-xs shadow-sm overflow-hidden max-w-[95%] border border-black/5">
            {/* Header Media / Text */}
            {headerType === 'image' && (
              <div className="bg-slate-100">
                {template.media_url ? (
                  <img
                    src={resolveAppUrl(template.media_url)}
                    alt="Header"
                    className="w-full max-h-44 object-cover"
                  />
                ) : (
                  <div className="h-32 flex items-center justify-center text-xs text-slate-400">
                    Image Header Preview
                  </div>
                )}
              </div>
            )}

            {headerType === 'video' && (
              <div className="bg-slate-900 h-32 flex flex-col items-center justify-center text-white/80 gap-1">
                <Film className="w-7 h-7" />
                <span className="text-[11px]">{template.media_name || 'Video attachment'}</span>
              </div>
            )}

            {headerType === 'document' && (
              <div className="m-2 p-2.5 rounded-lg bg-slate-100 flex items-center gap-2.5">
                <div className="w-8 h-8 rounded bg-rose-500/15 text-rose-600 flex items-center justify-center">
                  <FileText className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-slate-800 truncate">
                    {template.media_name || 'Document.pdf'}
                  </div>
                  <div className="text-[10px] text-slate-500">Document Attachment</div>
                </div>
              </div>
            )}

            {headerType === 'audio' && (
              <div className="m-2 p-2.5 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
                  <Play className="w-3.5 h-3.5 ml-0.5" />
                </div>
                <div className="flex-1 min-w-0">
                  {template.media_url ? (
                    <audio controls src={resolveAppUrl(template.media_url)} className="w-full h-7" />
                  ) : (
                    <div className="text-xs text-emerald-800 font-medium">Audio Message</div>
                  )}
                </div>
              </div>
            )}

            <div className="px-3 pt-2.5 pb-1.5">
              {headerType === 'text' && headerText && (
                <div className="text-[13px] font-bold text-slate-900 mb-1 leading-snug">
                  {headerText}
                </div>
              )}

              <div className="text-[12.5px] text-slate-800 leading-[1.45] whitespace-pre-wrap break-words">
                {bodyText ? (
                  renderFormattedText(bodyText)
                ) : (
                  <span className="text-slate-400 italic">Type your message body...</span>
                )}
              </div>

              {footerText && (
                <div className="mt-1.5 text-[10.5px] text-slate-400">{footerText}</div>
              )}

              <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-slate-400">
                <span>{timeStr}</span>
                <CheckCheck className="w-3.5 h-3.5 text-sky-500" />
              </div>
            </div>

            {/* Interactive Buttons */}
            {buttons.length > 0 && (
              <div className="border-t border-slate-100 divide-y divide-slate-100">
                {buttons.map((btn, idx) => (
                  <button
                    key={btn.id || idx}
                    type="button"
                    onClick={() => handleBtnClick(btn.label, btn.type, btn.value)}
                    className="w-full py-2 px-3 flex items-center justify-center gap-1.5 text-[12px] font-medium text-[#00A884] hover:bg-emerald-50/60 transition-colors cursor-pointer"
                  >
                    {btn.type === 'url' && <ExternalLink className="w-3.5 h-3.5" />}
                    {btn.type === 'call' && <Phone className="w-3.5 h-3.5" />}
                    {btn.type === 'quick_reply' && <Reply className="w-3.5 h-3.5" />}
                    <span className="truncate">{btn.label || 'Button'}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Separate Audio / Voice Note Bubble if attached */}
          {template.audio_url && headerType !== 'audio' && (
            <div className="bg-white rounded-xl rounded-tl-xs shadow-sm p-2.5 max-w-[95%] border border-black/5">
              <div className="flex items-center gap-2 mb-1.5">
                <div className="w-7 h-7 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
                  <Volume2 className="w-3.5 h-3.5" />
                </div>
                <div className="text-[11px] font-medium text-slate-700 truncate">
                  {template.audio_name || 'Voice Note'}
                </div>
              </div>
              <audio controls src={resolveAppUrl(template.audio_url)} className="w-full h-8" />
            </div>
          )}

          {/* Button click feedback toast */}
          {clickedBtn && (
            <div className="bg-slate-900/90 text-white text-[11px] px-3 py-1.5 rounded-lg shadow-md text-center animate-fade-in">
              {clickedBtn}
            </div>
          )}
        </div>

        {/* Bottom input bar mockup */}
        <div className="bg-[#F0F2F5] px-3 py-2 flex items-center gap-2 border-t border-slate-200/80">
          <div className="flex-1 bg-white rounded-full px-3 py-1.5 text-[11px] text-slate-400">
            Message
          </div>
          <div className="w-7 h-7 rounded-full bg-[#00A884] flex items-center justify-center text-white text-xs">
            🎤
          </div>
        </div>
      </div>
    </div>
  );
};
