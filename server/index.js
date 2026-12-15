const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { UPLOADS_DIR } = require('./db');
const { SchedulerWorker } = require('./services/schedulerWorker');
const { whatsappQrClient } = require('./services/whatsappQrClient');

const authRouter = require('./routes/auth');
const contactsRouter = require('./routes/contacts');
const templatesRouter = require('./routes/templates');
const createCampaignsRouter = require('./routes/campaigns');
const createDashboardRouter = require('./routes/dashboard');
const createSettingsRouter = require('./routes/settings');
const { requireAuth, requireRole } = require('./services/auth');

const PORT = Number(process.env.PORT) || 4000;
const app = express();

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Static media uploads (images, audio, documents)
app.use('/uploads', express.static(UPLOADS_DIR));

const schedulerWorker = new SchedulerWorker(`http://localhost:${PORT}`);
schedulerWorker.start();
whatsappQrClient.autoResumeIfAuthenticated();

// Public Auth & Health Routes
app.get('/api/health', (_, res) => {
  res.json({ ok: true, time: new Date().toISOString(), worker: schedulerWorker.getStatus() });
});
app.use('/api/auth', authRouter);

// Role-Protected Portal API Routes (Superadmin has full access)
app.use('/api/contacts', requireAuth, requireRole('superadmin'), contactsRouter);
app.use('/api/templates', requireAuth, requireRole('superadmin'), templatesRouter);
app.use('/api/campaigns', requireAuth, requireRole('superadmin'), createCampaignsRouter(schedulerWorker));
app.use('/api/dashboard', requireAuth, requireRole('superadmin'), createDashboardRouter(schedulerWorker));
app.use('/api/settings', requireAuth, requireRole('superadmin'), createSettingsRouter(schedulerWorker));

// Serve built frontend in production
const clientDist = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) return next();
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

app.use((err, _req, res, _next) => {
  console.error('[Server Error]', err);
  res.status(500).json({ error: err.message || 'Internal Server Error' });
});

app.listen(PORT, () => {
  console.log(`\n🚀 PulseWA WhatsApp Scheduler Server running at http://localhost:${PORT}`);
});
