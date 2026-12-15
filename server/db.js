const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = path.join(__dirname, '..', 'data');
const UPLOADS_DIR = path.join(__dirname, '..', 'uploads');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const DB_PATH = path.join(DATA_DIR, 'scheduler.db');
const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS contacts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT DEFAULT '',
    phone TEXT NOT NULL UNIQUE,
    raw_phone TEXT DEFAULT '',
    zone TEXT DEFAULT '',
    district TEXT DEFAULT '',
    assembly TEXT DEFAULT '',
    body TEXT DEFAULT '',
    wing TEXT DEFAULT '',
    designation TEXT DEFAULT '',
    designation_local TEXT DEFAULT '',
    tags TEXT DEFAULT '',
    status TEXT DEFAULT 'active',
    notes TEXT DEFAULT '',
    created_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );

  CREATE INDEX IF NOT EXISTS idx_contacts_zone ON contacts(zone);
  CREATE INDEX IF NOT EXISTS idx_contacts_district ON contacts(district);
  CREATE INDEX IF NOT EXISTS idx_contacts_assembly ON contacts(assembly);
  CREATE INDEX IF NOT EXISTS idx_contacts_wing ON contacts(wing);
  CREATE INDEX IF NOT EXISTS idx_contacts_body ON contacts(body);
  CREATE INDEX IF NOT EXISTS idx_contacts_status ON contacts(status);

  CREATE TABLE IF NOT EXISTS templates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    category TEXT DEFAULT 'announcement',
    header_type TEXT DEFAULT 'none',
    header_text TEXT DEFAULT '',
    media_url TEXT DEFAULT '',
    media_name TEXT DEFAULT '',
    audio_url TEXT DEFAULT '',
    audio_name TEXT DEFAULT '',
    body_text TEXT NOT NULL DEFAULT '',
    footer_text TEXT DEFAULT '',
    buttons_json TEXT DEFAULT '[]',
    link_preview INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );

  CREATE TABLE IF NOT EXISTS campaigns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    template_id INTEGER NOT NULL,
    audience_type TEXT NOT NULL DEFAULT 'all',
    audience_filter_json TEXT DEFAULT '{}',
    manual_contact_ids_json TEXT DEFAULT '[]',
    scheduled_at TEXT NOT NULL,
    timezone TEXT DEFAULT 'Asia/Kolkata',
    recurrence TEXT DEFAULT 'once',
    rate_limit_per_sec INTEGER DEFAULT 10,
    status TEXT DEFAULT 'scheduled',
    total_recipients INTEGER DEFAULT 0,
    sent_count INTEGER DEFAULT 0,
    failed_count INTEGER DEFAULT 0,
    started_at TEXT,
    completed_at TEXT,
    last_error TEXT DEFAULT '',
    created_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    FOREIGN KEY (template_id) REFERENCES templates(id) ON DELETE RESTRICT
  );

  CREATE INDEX IF NOT EXISTS idx_campaigns_status_scheduled ON campaigns(status, scheduled_at);

  CREATE TABLE IF NOT EXISTS campaign_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL,
    contact_id INTEGER,
    phone TEXT NOT NULL,
    contact_name TEXT DEFAULT '',
    status TEXT DEFAULT 'queued',
    rendered_body TEXT DEFAULT '',
    provider TEXT DEFAULT 'simulator',
    provider_message_id TEXT DEFAULT '',
    error_message TEXT DEFAULT '',
    sent_at TEXT,
    created_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_logs_campaign_status ON campaign_logs(campaign_id, status);

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );
`);

// Seed default settings if empty
const defaultSettings = {
  provider: 'simulator', // 'simulator' | 'meta_cloud' | 'webhook'
  default_country_code: '91',
  meta_phone_number_id: '',
  meta_business_account_id: '',
  meta_access_token: '',
  meta_api_version: 'v21.0',
  webhook_url: '',
  webhook_auth_header: '',
  simulator_failure_rate: '0',
  simulator_delay_ms: '60',
  default_rate_limit: '10',
};

const insertSetting = db.prepare(
  'INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)'
);
for (const [k, v] of Object.entries(defaultSettings)) {
  insertSetting.run(k, v);
}

// Seed rich starter templates if none exist
const templateCount = db.prepare('SELECT COUNT(*) AS cnt FROM templates').get().cnt;
if (templateCount === 0) {
  const insertTemplate = db.prepare(`
    INSERT INTO templates (
      name, category, header_type, header_text, media_url, media_name,
      audio_url, audio_name, body_text, footer_text, buttons_json, link_preview
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertTemplate.run(
    'District Meeting Invitation',
    'event',
    'text',
    '📢 Important District Coordination Meeting',
    '',
    '',
    '',
    '',
    'Namaste *{{designation}}* ji,\n\nYou are cordially invited to the upcoming *{{district}}* ({{zone}}) coordination meeting for the *{{wing}}*.\n\n📅 *Date:* Tomorrow, 10:30 AM\n📍 *Venue:* District Convention Hall, {{district}}\n🔗 *Agenda & Map:* https://maps.google.com/?q={{district}}\n\n_Please confirm your attendance using the buttons below._',
    'PulseWA Official Dispatch • Reply STOP to opt-out',
    JSON.stringify([
      { id: 'btn_1', type: 'quick_reply', label: '✅ Confirm Attendance', value: 'confirm_yes' },
      { id: 'btn_2', type: 'url', label: '📍 View Location Map', value: 'https://maps.google.com' },
      { id: 'btn_3', type: 'call', label: '📞 Helpdesk', value: '+911800123456' },
    ]),
    1
  );

  insertTemplate.run(
    'Weekly Bulletin & Voice Note',
    'announcement',
    'text',
    '🗓️ Weekly Organization Update',
    '',
    '',
    '',
    '',
    'Hello *{{name}}*,\n\nHere are the key highlights for *{{assembly}}* ({{district}}):\n\n• Booth outreach drive starts *Monday 9:00 AM*\n• Membership portal updated: https://portal.example.org/updates\n• Submit weekly report before ~Friday~ *Saturday 6:00 PM*\n\n```Ref Code: WA-2026-BULLETIN```\n\nTap below to access the full PDF circular.',
    'Sent via PulseWA Scheduler',
    JSON.stringify([
      { id: 'btn_1', type: 'url', label: '📄 Open Circular', value: 'https://portal.example.org/updates' },
      { id: 'btn_2', type: 'quick_reply', label: '👍 Received', value: 'ack' },
    ]),
    1
  );
}

function getAllSettings() {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const map = {};
  for (const r of rows) {
    map[r.key] = r.value;
  }
  return map;
}

function setSetting(key, value) {
  db.prepare(`
    INSERT INTO settings (key, value, updated_at)
    VALUES (?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `).run(key, String(value ?? ''));
}

module.exports = {
  db,
  DB_PATH,
  UPLOADS_DIR,
  getAllSettings,
  setSetting,
};
