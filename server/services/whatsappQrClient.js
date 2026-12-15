const fs = require('fs');
const path = require('path');
const QRCode = require('qrcode');
const pino = require('pino');
const { UPLOADS_DIR } = require('../db');

const AUTH_DIR = path.join(__dirname, '..', '..', 'data', 'wa_auth');

function resolveLocalMediaBuffer(mediaUrl, rawMediaPath) {
  // Check if the URL points to our own /uploads/ directory
  const candidate = rawMediaPath || mediaUrl || '';
  const match = candidate.match(/\/uploads\/([^?#]+)/i);
  if (match) {
    const fileName = decodeURIComponent(match[1]);
    const localPath = path.join(UPLOADS_DIR, path.basename(fileName));
    if (fs.existsSync(localPath)) {
      return fs.readFileSync(localPath);
    }
  }
  return null;
}

function formatCaptionOrBody(rendered) {
  const parts = [];
  if (rendered.headerType === 'text' && rendered.headerText) {
    parts.push(`*${rendered.headerText}*`);
  }
  if (rendered.bodyText) {
    parts.push(rendered.bodyText);
  }
  if (rendered.buttons && rendered.buttons.length > 0) {
    const btnLines = rendered.buttons
      .map((b) => {
        if (b.type === 'url' && b.value) return `🔗 ${b.label}: ${b.value}`;
        if (b.type === 'call' && b.value) return `📞 ${b.label}: ${b.value}`;
        return `👉 ${b.label}`;
      })
      .filter(Boolean);
    if (btnLines.length) {
      parts.push(btnLines.join('\n'));
    }
  }
  if (rendered.footerText) {
    parts.push(`_${rendered.footerText}_`);
  }
  return parts.join('\n\n').trim();
}

function guessMimeType(fileName = '', fallback = 'application/octet-stream') {
  const ext = path.extname(fileName).toLowerCase();
  const map = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.mp3': 'audio/mpeg',
    '.ogg': 'audio/ogg; codecs=opus',
    '.wav': 'audio/wav',
    '.m4a': 'audio/mp4',
    '.mp4': 'video/mp4',
    '.pdf': 'application/pdf',
    '.doc': 'application/msword',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  };
  return map[ext] || fallback;
}

class WhatsAppQrClient {
  constructor() {
    this.sock = null;
    this.status = 'disconnected'; // 'disconnected' | 'connecting' | 'qr_ready' | 'connected'
    this.qrDataUrl = '';
    this.connectedPhone = '';
    this.connectedName = '';
    this.connectedAt = '';
    this.lastError = '';
    this.reconnectTimer = null;
    this.intentionalDisconnect = false;
    this.baileys = null;
  }

  async loadBaileys() {
    if (!this.baileys) {
      this.baileys = await import('@whiskeysockets/baileys');
    }
    return this.baileys;
  }

  getStatus() {
    return {
      status: this.status,
      qrDataUrl: this.qrDataUrl,
      connectedPhone: this.connectedPhone,
      connectedName: this.connectedName,
      connectedAt: this.connectedAt,
      lastError: this.lastError,
      hasSavedSession: fs.existsSync(path.join(AUTH_DIR, 'creds.json')),
    };
  }

  autoResumeIfAuthenticated() {
    if (fs.existsSync(path.join(AUTH_DIR, 'creds.json'))) {
      console.log('[WhatsAppQR] Found saved WhatsApp session — auto-reconnecting...');
      this.connect().catch((err) => {
        console.error('[WhatsAppQR] Auto-resume failed:', err.message);
      });
    }
  }

  async connect() {
    if (this.status === 'connected' && this.sock) {
      return this.getStatus();
    }

    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    // Close any stale socket
    if (this.sock) {
      try {
        this.sock.ev.removeAllListeners();
        this.sock.end(undefined);
      } catch {}
      this.sock = null;
    }

    this.intentionalDisconnect = false;
    this.status = 'connecting';
    this.lastError = '';
    this.qrDataUrl = '';

    fs.mkdirSync(AUTH_DIR, { recursive: true });

    const baileys = await this.loadBaileys();
    const {
      makeWASocket,
      useMultiFileAuthState,
      DisconnectReason,
      fetchLatestBaileysVersion,
      Browsers,
    } = baileys;

    const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
    let version;
    try {
      const latest = await fetchLatestBaileysVersion();
      version = latest.version;
    } catch {
      version = undefined;
    }

    const sock = makeWASocket({
      version,
      auth: state,
      logger: pino({ level: 'silent' }),
      browser: Browsers.ubuntu('PulseWA Portal'),
      printQRInTerminal: false,
      markOnlineOnConnect: false,
      syncFullHistory: false,
    });

    this.sock = sock;

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        try {
          this.qrDataUrl = await QRCode.toDataURL(qr, {
            width: 300,
            margin: 2,
            color: { dark: '#0B1120', light: '#FFFFFF' },
          });
          this.status = 'qr_ready';
          this.lastError = '';
        } catch (err) {
          this.lastError = `Failed to render QR: ${err.message}`;
        }
      }

      if (connection === 'open') {
        const jid = sock.user?.id || '';
        const phoneDigits = jid.split(':')[0].split('@')[0];
        this.status = 'connected';
        this.qrDataUrl = '';
        this.connectedPhone = phoneDigits ? `+${phoneDigits}` : '';
        this.connectedName = sock.user?.name || 'Linked WhatsApp';
        this.connectedAt = new Date().toISOString();
        this.lastError = '';
        console.log(`[WhatsAppQR] Connected as ${this.connectedPhone} (${this.connectedName})`);
      }

      if (connection === 'close') {
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const reasonMsg = lastDisconnect?.error?.message || 'Connection closed';
        const isLoggedOut = statusCode === DisconnectReason.loggedOut;

        if (this.intentionalDisconnect || isLoggedOut) {
          this.status = 'disconnected';
          this.qrDataUrl = '';
          this.connectedPhone = '';
          this.connectedName = '';
          this.connectedAt = '';
          this.sock = null;
          if (isLoggedOut) {
            this.lastError = 'Logged out from phone. Click "Generate QR Code" to link again.';
            fs.rmSync(AUTH_DIR, { recursive: true, force: true });
          }
          return;
        }

        // Transient disconnect or 515 restart required after QR scan — auto-reconnect!
        this.status = 'connecting';
        this.lastError = statusCode === 515 ? '' : `Reconnecting (${reasonMsg})...`;
        this.reconnectTimer = setTimeout(() => {
          this.connect().catch((err) => {
            this.status = 'disconnected';
            this.lastError = err.message;
          });
        }, 2500);
      }
    });

    return this.getStatus();
  }

  async disconnect(clearAuth = true) {
    this.intentionalDisconnect = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    if (this.sock) {
      try {
        if (clearAuth && this.status === 'connected') {
          await this.sock.logout().catch(() => {});
        }
        this.sock.ev.removeAllListeners();
        this.sock.end(undefined);
      } catch {}
      this.sock = null;
    }

    if (clearAuth) {
      fs.rmSync(AUTH_DIR, { recursive: true, force: true });
    }

    this.status = 'disconnected';
    this.qrDataUrl = '';
    this.connectedPhone = '';
    this.connectedName = '';
    this.connectedAt = '';
    this.lastError = '';
    return this.getStatus();
  }

  async sendMessage(phone, rendered, rawTemplate = {}) {
    if (this.status !== 'connected' || !this.sock) {
      throw new Error('WhatsApp QR is not connected. Open Gateway Settings and scan the QR code first.');
    }

    const digits = String(phone || '').replace(/\D/g, '');
    if (!digits || digits.length < 10) {
      throw new Error(`Invalid phone number: ${phone}`);
    }
    const jid = `${digits}@s.whatsapp.net`;
    const fullText = formatCaptionOrBody(rendered);

    let sentMsg;

    if (rendered.headerType === 'image' && (rendered.mediaUrl || rawTemplate.media_url)) {
      const buf = resolveLocalMediaBuffer(rendered.mediaUrl, rawTemplate.media_url);
      const imagePayload = buf ? buf : { url: rendered.mediaUrl };
      sentMsg = await this.sock.sendMessage(jid, {
        image: imagePayload,
        caption: fullText || undefined,
      });
    } else if (rendered.headerType === 'video' && (rendered.mediaUrl || rawTemplate.media_url)) {
      const buf = resolveLocalMediaBuffer(rendered.mediaUrl, rawTemplate.media_url);
      const videoPayload = buf ? buf : { url: rendered.mediaUrl };
      sentMsg = await this.sock.sendMessage(jid, {
        video: videoPayload,
        caption: fullText || undefined,
      });
    } else if (rendered.headerType === 'document' && (rendered.mediaUrl || rawTemplate.media_url)) {
      const buf = resolveLocalMediaBuffer(rendered.mediaUrl, rawTemplate.media_url);
      const docPayload = buf ? buf : { url: rendered.mediaUrl };
      const fileName = rendered.mediaName || 'document.pdf';
      sentMsg = await this.sock.sendMessage(jid, {
        document: docPayload,
        fileName,
        mimetype: guessMimeType(fileName, 'application/pdf'),
        caption: fullText || undefined,
      });
    } else if (rendered.headerType === 'audio' && (rendered.mediaUrl || rawTemplate.media_url)) {
      const buf = resolveLocalMediaBuffer(rendered.mediaUrl, rawTemplate.media_url);
      const audioPayload = buf ? buf : { url: rendered.mediaUrl };
      sentMsg = await this.sock.sendMessage(jid, {
        audio: audioPayload,
        mimetype: guessMimeType(rendered.mediaName || 'audio.mp3', 'audio/mpeg'),
        ptt: false,
      });
      if (fullText) {
        await this.sock.sendMessage(jid, { text: fullText });
      }
    } else {
      sentMsg = await this.sock.sendMessage(jid, {
        text: fullText || 'Message',
      });
    }

    // Send separate paired audio attachment if configured
    if ((rendered.audioUrl || rawTemplate.audio_url) && rendered.headerType !== 'audio') {
      const audioBuf = resolveLocalMediaBuffer(rendered.audioUrl, rawTemplate.audio_url);
      const audioPayload = audioBuf ? audioBuf : { url: rendered.audioUrl };
      await this.sock.sendMessage(jid, {
        audio: audioPayload,
        mimetype: guessMimeType(rendered.audioName || 'voice.mp3', 'audio/mpeg'),
        ptt: false,
      });
    }

    return {
      provider: 'whatsapp_qr',
      messageId: sentMsg?.key?.id || `waqr_${Date.now()}`,
    };
  }
}

const whatsappQrClient = new WhatsAppQrClient();

module.exports = {
  whatsappQrClient,
};
