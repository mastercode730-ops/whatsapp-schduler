const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const XLSX = require('xlsx');
const { db, getAllSettings, UPLOADS_DIR } = require('../db');
const {
  normalizePhone,
  previewExcelFile,
  importExcelFile,
} = require('../services/excelImporter');

const router = express.Router();
const WORKSPACE_ROOT = path.join(__dirname, '..', '..');

const excelUpload = multer({
  dest: path.join(UPLOADS_DIR, 'tmp'),
  limits: { fileSize: 25 * 1024 * 1024 }, // 25 MB
});

function buildFilterQuery(query) {
  const clauses = [];
  const params = [];

  if (query.search) {
    clauses.push('(name LIKE ? OR phone LIKE ? OR designation LIKE ? OR designation_local LIKE ? OR district LIKE ? OR assembly LIKE ? OR wing LIKE ? OR tags LIKE ?)');
    const like = `%${query.search.trim()}%`;
    params.push(like, like, like, like, like, like, like, like);
  }
  if (query.zone) {
    clauses.push('zone = ?');
    params.push(query.zone);
  }
  if (query.district) {
    clauses.push('district = ?');
    params.push(query.district);
  }
  if (query.assembly) {
    clauses.push('assembly = ?');
    params.push(query.assembly);
  }
  if (query.body) {
    clauses.push('body = ?');
    params.push(query.body);
  }
  if (query.wing) {
    clauses.push('wing = ?');
    params.push(query.wing);
  }
  if (query.status) {
    clauses.push('status = ?');
    params.push(query.status);
  }

  return {
    whereSql: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '',
    params,
  };
}

// GET /api/contacts
router.get('/', (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 25));
  const offset = (page - 1) * limit;

  const { whereSql, params } = buildFilterQuery(req.query);

  const allowedSort = ['id', 'name', 'phone', 'zone', 'district', 'assembly', 'wing', 'designation', 'created_at'];
  const sortBy = allowedSort.includes(req.query.sortBy) ? req.query.sortBy : 'id';
  const sortDir = req.query.sortDir === 'asc' ? 'ASC' : 'DESC';

  const total = db.prepare(`SELECT COUNT(*) AS cnt FROM contacts ${whereSql}`).get(...params).cnt;
  const items = db
    .prepare(`SELECT * FROM contacts ${whereSql} ORDER BY ${sortBy} ${sortDir} LIMIT ? OFFSET ?`)
    .all(...params, limit, offset);

  res.json({
    items,
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  });
});

// GET /api/contacts/facets
router.get('/facets', (req, res) => {
  const { zone, district } = req.query;

  const zones = db
    .prepare("SELECT DISTINCT zone FROM contacts WHERE zone != '' ORDER BY zone ASC")
    .all()
    .map((r) => r.zone);

  const districts = zone
    ? db
        .prepare("SELECT DISTINCT district FROM contacts WHERE zone = ? AND district != '' ORDER BY district ASC")
        .all(zone)
        .map((r) => r.district)
    : db
        .prepare("SELECT DISTINCT district FROM contacts WHERE district != '' ORDER BY district ASC")
        .all()
        .map((r) => r.district);

  const assemblies = district
    ? db
        .prepare("SELECT DISTINCT assembly FROM contacts WHERE district = ? AND assembly != '' ORDER BY assembly ASC")
        .all(district)
        .map((r) => r.assembly)
    : db
        .prepare("SELECT DISTINCT assembly FROM contacts WHERE assembly != '' ORDER BY assembly ASC")
        .all()
        .map((r) => r.assembly);

  const bodies = db
    .prepare("SELECT DISTINCT body FROM contacts WHERE body != '' ORDER BY body ASC")
    .all()
    .map((r) => r.body);

  const wings = db
    .prepare("SELECT DISTINCT wing FROM contacts WHERE wing != '' ORDER BY wing ASC")
    .all()
    .map((r) => r.wing);

  const counts = db
    .prepare(`
      SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active,
        SUM(CASE WHEN status = 'opted_out' THEN 1 ELSE 0 END) AS optedOut
      FROM contacts
    `)
    .get();

  res.json({
    zones,
    districts,
    assemblies,
    bodies,
    wings,
    counts: {
      total: counts.total || 0,
      active: counts.active || 0,
      optedOut: counts.optedOut || 0,
    },
  });
});

// GET /api/contacts/workspace-excel
router.get('/workspace-excel', (req, res) => {
  try {
    const entries = fs.readdirSync(WORKSPACE_ROOT);
    const excelFiles = entries
      .filter((f) => /\.(xlsx|xls|csv)$/i.test(f) && !f.startsWith('~$'))
      .map((f) => {
        const full = path.join(WORKSPACE_ROOT, f);
        const stat = fs.statSync(full);
        return { name: f, size: stat.size, modifiedAt: stat.mtime.toISOString() };
      });

    if (req.query.previewFile) {
      const safeName = path.basename(String(req.query.previewFile));
      const fullPath = path.join(WORKSPACE_ROOT, safeName);
      if (!fs.existsSync(fullPath)) {
        return res.status(404).json({ error: 'Workspace Excel file not found' });
      }
      const preview = previewExcelFile(fullPath, req.query.sheetName);
      return res.json({ files: excelFiles, preview });
    }

    res.json({ files: excelFiles });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/contacts/import-workspace-excel
router.post('/import-workspace-excel', (req, res) => {
  try {
    const { fileName, sheetName, duplicateMode, defaultTag } = req.body || {};
    if (!fileName) {
      return res.status(400).json({ error: 'fileName is required' });
    }
    const safeName = path.basename(String(fileName));
    const fullPath = path.join(WORKSPACE_ROOT, safeName);
    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ error: 'File not found in workspace' });
    }
    const summary = importExcelFile(fullPath, {
      sheetName,
      duplicateMode: duplicateMode || 'skip',
      defaultTag: defaultTag || '',
    });
    res.json({ success: true, summary });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// POST /api/contacts/import-preview
router.post('/import-preview', excelUpload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Please upload an Excel or CSV file' });
  }
  try {
    const preview = previewExcelFile(req.file.path, req.body?.sheetName);
    res.json(preview);
  } catch (err) {
    res.status(400).json({ error: err.message });
  } finally {
    fs.unlink(req.file.path, () => {});
  }
});

// POST /api/contacts/import
router.post('/import', excelUpload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Please upload an Excel or CSV file' });
  }
  try {
    const summary = importExcelFile(req.file.path, {
      sheetName: req.body?.sheetName,
      duplicateMode: req.body?.duplicateMode || 'skip',
      defaultTag: req.body?.defaultTag || '',
    });
    res.json({ success: true, summary });
  } catch (err) {
    res.status(400).json({ error: err.message });
  } finally {
    fs.unlink(req.file.path, () => {});
  }
});

// GET /api/contacts/export
router.get('/export', (req, res) => {
  const { whereSql, params } = buildFilterQuery(req.query);
  const rows = db
    .prepare(`
      SELECT name, phone, zone, district, assembly, body, wing, designation, designation_local, tags, status, notes
      FROM contacts ${whereSql} ORDER BY id ASC
    `)
    .all(...params);

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Contacts');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

  res.setHeader('Content-Disposition', 'attachment; filename="whatsapp-contacts.xlsx"');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buf);
});

// POST /api/contacts
router.post('/', (req, res) => {
  const settings = getAllSettings();
  const defaultCC = settings.default_country_code || '91';
  const body = req.body || {};

  const normalized = normalizePhone(body.phone, defaultCC);
  if (!normalized) {
    return res.status(400).json({ error: 'Please enter a valid 10-15 digit WhatsApp phone number.' });
  }

  // Smoothly skip if this phone number is already in the system
  const existing = db.prepare('SELECT * FROM contacts WHERE phone = ?').get(normalized);
  if (existing) {
    return res.status(200).json({
      ...existing,
      skipped: true,
      duplicate: true,
      message: `Phone number ${normalized} is already in your directory — smoothly skipped.`,
    });
  }

  try {
    const info = db
      .prepare(`
        INSERT INTO contacts (
          name, phone, raw_phone, zone, district, assembly, body, wing,
          designation, designation_local, tags, status, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        (body.name || '').trim() || `Contact ${normalized.slice(-4)}`,
        normalized,
        String(body.phone || '').trim(),
        (body.zone || '').trim(),
        (body.district || '').trim(),
        (body.assembly || '').trim(),
        (body.body || '').trim(),
        (body.wing || '').trim(),
        (body.designation || '').trim(),
        (body.designation_local || '').trim(),
        (body.tags || '').trim(),
        body.status === 'opted_out' ? 'opted_out' : 'active',
        (body.notes || '').trim()
      );

    const created = db.prepare('SELECT * FROM contacts WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json(created);
  } catch (err) {
    if (String(err.message).includes('UNIQUE')) {
      return res.status(409).json({ error: `Phone number ${normalized} already exists.` });
    }
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/contacts/:id
router.put('/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM contacts WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Contact not found' });
  }

  const settings = getAllSettings();
  const defaultCC = settings.default_country_code || '91';
  const body = req.body || {};

  const normalized = normalizePhone(body.phone ?? existing.phone, defaultCC);
  if (!normalized) {
    return res.status(400).json({ error: 'Invalid WhatsApp phone number.' });
  }

  try {
    db.prepare(`
      UPDATE contacts SET
        name = ?, phone = ?, raw_phone = ?, zone = ?, district = ?, assembly = ?,
        body = ?, wing = ?, designation = ?, designation_local = ?, tags = ?,
        status = ?, notes = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      WHERE id = ?
    `).run(
      (body.name ?? existing.name).trim(),
      normalized,
      String(body.phone ?? existing.raw_phone).trim(),
      (body.zone ?? existing.zone).trim(),
      (body.district ?? existing.district).trim(),
      (body.assembly ?? existing.assembly).trim(),
      (body.body ?? existing.body).trim(),
      (body.wing ?? existing.wing).trim(),
      (body.designation ?? existing.designation).trim(),
      (body.designation_local ?? existing.designation_local).trim(),
      (body.tags ?? existing.tags).trim(),
      body.status === 'opted_out' ? 'opted_out' : 'active',
      (body.notes ?? existing.notes).trim(),
      id
    );

    const updated = db.prepare('SELECT * FROM contacts WHERE id = ?').get(id);
    res.json(updated);
  } catch (err) {
    if (String(err.message).includes('UNIQUE')) {
      return res.status(409).json({ error: `Phone number ${normalized} already belongs to another contact.` });
    }
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/contacts/:id
router.delete('/:id', (req, res) => {
  const id = Number(req.params.id);
  const info = db.prepare('DELETE FROM contacts WHERE id = ?').run(id);
  if (info.changes === 0) {
    return res.status(404).json({ error: 'Contact not found' });
  }
  res.json({ success: true });
});

// POST /api/contacts/bulk-delete
router.post('/bulk-delete', (req, res) => {
  const { ids, deleteAll } = req.body || {};
  if (deleteAll === true) {
    const info = db.prepare('DELETE FROM contacts').run();
    return res.json({ deleted: info.changes });
  }
  const cleanIds = (Array.isArray(ids) ? ids : []).map(Number).filter((n) => Number.isInteger(n) && n > 0);
  if (!cleanIds.length) {
    return res.status(400).json({ error: 'No contact IDs provided' });
  }
  const placeholders = cleanIds.map(() => '?').join(',');
  const info = db.prepare(`DELETE FROM contacts WHERE id IN (${placeholders})`).run(...cleanIds);
  res.json({ deleted: info.changes });
});

module.exports = router;
