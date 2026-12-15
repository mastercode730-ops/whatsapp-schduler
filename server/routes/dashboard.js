const express = require('express');
const { db, getAllSettings } = require('../db');

function createDashboardRouter(schedulerWorker) {
  const router = express.Router();

  router.get('/', (req, res) => {
    const contacts = db
      .prepare(`
        SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active
        FROM contacts
      `)
      .get();

    const templates = db.prepare('SELECT COUNT(*) AS total FROM templates').get();

    const campaignStats = db
      .prepare(`
        SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN status = 'scheduled' THEN 1 ELSE 0 END) AS scheduled,
          SUM(CASE WHEN status = 'running' THEN 1 ELSE 0 END) AS running,
          SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed,
          COALESCE(SUM(sent_count), 0) AS totalSent,
          COALESCE(SUM(failed_count), 0) AS totalFailed
        FROM campaigns
      `)
      .get();

    const upcoming = db
      .prepare(`
        SELECT c.*, t.name AS template_name
        FROM campaigns c
        LEFT JOIN templates t ON t.id = c.template_id
        WHERE c.status IN ('scheduled', 'running')
        ORDER BY c.scheduled_at ASC
        LIMIT 6
      `)
      .all();

    const recentCampaigns = db
      .prepare(`
        SELECT c.*, t.name AS template_name
        FROM campaigns c
        LEFT JOIN templates t ON t.id = c.template_id
        ORDER BY c.updated_at DESC
        LIMIT 6
      `)
      .all();

    const topDistricts = db
      .prepare(`
        SELECT district AS name, COUNT(*) AS count
        FROM contacts
        WHERE district != ''
        GROUP BY district
        ORDER BY count DESC
        LIMIT 8
      `)
      .all();

    const dailyStats = db
      .prepare(`
        SELECT
          substr(sent_at, 1, 10) AS day,
          SUM(CASE WHEN status = 'sent' THEN 1 ELSE 0 END) AS sent,
          SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed
        FROM campaign_logs
        WHERE sent_at IS NOT NULL
        GROUP BY substr(sent_at, 1, 10)
        ORDER BY day DESC
        LIMIT 7
      `)
      .all()
      .reverse();

    const settings = getAllSettings();
    const totalDelivered = campaignStats.totalSent || 0;
    const totalAttempted = totalDelivered + (campaignStats.totalFailed || 0);
    const deliveryRate = totalAttempted > 0 ? Math.round((totalDelivered / totalAttempted) * 1000) / 10 : 100;

    res.json({
      kpis: {
        totalContacts: contacts.total || 0,
        activeContacts: contacts.active || 0,
        totalTemplates: templates.total || 0,
        scheduledCampaigns: campaignStats.scheduled || 0,
        runningCampaigns: campaignStats.running || 0,
        completedCampaigns: campaignStats.completed || 0,
        totalMessagesSent: totalDelivered,
        totalMessagesFailed: campaignStats.totalFailed || 0,
        deliveryRate,
      },
      provider: settings.provider || 'simulator',
      worker: schedulerWorker.getStatus(),
      upcoming,
      recentCampaigns,
      topDistricts,
      dailyStats,
    });
  });

  return router;
}

module.exports = createDashboardRouter;
