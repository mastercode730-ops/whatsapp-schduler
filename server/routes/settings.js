const express = require('express');
const { db, getAllSettings, setSetting } = require('../db');
const { normalizePhone } = require('../services/excelImporter');
const { sendWhatsAppMessage } = require('../services/whatsappSender');
const { whatsappQrClient } = require('../services/whatsappQrClient');

function createSettingsRouter(schedulerWorker) {
  const router = express.Router();

  router.get('/', (req, res) => {
    const settings = getAllSettings();
    res.json({
      settings,
      worker: schedulerWorker.getStatus(),
      waQr: whatsappQrClient.getStatus(),
    });
  });

  // GET /api/settings/wa-qr/status
  router.get('/wa-qr/status', (_req, res) => {
    res.json(whatsappQrClient.getStatus());
  });

  // POST /api/settings/wa-qr/connect
  router.post('/wa-qr/connect', async (_req, res) => {
    try {
      setSetting('provider', 'whatsapp_qr');
      const status = await whatsappQrClient.connect();
      res.json(status);
    } catch (err) {
      res.status(500).json({ error: err.message || 'Failed to start WhatsApp QR session' });
    }
  });

  // POST /api/settings/wa-qr/disconnect
  router.post('/wa-qr/disconnect', async (_req, res) => {
    try {
      const status = await whatsappQrClient.disconnect(true);
      res.json(status);
    } catch (err) {
      res.status(500).json({ error: err.message || 'Failed to disconnect WhatsApp' });
    }
  });

  router.put('/', (req, res) => {
    const updates = req.body || {};
    const allowedKeys = [
      'provider',
      'default_country_code',
      'meta_phone_number_id',
      'meta_business_account_id',
      'meta_access_token',
      'meta_api_version',
      'webhook_url',
      'webhook_auth_header',
      'simulator_failure_rate',
      'simulator_delay_ms',
      'default_rate_limit',
      'qr_min_delay_sec',
      'qr_max_delay_sec',
      'qr_batch_size',
      'qr_batch_pause_sec',
    ];

    for (const key of allowedKeys) {
      if (Object.prototype.hasOwnProperty.call(updates, key)) {
        setSetting(key, updates[key]);
      }
    }

    res.json({ settings: getAllSettings(), success: true });
  });

  // POST /api/settings/test-send
  router.post('/test-send', async (req, res) => {
    try {
      const { phone, template_id } = req.body || {};
      const settings = getAllSettings();
      const normalized = normalizePhone(phone, settings.default_country_code || '91');
      if (!normalized) {
        return res.status(400).json({ error: 'Please enter a valid test WhatsApp phone number.' });
      }

      const template = template_id
        ? db.prepare('SELECT * FROM templates WHERE id = ?').get(Number(template_id))
        : db.prepare('SELECT * FROM templates ORDER BY id ASC LIMIT 1').get();

      if (!template) {
        return res.status(404).json({ error: 'Please create at least one template first.' });
      }

      const mockContact = {
        id: 0,
        name: 'Test Recipient',
        phone: normalized,
        zone: 'Ambala Zone',
        district: 'Kaithal',
        assembly: '17-Kaithal',
        body: 'State',
        wing: 'Executive Wing',
        designation: 'District Coordinator',
      };

      const baseUrl = `${req.protocol}://${req.get('host')}`;
      const result = await sendWhatsAppMessage({
        template,
        contact: mockContact,
        settings,
        baseUrl,
      });

      res.json({
        success: true,
        phone: normalized,
        provider: result.provider,
        messageId: result.messageId,
        rendered: result.rendered,
      });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  return router;
}

module.exports = createSettingsRouter;
