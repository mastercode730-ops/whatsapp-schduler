const XLSX = require('xlsx');
const { db, getAllSettings } = require('../db');

function normalizePhone(raw, defaultCountryCode = '91') {
  if (raw === null || raw === undefined) return null;
  let str = '';
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return null;
    str = Math.round(raw).toString();
  } else {
    str = String(raw).trim();
    // Handle scientific notation strings like "9.8137771E9"
    if (/^\d+(\.\d+)?[eE][+-]?\d+$/.test(str)) {
      const n = Number(str);
      if (Number.isFinite(n)) str = Math.round(n).toString();
    }
  }

  // Strip everything except digits and leading +
  const hasPlus = str.startsWith('+');
  const digits = str.replace(/\D/g, '');
  if (!digits || digits.length < 10 || digits.length > 15) {
    return null;
  }

  if (hasPlus) {
    return `+${digits}`;
  }
  if (digits.length === 10) {
    return `+${defaultCountryCode}${digits}`;
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return `+${defaultCountryCode}${digits.slice(1)}`;
  }
  if (digits.length === 12 && digits.startsWith(defaultCountryCode)) {
    return `+${digits}`;
  }
  return `+${digits}`;
}

function cleanStr(val) {
  if (val === null || val === undefined) return '';
  return String(val).trim();
}

/**
 * Inspects headers (array of raw header strings) and returns column index mapping.
 * Handles duplicate headers like "Designation" (col F = English, col G = local Hindi)
 * and duplicate "Zone/District/Assembly" (takes first occurrence).
 */
function detectColumnMapping(headers) {
  const map = {
    name: -1,
    phone: -1,
    zone: -1,
    district: -1,
    assembly: -1,
    body: -1,
    wing: -1,
    designation: -1,
    designation_local: -1,
    tags: -1,
    notes: -1,
  };

  headers.forEach((h, idx) => {
    const norm = cleanStr(h).toLowerCase();
    if (!norm) return;

    if (map.phone === -1 && (norm.includes('phone') || norm.includes('mobile') || norm.includes('whatsapp') || norm.includes('contact no') || norm === 'number' || norm === 'mob')) {
      map.phone = idx;
    } else if (map.name === -1 && (norm === 'name' || norm === 'full name' || norm === 'contact name' || norm === 'person')) {
      map.name = idx;
    } else if (map.zone === -1 && norm === 'zone') {
      map.zone = idx;
    } else if (map.district === -1 && norm === 'district') {
      map.district = idx;
    } else if (map.assembly === -1 && (norm === 'assembly' || norm === 'constituency')) {
      map.assembly = idx;
    } else if (map.body === -1 && norm === 'body') {
      map.body = idx;
    } else if (map.wing === -1 && (norm === 'wing' || norm === 'cell' || norm === 'department')) {
      map.wing = idx;
    } else if (norm === 'designation' || norm === 'role' || norm === 'post') {
      if (map.designation === -1) {
        map.designation = idx;
      } else if (map.designation_local === -1) {
        map.designation_local = idx;
      }
    } else if (map.tags === -1 && (norm === 'tags' || norm === 'tag' || norm === 'group')) {
      map.tags = idx;
    } else if (map.notes === -1 && (norm === 'notes' || norm === 'remarks')) {
      map.notes = idx;
    }
  });

  return map;
}

function readWorkbookRows(filePath, sheetName) {
  const wb = XLSX.readFile(filePath, { raw: true });
  const targetSheet = sheetName && wb.SheetNames.includes(sheetName)
    ? sheetName
    : wb.SheetNames[0];
  const ws = wb.Sheets[targetSheet];
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
  return {
    sheetNames: wb.SheetNames,
    activeSheet: targetSheet,
    rows,
  };
}

function previewExcelFile(filePath, sheetName) {
  const settings = getAllSettings();
  const defaultCC = settings.default_country_code || '91';
  const { sheetNames, activeSheet, rows } = readWorkbookRows(filePath, sheetName);

  if (!rows.length) {
    return { sheetNames, activeSheet, totalRows: 0, headers: [], mapping: {}, sample: [] };
  }

  const headers = rows[0].map((h) => cleanStr(h));
  const mapping = detectColumnMapping(headers);
  const dataRows = rows.slice(1);

  const sample = [];
  for (let i = 0; i < Math.min(dataRows.length, 15); i++) {
    const r = dataRows[i];
    const rawPhone = mapping.phone >= 0 ? r[mapping.phone] : '';
    const phone = normalizePhone(rawPhone, defaultCC);
    const designation = mapping.designation >= 0 ? cleanStr(r[mapping.designation]) : '';
    const name = mapping.name >= 0 ? cleanStr(r[mapping.name]) : '';
    sample.push({
      rowNumber: i + 2,
      name: name || designation || 'Contact',
      phone: phone || '',
      rawPhone: cleanStr(rawPhone),
      valid: Boolean(phone),
      zone: mapping.zone >= 0 ? cleanStr(r[mapping.zone]) : '',
      district: mapping.district >= 0 ? cleanStr(r[mapping.district]) : '',
      assembly: mapping.assembly >= 0 ? cleanStr(r[mapping.assembly]) : '',
      body: mapping.body >= 0 ? cleanStr(r[mapping.body]) : '',
      wing: mapping.wing >= 0 ? cleanStr(r[mapping.wing]) : '',
      designation,
      designation_local: mapping.designation_local >= 0 ? cleanStr(r[mapping.designation_local]) : '',
    });
  }

  return {
    sheetNames,
    activeSheet,
    totalRows: dataRows.length,
    headers,
    mapping,
    sample,
  };
}

function importExcelFile(filePath, options = {}) {
  const {
    sheetName,
    duplicateMode = 'skip', // 'skip' (smooth default) | 'update'
    customMapping = null,
    defaultTag = '',
  } = options;

  const settings = getAllSettings();
  const defaultCC = settings.default_country_code || '91';
  const { activeSheet, rows } = readWorkbookRows(filePath, sheetName);

  if (rows.length < 2) {
    return {
      sheet: activeSheet,
      totalRows: 0,
      inserted: 0,
      updated: 0,
      skippedBlankOrInvalid: 0,
      skippedDuplicate: 0,
    };
  }

  const headers = rows[0].map((h) => cleanStr(h));
  const mapping = customMapping || detectColumnMapping(headers);
  if (mapping.phone === undefined || mapping.phone < 0) {
    throw new Error('Could not detect a phone/mobile number column in the Excel sheet.');
  }

  const dataRows = rows.slice(1);
  let inserted = 0;
  let updated = 0;
  let skippedBlankOrInvalid = 0;
  let skippedDuplicate = 0;

  const findExisting = db.prepare('SELECT id FROM contacts WHERE phone = ?');
  const insertStmt = db.prepare(`
    INSERT INTO contacts (
      name, phone, raw_phone, zone, district, assembly, body, wing,
      designation, designation_local, tags, status, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)
  `);
  const updateStmt = db.prepare(`
    UPDATE contacts SET
      name = CASE WHEN ? != '' THEN ? ELSE name END,
      raw_phone = ?,
      zone = CASE WHEN ? != '' THEN ? ELSE zone END,
      district = CASE WHEN ? != '' THEN ? ELSE district END,
      assembly = CASE WHEN ? != '' THEN ? ELSE assembly END,
      body = CASE WHEN ? != '' THEN ? ELSE body END,
      wing = CASE WHEN ? != '' THEN ? ELSE wing END,
      designation = CASE WHEN ? != '' THEN ? ELSE designation END,
      designation_local = CASE WHEN ? != '' THEN ? ELSE designation_local END,
      tags = CASE WHEN ? != '' THEN ? ELSE tags END,
      updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    WHERE id = ?
  `);

  db.exec('BEGIN TRANSACTION');
  try {
    for (let i = 0; i < dataRows.length; i++) {
      const r = dataRows[i];
      if (!r || !r.length) {
        skippedBlankOrInvalid++;
        continue;
      }

      const rawPhone = r[mapping.phone];
      const phone = normalizePhone(rawPhone, defaultCC);
      if (!phone) {
        skippedBlankOrInvalid++;
        continue;
      }

      const zone = mapping.zone >= 0 ? cleanStr(r[mapping.zone]) : '';
      const district = mapping.district >= 0 ? cleanStr(r[mapping.district]) : '';
      const assembly = mapping.assembly >= 0 ? cleanStr(r[mapping.assembly]) : '';
      const body = mapping.body >= 0 ? cleanStr(r[mapping.body]) : '';
      const wing = mapping.wing >= 0 ? cleanStr(r[mapping.wing]) : '';
      const designation = mapping.designation >= 0 ? cleanStr(r[mapping.designation]) : '';
      const designationLocal = mapping.designation_local >= 0 ? cleanStr(r[mapping.designation_local]) : '';
      const explicitName = mapping.name >= 0 ? cleanStr(r[mapping.name]) : '';
      const name = explicitName || (designation ? `${designation}${district ? ` (${district})` : ''}` : `Contact ${phone.slice(-4)}`);
      const tags = (mapping.tags >= 0 ? cleanStr(r[mapping.tags]) : '') || defaultTag;
      const notes = mapping.notes >= 0 ? cleanStr(r[mapping.notes]) : '';

      const existing = findExisting.get(phone);
      if (existing) {
        if (duplicateMode === 'skip') {
          skippedDuplicate++;
        } else {
          updateStmt.run(
            name, name,
            cleanStr(rawPhone),
            zone, zone,
            district, district,
            assembly, assembly,
            body, body,
            wing, wing,
            designation, designation,
            designationLocal, designationLocal,
            tags, tags,
            existing.id
          );
          updated++;
        }
      } else {
        insertStmt.run(
          name,
          phone,
          cleanStr(rawPhone),
          zone,
          district,
          assembly,
          body,
          wing,
          designation,
          designationLocal,
          tags,
          notes
        );
        inserted++;
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return {
    sheet: activeSheet,
    totalRows: dataRows.length,
    inserted,
    updated,
    skippedBlankOrInvalid,
    skippedDuplicate,
  };
}

module.exports = {
  normalizePhone,
  detectColumnMapping,
  previewExcelFile,
  importExcelFile,
};
