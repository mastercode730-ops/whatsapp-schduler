const express = require('express');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const { db, UPLOADS_DIR } = require('../db');

const router = express.Router();

const storage = multer.diskStorage({
  destination: (_, __, cb) => cb(null, UPLOADS_DIR),
  filename: (_, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeName = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}${ext}`;
    cb(null, safeName);
  },
});

const mediaUpload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 },
});

function formatTemplate(row) {
  if (!row) return null;
  let buttons = [];
  try {
    buttons = JSON.parse(row.buttons_json || '[]');
  } catch {
    buttons = [];
  }
  return {
    ...row,
    buttons,
    link_preview: Boolean(row.link_preview),
  };
}

// GET /api/templates
router.get('/', (req, res) => {
  const search = (req.query.search || '').trim();
  const category = (req.query.category || '').trim();
  const clauses = [];
  const params = [];

  if (search) {
    clauses.push('(name LIKE ? OR body_text LIKE ? OR header_text LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like);
  }
  if (category) {
    clauses.push('category = ?');
    params.push(category);
  }

  const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db
    .prepare(`SELECT * FROM templates ${whereSql} ORDER BY updated_at DESC, id DESC`)
    .all(...params);

  res.json({ items: rows.map(formatTemplate) });
});

// GET /api/templates/:id
router.get('/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM templates WHERE id = ?').get(Number(req.params.id));
  if (!row) return res.status(404).json({ error: 'Template not found' });
  res.json(formatTemplate(row));
});

// POST /api/templates/upload-media
router.post('/upload-media', mediaUpload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded' });
  }
  res.json({
    url: `/uploads/${req.file.filename}`,
    originalName: req.file.originalname,
    mimeType: req.file.mimetype,
    size: req.file.size,
  });
});

// POST /api/templates
router.post('/', (req, res) => {
  const b = req.body || {};
  if (!b.name || !String(b.name).trim()) {
    return res.status(400).json({ error: 'Template name is required' });
  }

  const buttons = Array.isArray(b.buttons) ? b.buttons.slice(0, 3) : [];
  const info = db
    .prepare(`
      INSERT INTO templates (
        name, category, header_type, header_text, media_url, media_name,
        audio_url, audio_name, body_text, footer_text, buttons_json, link_preview
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      String(b.name).trim(),
      b.category || 'announcement',
      b.header_type || 'none',
      b.header_text || '',
      b.media_url || '',
      b.media_name || '',
      b.audio_url || '',
      b.audio_name || '',
      b.body_text || '',
      b.footer_text || '',
      JSON.stringify(buttons),
      b.link_preview === false ? 0 : 1
    );

  const created = db.prepare('SELECT * FROM templates WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json(formatTemplate(created));
});

// PUT /api/templates/:id
router.put('/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM templates WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Template not found' });

  const b = req.body || {};
  const buttons = Array.isArray(b.buttons) ? b.buttons.slice(0, 3) : JSON.parse(existing.buttons_json || '[]');

  db.prepare(`
    UPDATE templates SET
      name = ?, category = ?, header_type = ?, header_text = ?,
      media_url = ?, media_name = ?, audio_url = ?, audio_name = ?,
      body_text = ?, footer_text = ?, buttons_json = ?, link_preview = ?,
      updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    WHERE id = ?
  `).run(
    String(b.name ?? existing.name).trim(),
    b.category ?? existing.category,
    b.header_type ?? existing.header_type,
    b.header_text ?? existing.header_text,
    b.media_url ?? existing.media_url,
    b.media_name ?? existing.media_name,
    b.audio_url ?? existing.audio_url,
    b.audio_name ?? existing.audio_name,
    b.body_text ?? existing.body_text,
    b.footer_text ?? existing.footer_text,
    JSON.stringify(buttons),
    b.link_preview === undefined ? existing.link_preview : b.link_preview ? 1 : 0,
    id
  );

  const updated = db.prepare('SELECT * FROM templates WHERE id = ?').get(id);
  res.json(formatTemplate(updated));
});

// POST /api/templates/:id/duplicate
router.post('/:id/duplicate', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM templates WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Template not found' });

  const info = db
    .prepare(`
      INSERT INTO templates (
        name, category, header_type, header_text, media_url, media_name,
        audio_url, audio_name, body_text, footer_text, buttons_json, link_preview
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      `${existing.name} (Copy)`,
      existing.category,
      existing.header_type,
      existing.header_text,
      existing.media_url,
      existing.media_name,
      existing.audio_url,
      existing.audio_name,
      existing.body_text,
      existing.footer_text,
      existing.buttons_json,
      existing.link_preview
    );

  const created = db.prepare('SELECT * FROM templates WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json(formatTemplate(created));
});

// DELETE /api/templates/:id
router.delete('/:id', (req, res) => {
  const id = Number(req.params.id);
  const used = db.prepare('SELECT COUNT(*) AS cnt FROM campaigns WHERE template_id = ?').get(id).cnt;
  if (used > 0) {
    return res.status(409).json({
      error: `This template is used by ${used} campaign(s). Delete those campaigns first or duplicate this template instead.`,
    });
  }
  const info = db.prepare('DELETE FROM templates WHERE id = ?').run(id);
  if (info.changes === 0) return res.status(404).json({ error: 'Template not found' });
  res.json({ success: true });
});

module.exports = router;
