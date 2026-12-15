const crypto = require('crypto');
const { whatsappQrClient } = require('./whatsappQrClient');

function interpolateText(text, contact) {
  if (!text) return '';
  const map = {
    name: contact.name || contact.designation || 'Member',
    phone: contact.phone || '',
    zone: contact.zone || '',
    district: contact.district || '',
    assembly: contact.assembly || '',
    body: contact.body || '',
    wing: contact.wing || '',
    designation: contact.designation || contact.name || 'Member',
    designation_local: contact.designation_local || contact.designation || '',
  };

  return text.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key) => {
    const k = key.toLowerCase();
    return Object.prototype.hasOwnProperty.call(map, k) ? map[k] : '';
  });
}

function resolvePublicUrl(url, baseUrl) {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  return `${baseUrl.replace(/\/$/, '')}${url.startsWith('/') ? '' : '/'}${url}`;
}

function parseButtons(buttonsJson) {
  try {
    const parsed = typeof buttonsJson === 'string' ? JSON.parse(buttonsJson) : buttonsJson;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function buildRenderedMessage(template, contact, baseUrl = 'http://localhost:4000') {
  const buttons = parseButtons(template.buttons_json).map((b) => ({
    ...b,
    label: interpolateText(b.label || '', contact),
    value: interpolateText(b.value || '', contact),
  }));

  return {
    headerType: template.header_type || 'none',
    headerText: interpolateText(template.header_text || '', contact),
    mediaUrl: resolvePublicUrl(template.media_url || '', baseUrl),
    mediaName: template.media_name || '',
    audioUrl: resolvePublicUrl(template.audio_url || '', baseUrl),
    audioName: template.audio_name || '',
    bodyText: interpolateText(template.body_text || '', contact),
    footerText: interpolateText(template.footer_text || '', contact),
    buttons,
    linkPreview: Boolean(template.link_preview),
  };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function sendViaMetaCloud(rendered, contact, settings) {
  const phoneId = settings.meta_phone_number_id;
  const token = settings.meta_access_token;
  const apiVersion = settings.meta_api_version || 'v21.0';

  if (!phoneId || !token) {
    throw new Error('Meta WhatsApp Cloud API credentials (Phone Number ID & Access Token) are not configured.');
  }

  const to = contact.phone.replace(/\D/g, '');
  const endpoint = `https://graph.facebook.com/${apiVersion}/${phoneId}/messages`;

  const headers = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };

  const quickReplies = rendered.buttons.filter((b) => b.type === 'quick_reply').slice(0, 3);
  const urlButton = rendered.buttons.find((b) => b.type === 'url');

  let payload;

  if (quickReplies.length > 0) {
    const interactive = {
      type: 'button',
      body: { text: rendered.bodyText || 'Message' },
      action: {
        buttons: quickReplies.map((b, idx) => ({
          type: 'reply',
          reply: { id: b.id || `btn_${idx + 1}`, title: b.label.slice(0, 20) },
        })),
      },
    };
    if (rendered.headerType === 'text' && rendered.headerText) {
      interactive.header = { type: 'text', text: rendered.headerText.slice(0, 60) };
    } else if (rendered.headerType === 'image' && rendered.mediaUrl) {
      interactive.header = { type: 'image', image: { link: rendered.mediaUrl } };
    } else if (rendered.headerType === 'document' && rendered.mediaUrl) {
      interactive.header = { type: 'document', document: { link: rendered.mediaUrl, filename: rendered.mediaName || 'file' } };
    }
    if (rendered.footerText) {
      interactive.footer = { text: rendered.footerText.slice(0, 60) };
    }
    payload = { messaging_product: 'whatsapp', to, type: 'interactive', interactive };
  } else if (urlButton) {
    const interactive = {
      type: 'cta_url',
      body: { text: rendered.bodyText || 'Message' },
      action: {
        name: 'cta_url',
        parameters: {
          display_text: urlButton.label.slice(0, 20),
          url: urlButton.value,
        },
      },
    };
    if (rendered.headerType === 'text' && rendered.headerText) {
      interactive.header = { type: 'text', text: rendered.headerText.slice(0, 60) };
    } else if (rendered.headerType === 'image' && rendered.mediaUrl) {
      interactive.header = { type: 'image', image: { link: rendered.mediaUrl } };
    }
    if (rendered.footerText) {
      interactive.footer = { text: rendered.footerText.slice(0, 60) };
    }
    payload = { messaging_product: 'whatsapp', to, type: 'interactive', interactive };
  } else if (rendered.headerType === 'image' && rendered.mediaUrl) {
    payload = {
      messaging_product: 'whatsapp',
      to,
      type: 'image',
      image: { link: rendered.mediaUrl, caption: rendered.bodyText },
    };
  } else if (rendered.headerType === 'audio' && rendered.mediaUrl) {
    payload = {
      messaging_product: 'whatsapp',
      to,
      type: 'audio',
      audio: { link: rendered.mediaUrl },
    };
  } else {
    payload = {
      messaging_product: 'whatsapp',
      to,
      type: 'text',
      text: {
        preview_url: rendered.linkPreview,
        body: [rendered.headerText, rendered.bodyText, rendered.footerText].filter(Boolean).join('\n\n'),
      },
    };
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || `Meta API HTTP ${res.status}`);
  }

  // If template also has a separate audio attachment, send it as a follow-up audio message
  if (rendered.audioUrl && rendered.headerType !== 'audio') {
    await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to,
        type: 'audio',
        audio: { link: rendered.audioUrl },
      }),
    }).catch(() => {});
  }

  return {
    provider: 'meta_cloud',
    messageId: data?.messages?.[0]?.id || `wamid.${crypto.randomBytes(8).toString('hex')}`,
  };
}

async function sendViaWebhook(rendered, contact, settings) {
  const url = settings.webhook_url;
  if (!url) {
    throw new Error('Custom Webhook URL is not configured.');
  }

  const headers = { 'Content-Type': 'application/json' };
  if (settings.webhook_auth_header) {
    headers['Authorization'] = settings.webhook_auth_header;
  }

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      to: contact.phone,
      contact: {
        id: contact.id,
        name: contact.name,
        zone: contact.zone,
        district: contact.district,
        assembly: contact.assembly,
        wing: contact.wing,
        designation: contact.designation,
      },
      message: rendered,
      timestamp: new Date().toISOString(),
    }),
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Webhook HTTP ${res.status}: ${txt.slice(0, 160)}`);
  }

  const data = await res.json().catch(() => ({}));
  return {
    provider: 'webhook',
    messageId: data?.id || data?.messageId || `wh.${crypto.randomBytes(6).toString('hex')}`,
  };
}

async function sendViaSimulator(rendered, contact, settings) {
  const delayMs = Math.max(5, Math.min(2000, Number(settings.simulator_delay_ms) || 50));
  const failRate = Math.max(0, Math.min(100, Number(settings.simulator_failure_rate) || 0));

  await sleep(delayMs);

  if (failRate > 0 && Math.random() * 100 < failRate) {
    throw new Error('Simulated gateway transient failure (recipient unreachable)');
  }

  return {
    provider: 'simulator',
    messageId: `wamid.SIM_${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
  };
}

async function sendWhatsAppMessage({ template, contact, settings, baseUrl }) {
  const rendered = buildRenderedMessage(template, contact, baseUrl);
  const provider = settings.provider || 'simulator';

  let result;
  if (provider === 'whatsapp_qr') {
    result = await whatsappQrClient.sendMessage(contact.phone, rendered, template);
  } else if (provider === 'meta_cloud') {
    result = await sendViaMetaCloud(rendered, contact, settings);
  } else if (provider === 'webhook') {
    result = await sendViaWebhook(rendered, contact, settings);
  } else {
    result = await sendViaSimulator(rendered, contact, settings);
  }

  return {
    ...result,
    rendered,
  };
}

module.exports = {
  interpolateText,
  buildRenderedMessage,
  sendWhatsAppMessage,
};
