const { db, getAllSettings } = require('../db');
const { sendWhatsAppMessage } = require('./whatsappSender');

function buildAudienceWhere(filter = {}) {
  const clauses = ["status = 'active'"];
  const params = [];

  if (filter.zone) {
    clauses.push('zone = ?');
    params.push(filter.zone);
  }
  if (filter.district) {
    clauses.push('district = ?');
    params.push(filter.district);
  }
  if (filter.assembly) {
    clauses.push('assembly = ?');
    params.push(filter.assembly);
  }
  if (filter.body) {
    clauses.push('body = ?');
    params.push(filter.body);
  }
  if (filter.wing) {
    clauses.push('wing = ?');
    params.push(filter.wing);
  }
  if (filter.designation) {
    clauses.push('designation = ?');
    params.push(filter.designation);
  }
  if (filter.search) {
    clauses.push('(name LIKE ? OR phone LIKE ? OR designation LIKE ? OR district LIKE ? OR tags LIKE ?)');
    const like = `%${filter.search}%`;
    params.push(like, like, like, like, like);
  }

  return { whereSql: clauses.join(' AND '), params };
}

function resolveAudienceContacts(campaign) {
  const type = campaign.audience_type || 'all';
  if (type === 'manual') {
    let ids = [];
    try {
      ids = JSON.parse(campaign.manual_contact_ids_json || '[]');
    } catch {
      ids = [];
    }
    const cleanIds = ids.map((n) => Number(n)).filter((n) => Number.isInteger(n) && n > 0);
    if (!cleanIds.length) return [];
    const placeholders = cleanIds.map(() => '?').join(',');
    return db
      .prepare(`SELECT * FROM contacts WHERE status = 'active' AND id IN (${placeholders})`)
      .all(...cleanIds);
  }

  if (type === 'filter') {
    let filter = {};
    try {
      filter = JSON.parse(campaign.audience_filter_json || '{}');
    } catch {
      filter = {};
    }
    const { whereSql, params } = buildAudienceWhere(filter);
    return db.prepare(`SELECT * FROM contacts WHERE ${whereSql}`).all(...params);
  }

  // 'all'
  return db.prepare("SELECT * FROM contacts WHERE status = 'active'").all();
}

function countAudienceContacts(audienceType, filter = {}, manualIds = []) {
  if (audienceType === 'manual') {
    const cleanIds = (manualIds || []).map((n) => Number(n)).filter((n) => Number.isInteger(n) && n > 0);
    if (!cleanIds.length) return 0;
    const placeholders = cleanIds.map(() => '?').join(',');
    return db
      .prepare(`SELECT COUNT(*) AS cnt FROM contacts WHERE status = 'active' AND id IN (${placeholders})`)
      .get(...cleanIds).cnt;
  }
  if (audienceType === 'filter') {
    const { whereSql, params } = buildAudienceWhere(filter);
    return db.prepare(`SELECT COUNT(*) AS cnt FROM contacts WHERE ${whereSql}`).get(...params).cnt;
  }
  return db.prepare("SELECT COUNT(*) AS cnt FROM contacts WHERE status = 'active'").get().cnt;
}

class SchedulerWorker {
  constructor(baseUrl = 'http://localhost:4000') {
    this.baseUrl = baseUrl;
    this.timer = null;
    this.activeCampaignIds = new Set();
    this.lastHeartbeat = new Date().toISOString();
    this.isRunning = false;
  }

  start() {
    if (this.isRunning) return;
    this.isRunning = true;

    // Recover any campaigns that were mid-run if the server restarted
    db.prepare(`
      UPDATE campaigns
      SET status = 'scheduled', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      WHERE status = 'running'
    `).run();

    this.timer = setInterval(() => {
      this.tick().catch((err) => {
        console.error('[SchedulerWorker] tick error:', err.message);
      });
    }, 1000);
    console.log('[SchedulerWorker] Started precision 1s background scheduler');
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.isRunning = false;
  }

  getStatus() {
    return {
      isRunning: this.isRunning,
      lastHeartbeat: this.lastHeartbeat,
      activeCampaignIds: Array.from(this.activeCampaignIds),
    };
  }

  async tick() {
    this.lastHeartbeat = new Date().toISOString();
    const nowIso = this.lastHeartbeat;

    const dueCampaigns = db
      .prepare(`
        SELECT * FROM campaigns
        WHERE status = 'scheduled' AND scheduled_at <= ?
        ORDER BY scheduled_at ASC
        LIMIT 5
      `)
      .all(nowIso);

    for (const campaign of dueCampaigns) {
      if (!this.activeCampaignIds.has(campaign.id)) {
        this.executeCampaign(campaign.id).catch((err) => {
          console.error(`[SchedulerWorker] Campaign #${campaign.id} fatal error:`, err);
        });
      }
    }
  }

  async executeCampaign(campaignId) {
    if (this.activeCampaignIds.has(campaignId)) return;
    this.activeCampaignIds.add(campaignId);

    try {
      const campaign = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(campaignId);
      if (!campaign || campaign.status !== 'scheduled') return;

      const template = db.prepare('SELECT * FROM templates WHERE id = ?').get(campaign.template_id);
      if (!template) {
        db.prepare(`
          UPDATE campaigns
          SET status = 'failed', last_error = 'Template not found', completed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
          WHERE id = ?
        `).run(campaignId);
        return;
      }

      // Check if logs already exist (resuming a paused/restarted campaign)
      let pendingLogs = db
        .prepare("SELECT * FROM campaign_logs WHERE campaign_id = ? AND status = 'queued' ORDER BY id ASC")
        .all(campaignId);

      const existingTotal = db
        .prepare('SELECT COUNT(*) AS cnt FROM campaign_logs WHERE campaign_id = ?')
        .get(campaignId).cnt;

      if (existingTotal === 0) {
        const recipients = resolveAudienceContacts(campaign);
        if (recipients.length === 0) {
          db.prepare(`
            UPDATE campaigns
            SET status = 'failed', total_recipients = 0, last_error = 'No active recipients matched this audience', completed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
            WHERE id = ?
          `).run(campaignId);
          return;
        }

        const insertLog = db.prepare(`
          INSERT INTO campaign_logs (campaign_id, contact_id, phone, contact_name, status)
          VALUES (?, ?, ?, ?, 'queued')
        `);
        db.exec('BEGIN TRANSACTION');
        try {
          for (const c of recipients) {
            insertLog.run(campaignId, c.id, c.phone, c.name || '');
          }
          db.exec('COMMIT');
        } catch (err) {
          db.exec('ROLLBACK');
          throw err;
        }

        db.prepare(`
          UPDATE campaigns
          SET status = 'running', total_recipients = ?, started_at = COALESCE(started_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')), last_error = '', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
          WHERE id = ?
        `).run(recipients.length, campaignId);

        pendingLogs = db
          .prepare("SELECT * FROM campaign_logs WHERE campaign_id = ? AND status = 'queued' ORDER BY id ASC")
          .all(campaignId);
      } else {
        db.prepare(`
          UPDATE campaigns
          SET status = 'running', started_at = COALESCE(started_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
          WHERE id = ?
        `).run(campaignId);
      }

      const settings = getAllSettings();
      const isQrMode = settings.provider === 'whatsapp_qr';
      const rateLimit = Math.max(1, Math.min(100, Number(campaign.rate_limit_per_sec) || Number(settings.default_rate_limit) || 10));
      const minIntervalMs = Math.floor(1000 / rateLimit);

      // Anti-ban human-like throttling settings for WhatsApp QR mode
      const qrMinMs = Math.max(2, Number(settings.qr_min_delay_sec) || 4) * 1000;
      const qrMaxMs = Math.max(qrMinMs / 1000, Number(settings.qr_max_delay_sec) || 9) * 1000;
      const qrBatchSize = Math.max(5, Number(settings.qr_batch_size) || 40);
      const qrBatchPauseMs = Math.max(5, Number(settings.qr_batch_pause_sec) || 30) * 1000;
      let sentInRun = 0;

      const getContact = db.prepare('SELECT * FROM contacts WHERE id = ?');
      const getCampaignStatus = db.prepare('SELECT status FROM campaigns WHERE id = ?');
      const markSent = db.prepare(`
        UPDATE campaign_logs
        SET status = 'sent', rendered_body = ?, provider = ?, provider_message_id = ?, sent_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
        WHERE id = ?
      `);
      const markFailed = db.prepare(`
        UPDATE campaign_logs
        SET status = 'failed', rendered_body = ?, provider = ?, error_message = ?, sent_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
        WHERE id = ?
      `);
      const incSent = db.prepare(`
        UPDATE campaigns SET sent_count = sent_count + 1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?
      `);
      const incFailed = db.prepare(`
        UPDATE campaigns SET failed_count = failed_count + 1, last_error = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?
      `);

      for (const logRow of pendingLogs) {
        // Respect pause / cancel in real time
        const cur = getCampaignStatus.get(campaignId);
        if (!cur || cur.status === 'paused' || cur.status === 'cancelled') {
          return;
        }

        const startTs = Date.now();
        const contact = (logRow.contact_id ? getContact.get(logRow.contact_id) : null) || {
          id: logRow.contact_id,
          phone: logRow.phone,
          name: logRow.contact_name,
        };

        try {
          const res = await sendWhatsAppMessage({
            template,
            contact,
            settings,
            baseUrl: this.baseUrl,
          });
          markSent.run(res.rendered.bodyText, res.provider, res.messageId, logRow.id);
          incSent.run(campaignId);
        } catch (err) {
          markFailed.run('', settings.provider || 'simulator', err.message || 'Send failed', logRow.id);
          incFailed.run(err.message || 'Send failed', campaignId);
        }

        sentInRun++;
        const elapsed = Date.now() - startTs;
        if (isQrMode) {
          // Randomized human-like gap + periodic batch cooldown for anti-ban safety
          let waitMs = Math.floor(qrMinMs + Math.random() * (qrMaxMs - qrMinMs));
          if (sentInRun > 0 && sentInRun % qrBatchSize === 0) {
            waitMs += qrBatchPauseMs;
          }
          if (waitMs > elapsed) {
            await new Promise((r) => setTimeout(r, waitMs - elapsed));
          }
        } else if (elapsed < minIntervalMs) {
          await new Promise((r) => setTimeout(r, minIntervalMs - elapsed));
        }
      }

      // Finalize campaign status
      const counts = db
        .prepare(`
          SELECT
            SUM(CASE WHEN status = 'sent' THEN 1 ELSE 0 END) AS sent_cnt,
            SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed_cnt,
            COUNT(*) AS total_cnt
          FROM campaign_logs WHERE campaign_id = ?
        `)
        .get(campaignId);

      const sentCnt = counts.sent_cnt || 0;
      const failedCnt = counts.failed_cnt || 0;
      const finalStatus =
        failedCnt === 0 ? 'completed' : sentCnt > 0 ? 'partial' : 'failed';

      db.prepare(`
        UPDATE campaigns
        SET status = ?, sent_count = ?, failed_count = ?, completed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
        WHERE id = ?
      `).run(finalStatus, sentCnt, failedCnt, campaignId);

      // Handle recurrence (daily / weekly) by scheduling the next occurrence automatically
      if (campaign.recurrence === 'daily' || campaign.recurrence === 'weekly') {
        const nextDate = new Date(campaign.scheduled_at);
        nextDate.setDate(nextDate.getDate() + (campaign.recurrence === 'daily' ? 1 : 7));
        db.prepare(`
          INSERT INTO campaigns (
            name, template_id, audience_type, audience_filter_json, manual_contact_ids_json,
            scheduled_at, timezone, recurrence, rate_limit_per_sec, status, total_recipients
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', ?)
        `).run(
          campaign.name,
          campaign.template_id,
          campaign.audience_type,
          campaign.audience_filter_json,
          campaign.manual_contact_ids_json,
          nextDate.toISOString(),
          campaign.timezone,
          campaign.recurrence,
          campaign.rate_limit_per_sec,
          campaign.total_recipients
        );
      }
    } finally {
      this.activeCampaignIds.delete(campaignId);
    }
  }
}

module.exports = {
  SchedulerWorker,
  buildAudienceWhere,
  resolveAudienceContacts,
  countAudienceContacts,
};
