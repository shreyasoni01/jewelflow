import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';
import { getPoolConfig, query } from '../config/database.js';
import * as MastersModel from '../models/mastersModel.js';
import { logAudit } from '../services/accountingService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SCHEMA_SQL_PATH = path.resolve(__dirname, '../../database/schema.sql');
const EPHEMERAL_TABLES = new Set([
  'login_sessions',
  'customer_sessions',
  'password_reset_tokens',
  'customer_otp',
]);

function foldStandaloneIndexes(schemaSql) {
  const indexMap = new Map();
  const indexRe = /^CREATE\s+(UNIQUE\s+)?INDEX\s+`([^`]+)`\s+ON\s+`([^`]+)`\s*\(([^)]+)\);\s*$/gim;
  let out = schemaSql.replace(indexRe, (_full, uniq, idxName, tbl, cols) => {
    const key = String(tbl).toLowerCase();
    const list = indexMap.get(key) || [];
    list.push(`${uniq ? 'UNIQUE ' : ''}INDEX \`${idxName}\` (${String(cols).trim()})`);
    indexMap.set(key, list);
    return '';
  });
  for (const [tbl, clauses] of indexMap.entries()) {
    const tblRe = new RegExp(`(CREATE TABLE IF NOT EXISTS \\\`${tbl}\\\` \\([\\s\\S]*?)(\\n\\) ENGINE=InnoDB)`, 'i');
    out = out.replace(tblRe, (_m, body, closing) => {
      const uniqueClauses = clauses.filter((c) => {
        const nm = c.match(/`([^`]+)`/)?.[1];
        return nm ? !body.includes('`' + nm + '`') : true;
      });
      if (uniqueClauses.length === 0) return body + closing;
      return `${body.replace(/\s+$/, '')},\n  ${uniqueClauses.join(',\n  ')}${closing}`;
    });
  }
  return out;
}

function escapeMysqlLiteral(val, colType) {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : 'NULL';
  if (typeof val === 'boolean') return val ? '1' : '0';
  let s = val instanceof Date ? val.toISOString() : String(val);
  if ((colType === 'DATETIME' || colType === 'TIMESTAMP') && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(s)) {
    s = s.slice(0, 19).replace('T', ' ');
  }
  if (colType === 'DATE' && /^\d{4}-\d{2}-\d{2}T/.test(s)) {
    s = s.slice(0, 10);
  }
  return (
    "'" +
    s
      .replace(/\\/g, '\\\\')
      .replace(/\0/g, '\\0')
      .replace(/'/g, "\\'")
      .replace(/\r/g, '\\r')
      .replace(/\n/g, '\\n') +
    "'"
  );
}

export async function getAll(_req, res) {
  res.json(await MastersModel.getAllMasters());
}

export async function createCategory(req, res) {
  const { code, name, hsn_code, default_making_type, default_making_value } = req.body || {};
  if (!code || !name) {
    res.status(400).json({ error: 'Category code and name are required' });
    return;
  }
  const result = await MastersModel.createCategory({ code, name, hsn_code, default_making_type, default_making_value });
  if (result?.conflict) {
    res.status(409).json({ error: 'Category code or name already exists' });
    return;
  }
  await logAudit({
    userId: req.user?.id,
    userName: req.user?.fullName || 'Staff',
    module: 'Masters',
    action: 'CREATE_CATEGORY',
    referenceType: 'Category',
    referenceId: String(result.id),
    newValue: req.body,
  });
  res.status(201).json(result);
}

export async function createBranch(req, res) {
  const { code, name, city, state, phone } = req.body || {};
  if (!code || !name) {
    res.status(400).json({ error: 'Branch code and name are required' });
    return;
  }
  const result = await MastersModel.createBranch({ code, name, city, state, phone });
  if (result?.conflict) {
    res.status(409).json({ error: 'Branch code already exists' });
    return;
  }
  res.status(201).json(result);
}

export async function createTax(req, res) {
  const { name, tax_type, hsn_code, cgst_rate, sgst_rate, igst_rate, cess_rate, effective_from } = req.body || {};
  if (!name || !hsn_code) {
    res.status(400).json({ error: 'Tax name and HSN code are required' });
    return;
  }
  res.status(201).json(await MastersModel.createTax({ name, tax_type, hsn_code, cgst_rate, sgst_rate, igst_rate, cess_rate, effective_from }));
}

export async function updateTax(req, res) {
  const id = Number(req.params.id);
  const updated = await MastersModel.updateTax(id, req.body || {});
  if (!updated) {
    res.status(404).json({ error: 'Tax configuration not found' });
    return;
  }
  await logAudit({
    userId: req.user?.id,
    userName: req.user?.fullName || 'Manager',
    module: 'Masters',
    action: 'UPDATE_TAX',
    referenceType: 'TaxConfig',
    referenceId: id,
    newValue: req.body,
  });
  res.json(updated);
}

export async function createStone(req, res) {
  const { code, name, shape, color, grade, unit, default_rate } = req.body || {};
  if (!code || !name) {
    res.status(400).json({ error: 'Stone code and name are required' });
    return;
  }
  res.status(201).json(await MastersModel.createStone({ code, name, shape, color, grade, unit, default_rate }));
}

export async function createBrand(req, res) {
  const { code, name, origin_city, description } = req.body || {};
  if (!code || !name) {
    res.status(400).json({ error: 'Brand code and name are required' });
    return;
  }
  const result = await MastersModel.createBrand({ code, name, origin_city, description });
  if (result?.conflict) {
    res.status(409).json({ error: 'Brand code already exists' });
    return;
  }
  res.status(201).json(result);
}

export async function createDesign(req, res) {
  const { code, name, category_id, collection_name, artisan_style } = req.body || {};
  if (!code || !name) {
    res.status(400).json({ error: 'Design code and name are required' });
    return;
  }
  const result = await MastersModel.createDesign({ code, name, category_id, collection_name, artisan_style });
  if (result?.conflict) {
    res.status(409).json({ error: 'Design code already exists' });
    return;
  }
  res.status(201).json(result);
}

export async function createUnit(req, res) {
  const { code, name, symbol, description, conversion_factor } = req.body || {};
  if (!code || !name || !symbol) {
    res.status(400).json({ error: 'Unit code, name, and symbol are required' });
    return;
  }
  const result = await MastersModel.createUnit({ code, name, symbol, description, conversion_factor });
  if (result?.conflict) {
    res.status(409).json({ error: 'Unit code already exists' });
    return;
  }
  res.status(201).json(result);
}

export async function createHsn(req, res) {
  const { hsn_code, description, default_cgst_rate, default_sgst_rate, default_igst_rate } = req.body || {};
  if (!hsn_code || !description) {
    res.status(400).json({ error: 'HSN code and description are required' });
    return;
  }
  const result = await MastersModel.createHsn({ hsn_code, description, default_cgst_rate, default_sgst_rate, default_igst_rate });
  if (result?.conflict) {
    res.status(409).json({ error: 'HSN code already exists' });
    return;
  }
  res.status(201).json(result);
}

export async function createWarehouseLocation(req, res) {
  const { warehouse_id, code, name, rack_no, tray_no, security_zone } = req.body || {};
  if (!warehouse_id || !code || !name) {
    res.status(400).json({ error: 'Warehouse, location code, and name are required' });
    return;
  }
  const result = await MastersModel.createWarehouseLocation({ warehouse_id, code, name, rack_no, tray_no, security_zone });
  if (result?.conflict) {
    res.status(409).json({ error: 'Location code already exists' });
    return;
  }
  res.status(201).json(result);
}

export async function updateNumbering(req, res) {
  const id = Number(req.params.id);
  const updated = await MastersModel.updateNumberingSequence(id, req.body || {});
  if (!updated) {
    res.status(404).json({ error: 'Numbering sequence not found' });
    return;
  }
  res.json(updated);
}

export async function toggleActive(req, res) {
  const result = await MastersModel.toggleGenericMaster(req.params.table, Number(req.params.id));
  if (result?.invalid) {
    res.status(400).json({ error: 'Invalid master table' });
    return;
  }
  if (!result) {
    res.status(404).json({ error: 'Record not found' });
    return;
  }
  res.json(result);
}

export async function updateBranch(req, res) {
  const id = Number(req.params.id);
  const updated = await MastersModel.updateBranch(id, req.body || {});
  if (!updated) {
    res.status(404).json({ error: 'Branch not found' });
    return;
  }
  await logAudit({
    userId: req.user?.id,
    userName: req.user?.fullName || 'Manager',
    module: 'Masters',
    action: 'UPDATE_BRANCH',
    referenceType: 'Branch',
    referenceId: id,
    newValue: req.body,
  });
  res.json(updated);
}

export async function createUser(req, res) {
  const { fullName, username, email, phone, branchId, roleId, password } = req.body || {};
  if (!fullName || !username || !email || !branchId || !roleId || !password) {
    res.status(400).json({ error: 'Full name, username, email, branch, role, and password are required' });
    return;
  }
  if (String(password).length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters' });
    return;
  }
  const passwordHash = bcrypt.hashSync(String(password), 10);
  const result = await MastersModel.createStaffUser({
    fullName: String(fullName).trim(),
    username: String(username).trim(),
    email: String(email).trim(),
    phone,
    branchId,
    roleId,
    passwordHash,
  });
  if (result?.conflict) {
    res.status(409).json({ error: 'Username or email already exists' });
    return;
  }
  await logAudit({
    userId: req.user?.id,
    userName: req.user?.fullName || 'Owner',
    module: 'Security',
    action: 'CREATE_USER',
    referenceType: 'User',
    referenceId: String(result.id),
    newValue: { username, email, branchId, roleId },
  });
  res.status(201).json(result);
}

export async function updateUser(req, res) {
  const id = Number(req.params.id);
  const { fullName, phone, branchId, roleId, isActive, newPassword } = req.body || {};
  const newPasswordHash = newPassword && String(newPassword).length >= 6 ? bcrypt.hashSync(String(newPassword), 10) : null;
  const updated = await MastersModel.updateStaffUser(id, { fullName, phone, branchId, roleId, isActive, newPasswordHash });
  if (!updated) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  await logAudit({
    userId: req.user?.id,
    userName: req.user?.fullName || 'Owner',
    module: 'Security',
    action: 'UPDATE_USER',
    referenceType: 'User',
    referenceId: id,
    newValue: { branchId, roleId, isActive, passwordReset: Boolean(newPasswordHash) },
  });
  res.json(updated);
}

export async function updateRole(req, res) {
  const id = Number(req.params.id);
  const { permissions } = req.body || {};
  if (!Array.isArray(permissions)) {
    res.status(400).json({ error: 'Permissions array is required' });
    return;
  }
  const result = await MastersModel.updateRolePermissions(id, permissions);
  if (!result) {
    res.status(404).json({ error: 'Role not found' });
    return;
  }
  await logAudit({
    userId: req.user?.id,
    userName: req.user?.fullName || 'Owner',
    module: 'Security',
    action: 'UPDATE_ROLE_PERMS',
    referenceType: 'Role',
    referenceId: result.existing.code,
    oldValue: JSON.parse(result.existing.permissions_json || '[]'),
    newValue: permissions,
  });
  res.json(result.updated);
}

export async function getSettings(_req, res) {
  res.json(await MastersModel.getSettings());
}

export async function saveSettings(req, res) {
  const { company, settings } = req.body || {};
  const result = await MastersModel.saveSettings({
    company,
    settings,
    actor: req.user?.fullName || 'Admin',
    userId: req.user?.id,
    ipAddress: req.ip,
  });
  res.json(result);
}

export async function exportBackup(req, res) {
  if (req.user?.roleCode !== 'OWNER') {
    res.status(403).json({ error: 'Only the Owner / Managing Director can export a full database backup snapshot.' });
    return;
  }
  const snapshot = await MastersModel.exportBackupSnapshot(req.user?.fullName || 'Admin');
  await logAudit({
    userId: req.user?.id,
    userName: req.user?.fullName || 'Admin',
    module: 'Settings',
    action: 'EXPORT_BACKUP',
    referenceType: 'Database',
    referenceId: 'SNAPSHOT',
  });
  res.json(snapshot);
}

export async function exportSqlBackup(req, res) {
  if (req.user?.roleCode !== 'OWNER') {
    res.status(403).json({ error: 'Only the Owner / Managing Director can export the full SQL database.' });
    return;
  }
  if (!fs.existsSync(SCHEMA_SQL_PATH)) {
    res.status(404).json({ error: 'Database schema template not found.' });
    return;
  }

  const safeDb = String(getPoolConfig().database || 'newjewel').replace(/[^a-zA-Z0-9_]/g, '') || 'newjewel';
  const rawSchema = fs.readFileSync(SCHEMA_SQL_PATH, 'utf8');
  const foldedSchema = foldStandaloneIndexes(rawSchema);

  const schemaCols = new Map();
  const orderedTables = [];
  for (const m of foldedSchema.matchAll(/CREATE TABLE IF NOT EXISTS `([a-zA-Z0-9_]+)` \(([\s\S]*?)\n\) ENGINE=InnoDB/gi)) {
    const tbl = m[1];
    const colMap = new Map();
    for (const line of m[2].split('\n')) {
      const cm = line.match(/^\s*`?([a-zA-Z0-9_]+)`?\s+([A-Z]+)/);
      if (cm && !['PRIMARY', 'UNIQUE', 'INDEX', 'KEY', 'FOREIGN', 'CONSTRAINT', 'CHECK', 'FULLTEXT'].includes(cm[1].toUpperCase())) {
        colMap.set(cm[1].toLowerCase(), cm[2].toUpperCase());
      }
    }
    schemaCols.set(tbl.toLowerCase(), colMap);
    orderedTables.push(tbl);
  }

  const dataBlocks = [];
  let rowCount = 0;
  for (const tbl of orderedTables) {
    const low = tbl.toLowerCase();
    if (EPHEMERAL_TABLES.has(low)) continue;
    const colMap = schemaCols.get(low);
    let rows = [];
    try {
      rows = await query(`SELECT * FROM \`${tbl}\``);
    } catch {
      continue;
    }
    if (!Array.isArray(rows) || rows.length === 0) continue;

    const cols = Object.keys(rows[0]).filter((c) => colMap.has(c.toLowerCase()));
    if (cols.length === 0) continue;
    dataBlocks.push(`-- Table: ${tbl} (${rows.length} row${rows.length === 1 ? '' : 's'})`);
    const colList = cols.map((c) => '`' + c + '`').join(', ');
    for (const r of rows) {
      const valList = cols.map((c) => escapeMysqlLiteral(r[c], colMap.get(c.toLowerCase()) || 'TEXT')).join(', ');
      dataBlocks.push(`INSERT IGNORE INTO \`${tbl}\` (${colList}) VALUES (${valList});`);
      rowCount += 1;
    }
    dataBlocks.push('');
  }

  const cleanSchemaBody = foldedSchema
    .replace(/^-- ={10,}[\s\S]*?USE\s+`?[a-zA-Z0-9_]+`?;\s*/i, '')
    .replace(/\nSET FOREIGN_KEY_CHECKS\s*=\s*1;\s*$/i, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const generatedAt = new Date().toISOString();
  const sql = `-- =============================================================================
-- JEWELFLOW ERP — FRESH XAMPP (MariaDB) & MySQL 8 DATABASE EXPORT (exported.sql)
-- Generated: ${generatedAt}
-- Database: ${safeDb} | Tables: ${orderedTables.length} | Rows: ${rowCount}
-- Engine: InnoDB | Charset: utf8mb4_unicode_ci
-- Safe & non-destructive: CREATE TABLE IF NOT EXISTS + inline indexes + INSERT IGNORE
-- =============================================================================

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
SET time_zone = "+05:30";
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE DATABASE IF NOT EXISTS \`${safeDb}\`
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
USE \`${safeDb}\`;

${cleanSchemaBody}

-- -----------------------------------------------------------------------------
-- LIVE DATABASE ROWS (${rowCount} rows exported; ephemeral session/OTP tables excluded)
-- -----------------------------------------------------------------------------

${dataBlocks.join('\n')}
SET FOREIGN_KEY_CHECKS = 1;
`;

  await logAudit({
    userId: req.user?.id,
    userName: req.user?.fullName || 'Owner',
    module: 'Settings',
    action: 'EXPORT_SQL_BACKUP',
    referenceType: 'Database',
    referenceId: `${safeDb} (${orderedTables.length} tables, ${rowCount} rows)`,
  });

  res.setHeader('Cache-Control', 'no-store');
  if (req.query.download === '1') {
    res.setHeader('Content-Type', 'application/sql; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="exported.sql"');
    res.send(sql);
    return;
  }
  res.json({
    filename: 'exported.sql',
    database: safeDb,
    generatedAt,
    tableCount: orderedTables.length,
    rowCount,
    sql,
  });
}

export async function downloadProjectZip(req, res) {
  if (req.user?.roleCode !== 'OWNER') {
    res.status(403).json({ error: 'Only the Owner / Managing Director can download the project archive.' });
    return;
  }
  const candidates = [
    path.resolve(process.cwd(), 'JewelFlow_ERP_Final_Complete.zip'),
    path.resolve(process.cwd(), '../JewelFlow_ERP_Final_Complete.zip'),
    path.resolve(process.cwd(), 'frontend/public/downloads/JewelFlow-ERP-Bansi-Jewellers.zip'),
    path.resolve(process.cwd(), '../frontend/public/downloads/JewelFlow-ERP-Bansi-Jewellers.zip'),
  ];
  const zipPath = candidates.find((p) => fs.existsSync(p));
  if (!zipPath) {
    res.status(404).json({ error: 'Project ZIP archive is not generated yet.' });
    return;
  }
  await logAudit({
    userId: req.user?.id,
    userName: req.user?.fullName || 'Owner',
    module: 'Settings',
    action: 'DOWNLOAD_PROJECT_ZIP',
    referenceType: 'Archive',
    referenceId: 'JewelFlow-ERP-Bansi-Jewellers.zip',
  });
  res.download(zipPath, 'JewelFlow-ERP-Bansi-Jewellers.zip');
}

export async function updateCategory(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid category ID' });
    return;
  }
  const result = await MastersModel.updateCategory(id, req.body || {});
  if (!result) {
    res.status(404).json({ error: 'Category not found' });
    return;
  }
  if (result.conflict) {
    res.status(409).json({ error: 'Another category already uses that code or name' });
    return;
  }
  res.json(result);
}

export async function listDropdowns(req, res) {
  const groupKey = req.query.groupKey ? String(req.query.groupKey).trim() : null;
  const includeInactive = req.query.includeInactive !== '0';
  const options = await MastersModel.listDropdownOptions({ groupKey, includeInactive });
  res.json({ options });
}

export async function createDropdown(req, res) {
  const result = await MastersModel.createDropdownOption(req.body || {}, req.user);
  if (result?.validationError) {
    res.status(400).json({ error: result.validationError });
    return;
  }
  if (result?.conflict) {
    res.status(409).json({ error: result.conflict });
    return;
  }
  res.status(201).json(result);
}

export async function reorderDropdowns(req, res) {
  const { groupKey, orderedIds } = req.body || {};
  if (!groupKey || !Array.isArray(orderedIds) || orderedIds.length === 0) {
    res.status(400).json({ error: 'groupKey and orderedIds array are required' });
    return;
  }
  const options = await MastersModel.reorderDropdownOptions(groupKey, orderedIds);
  res.json({ options });
}

export async function toggleDropdown(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid dropdown option ID' });
    return;
  }
  const updated = await MastersModel.toggleDropdownOption(id);
  if (!updated) {
    res.status(404).json({ error: 'Dropdown option not found' });
    return;
  }
  res.json(updated);
}

export async function updateDropdown(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid dropdown option ID' });
    return;
  }
  const result = await MastersModel.updateDropdownOption(id, req.body || {}, req.user);
  if (!result) {
    res.status(404).json({ error: 'Dropdown option not found' });
    return;
  }
  if (result.validationError) {
    res.status(400).json({ error: result.validationError });
    return;
  }
  if (result.conflict) {
    res.status(409).json({ error: result.conflict });
    return;
  }
  res.json(result);
}

export async function deleteDropdown(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid dropdown option ID' });
    return;
  }
  const result = await MastersModel.deleteDropdownOption(id, req.user);
  if (!result) {
    res.status(404).json({ error: 'Dropdown option not found' });
    return;
  }
  if (result.conflict) {
    res.status(409).json({ error: result.conflict, usageCount: result.usageCount });
    return;
  }
  res.json(result);
}

export async function getDemoDataStatus(req, res) {
  if (req.user?.roleCode !== 'OWNER') {
    res.status(403).json({ error: 'Only the Owner / Managing Director can inspect demo sample data status.' });
    return;
  }
  res.json(await MastersModel.getDemoDataStatus());
}

export async function clearDemoData(req, res) {
  if (req.user?.roleCode !== 'OWNER') {
    res.status(403).json({ error: 'Only the Owner / Managing Director can clear demo sample records.' });
    return;
  }
  const { confirmText, resetSeededOpeningBalances = true } = req.body || {};
  if (String(confirmText || '').trim().toUpperCase() !== 'CLEAR DEMO DATA') {
    res.status(400).json({ error: 'Type exact confirmation phrase "CLEAR DEMO DATA" to proceed.' });
    return;
  }
  res.json(await MastersModel.clearSafeDemoData({ resetSeededOpeningBalances }, req.user));
}
