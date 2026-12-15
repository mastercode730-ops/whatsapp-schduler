const express = require('express');
const { db } = require('../db');
const { countAudienceContacts } = require('../services/schedulerWorker');

function createCampaignsRouter(schedulerWorker) {
  const router = express.Router();

  function formatCampaign(row) {
    if (!row) return null;
    let audienceFilter = {};
    let manualContactIds = [];
    try {
      audienceFilter = JSON.parse(row.audience_filter_json || '{}');
    } catch {
      audienceFilter = {};
    }
    try {
      manualContactIds = JSON.parse(row.manual_contact_ids_json || '[]');
    } catch {
      manualContactIds = [];
    }
    return {
      ...row,
      audience_filter: audienceFilter,
      manual_contact_ids: manualContactIds,
    };
  }

  // GET /api/campaigns
  router.get('/', (req, res) => {
    const status = (req.query.status || '').trim();
    const whereSql = status && status !== 'all' ? 'WHERE c.status = ?' : '';
    const params = status && status !== 'all' ? [status] : [];

    const rows = db
      .prepare(`
        SELECT c.*, t.name AS template_name, t.header_type AS template_header_type, t.category AS template_category
        FROM campaigns c
        LEFT JOIN templates t ON t.id = c.template_id
        ${whereSql}
        ORDER BY
          CASE c.status
            WHEN 'running' THEN 1
            WHEN 'scheduled' THEN 2
            WHEN 'paused' THEN 3
            ELSE 4
          END,
          c.scheduled_at DESC,
          c.id DESC
      `)
      .all(...params);

    res.json({ items: rows.map(formatCampaign) });
  });

  // POST /api/campaigns/audience-count
  router.post('/audience-count', (req, res) => {
    const { audience_type, audience_filter, manual_contact_ids } = req.body || {};
    const count = countAudienceContacts(
      audience_type || 'all',
      audience_filter || {},
      manual_contact_ids || []
    );
    res.json({ count });
  });

  // POST /api/campaigns
  router.post('/', (req, res) => {
    const b = req.body || {};
    if (!b.name || !String(b.name).trim()) {
      return res.status(400).json({ error: 'Campaign name is required' });
    }
    if (!b.template_id) {
      return res.status(400).json({ error: 'Please select a message template' });
    }
    const template = db.prepare('SELECT id FROM templates WHERE id = ?').get(Number(b.template_id));
    if (!template) {
      return res.status(404).json({ error: 'Selected template does not exist' });
    }

    const audienceType = ['all', 'filter', 'manual'].includes(b.audience_type) ? b.audience_type : 'all';
    const audienceFilter = b.audience_filter || {};
    const manualIds = Array.isArray(b.manual_contact_ids) ? b.manual_contact_ids : [];

    const totalRecipients = countAudienceContacts(audienceType, audienceFilter, manualIds);
    if (totalRecipients === 0) {
      return res.status(400).json({ error: 'No active contacts match your selected audience.' });
    }

    const scheduledAt = b.send_now
      ? new Date().toISOString()
      : b.scheduled_at
      ? new Date(b.scheduled_at).toISOString()
      : null;

    if (!scheduledAt || Number.isNaN(Date.parse(scheduledAt))) {
      return res.status(400).json({ error: 'Please provide a valid scheduled date and time.' });
    }

    const recurrence = ['once', 'daily', 'weekly'].includes(b.recurrence) ? b.recurrence : 'once';
    const rateLimit = Math.max(1, Math.min(100, Number(b.rate_limit_per_sec) || 10));

    const info = db
      .prepare(`
        INSERT INTO campaigns (
          name, template_id, audience_type, audience_filter_json, manual_contact_ids_json,
          scheduled_at, timezone, recurrence, rate_limit_per_sec, status, total_recipients
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', ?)
      `)
      .run(
        String(b.name).trim(),
        Number(b.template_id),
        audienceType,
        JSON.stringify(audienceFilter),
        JSON.stringify(manualIds),
        scheduledAt,
        b.timezone || 'Asia/Kolkata',
        recurrence,
        rateLimit,
        totalRecipients
      );

    const created = db
      .prepare(`
        SELECT c.*, t.name AS template_name, t.header_type AS template_header_type
        FROM campaigns c LEFT JOIN templates t ON t.id = c.template_id
        WHERE c.id = ?
      `)
      .get(info.lastInsertRowid);

    if (b.send_now) {
      schedulerWorker.tick().catch(() => {});
    }

    res.status(201).json(formatCampaign(created));
  });

  // POST /api/campaigns/:id/run-now
  router.post('/:id/run-now', (req, res) => {
    const id = Number(req.params.id);
    const campaign = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(id);
    if (!campaign) return res.status(404).json({ error: 'Campaign not found' });

    if (!['scheduled', 'paused'].includes(campaign.status)) {
      return res.status(400).json({ error: `Cannot run campaign in "${campaign.status}" state` });
    }

    db.prepare(`
      UPDATE campaigns
      SET status = 'scheduled', scheduled_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      WHERE id = ?
    `).run(id);

    schedulerWorker.tick().catch(() => {});
    res.json({ success: true });
  });

  // POST /api/campaigns/:id/pause
  router.post('/:id/pause', (req, res) => {
    const id = Number(req.params.id);
    db.prepare(`
      UPDATE campaigns SET status = 'paused', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      WHERE id = ? AND status IN ('scheduled', 'running')
    `).run(id);
    res.json({ success: true });
  });

  // POST /api/campaigns/:id/resume
  router.post('/:id/resume', (req, res) => {
    const id = Number(req.params.id);
    db.prepare(`
      UPDATE campaigns SET status = 'scheduled', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      WHERE id = ? AND status = 'paused'
    `).run(id);
    schedulerWorker.tick().catch(() => {});
    res.json({ success: true });
  });

  // POST /api/campaigns/:id/cancel
  router.post('/:id/cancel', (req, res) => {
    const id = Number(req.params.id);
    db.prepare(`
      UPDATE campaigns SET status = 'cancelled', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      WHERE id = ? AND status IN ('scheduled', 'running', 'paused')
    `).run(id);
    res.json({ success: true });
  });

  // POST /api/campaigns/:id/retry-failed
  router.post('/:id/retry-failed', (req, res) => {
    const id = Number(req.params.id);
    const failedCount = db
      .prepare("SELECT COUNT(*) AS cnt FROM campaign_logs WHERE campaign_id = ? AND status = 'failed'")
      .get(id).cnt;
    if (failedCount === 0) {
      return res.status(400).json({ error: 'No failed messages to retry' });
    }

    db.prepare(`
      UPDATE campaign_logs SET status = 'queued', error_message = ''
      WHERE campaign_id = ? AND status = 'failed'
    `).run(id);

    db.prepare(`
      UPDATE campaigns
      SET status = 'scheduled', failed_count = 0, scheduled_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      WHERE id = ?
    `).run(id);

    schedulerWorker.tick().catch(() => {});
    res.json({ success: true, retried: failedCount });
  });

  // DELETE /api/campaigns/:id
  router.delete('/:id', (req, res) => {
    const id = Number(req.params.id);
    db.prepare('DELETE FROM campaigns WHERE id = ?').run(id);
    res.json({ success: true });
  });

  // GET /api/campaigns/:id/logs
  router.get('/:id/logs', (req, res) => {
    const id = Number(req.params.id);
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 50));
    const offset = (page - 1) * limit;
    const status = (req.query.status || '').trim();
    const search = (req.query.search || '').trim();

    const clauses = ['campaign_id = ?'];
    const params = [id];
    if (status && status !== 'all') {
      clauses.push('status = ?');
      params.push(status);
    }
    if (search) {
      clauses.push('(phone LIKE ? OR contact_name LIKE ? OR error_message LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like);
    }

    const whereSql = `WHERE ${clauses.join(' AND ')}`;
    const total = db.prepare(`SELECT COUNT(*) AS cnt FROM campaign_logs ${whereSql}`).get(...params).cnt;
    const items = db
      .prepare(`SELECT * FROM campaign_logs ${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`)
      .all(...params, limit, offset);

    res.json({
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  });

  return router;
}

module.exports = createCampaignsRouter;
