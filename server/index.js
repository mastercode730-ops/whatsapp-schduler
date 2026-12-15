const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { UPLOADS_DIR } = require('./db');
const { SchedulerWorker } = require('./services/schedulerWorker');

const contactsRouter = require('./routes/contacts');
const templatesRouter = require('./routes/templates');
const createCampaignsRouter = require('./routes/campaigns');
const createDashboardRouter = require('./routes/dashboard');
const createSettingsRouter = require('./routes/settings');

const PORT = Number(process.env.PORT) || 4000;
const app = express();

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Static media uploads (images, audio, documents)
app.use('/uploads', express.static(UPLOADS_DIR));

const schedulerWorker = new SchedulerWorker(`http://localhost:${PORT}`);
schedulerWorker.start();

// API Routes
app.get('/api/health', (_, res) => {
  res.json({ ok: true, time: new Date().toISOString(), worker: schedulerWorker.getStatus() });
});

app.use('/api/contacts', contactsRouter);
app.use('/api/templates', templatesRouter);
app.use('/api/campaigns', createCampaignsRouter(schedulerWorker));
app.use('/api/dashboard', createDashboardRouter(schedulerWorker));
app.use('/api/settings', createSettingsRouter(schedulerWorker));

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
