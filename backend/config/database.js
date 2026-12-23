import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_ROOT = path.resolve(__dirname, '..');
const ENV_PATH = path.join(BACKEND_ROOT, '.env');
const DATABASE_DIR = path.resolve(BACKEND_ROOT, '../database');

if (fs.existsSync(ENV_PATH)) {
  dotenv.config({ path: ENV_PATH });
} else {
  dotenv.config();
}

export function sanitizeDbIdentifier(name, fallback = 'newjewel') {
  const cleaned = String(name || fallback).replace(/`/g, '').trim();
  return cleaned || fallback;
}

export function getPoolConfig() {
  return {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD ?? '',
    database: sanitizeDbIdentifier(process.env.DB_NAME || 'newjewel'),
    waitForConnections: true,
    connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 15),
    queueLimit: 0,
    charset: 'utf8mb4',
    decimalNumbers: true,
    dateStrings: true,
    timezone: '+05:30',
  };
}

let pool = mysql.createPool(getPoolConfig());

/**
 * Allows replacing the pool instance (e.g., for isolated integration test harnesses).
 */
export function setPool(customPool) {
  pool = customPool;
}

export function getPool() {
  return pool;
}

export function rebuildPool() {
  pool = mysql.createPool(getPoolConfig());
  return pool;
}

export function sanitizeSqlParams(params = []) {
  if (!Array.isArray(params)) return params;
  return params.map((value) => {
    if (value === undefined) return null;
    if (typeof value === 'number' && !Number.isFinite(value)) return null;
    return value;
  });
}

export async function query(sql, params = [], executor = pool) {
  const [rows] = await executor.execute(sql, sanitizeSqlParams(params));
  return rows;
}

export async function queryOne(sql, params = [], executor = pool) {
  const rows = await query(sql, params, executor);
  return Array.isArray(rows) ? rows[0] ?? null : null;
}

export async function execute(sql, params = [], executor = pool) {
  const [result] = await executor.execute(sql, sanitizeSqlParams(params));
  return result;
}

/**
 * Runs an atomic MySQL transaction on a dedicated connection from the pool.
 */
export async function withTransaction(callback) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await callback(conn);
    await conn.commit();
    return result;
  } catch (err) {
    try {
      await conn.rollback();
    } catch {
      // ignore rollback errors after original failure
    }
    throw err;
  } finally {
    conn.release();
  }
}

export async function testConnection() {
  const row = await queryOne('SELECT 1 AS ok');
  return Boolean(row && Number(row.ok) === 1);
}

/**
 * Splits a SQL script into individual statements while respecting quoted strings,
 * backtick identifiers, and SQL comments.
 */
export function splitSqlStatements(sqlText) {
  const statements = [];
  let current = '';
  let inSingle = false;
  let inDouble = false;
  let inBacktick = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < sqlText.length; i += 1) {
    const ch = sqlText[i];
    const next = sqlText[i + 1] || '';

    if (inLineComment) {
      if (ch === '\n') {
        inLineComment = false;
        current += ch;
      }
      continue;
    }

    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i += 1;
      }
      continue;
    }

    if (!inSingle && !inDouble && !inBacktick) {
      if (ch === '-' && next === '-') {
        const afterDash = sqlText[i + 2] || '';
        if (!afterDash || /\s/.test(afterDash)) {
          inLineComment = true;
          i += 1;
          continue;
        }
      }
      if (ch === '#') {
        inLineComment = true;
        continue;
      }
      if (ch === '/' && next === '*') {
        inBlockComment = true;
        i += 1;
        continue;
      }
    }

    if (ch === "'" && !inDouble && !inBacktick) {
      if (inSingle && sqlText[i - 1] !== '\\') {
        if (next === "'") {
          current += "''";
          i += 1;
          continue;
        }
        inSingle = false;
      } else if (!inSingle) {
        inSingle = true;
      }
      current += ch;
      continue;
    }

    if (ch === '"' && !inSingle && !inBacktick) {
      if (inDouble && sqlText[i - 1] !== '\\') {
        inDouble = false;
      } else if (!inDouble) {
        inDouble = true;
      }
      current += ch;
      continue;
    }

    if (ch === '`' && !inSingle && !inDouble) {
      inBacktick = !inBacktick;
      current += ch;
      continue;
    }

    if (ch === ';' && !inSingle && !inDouble && !inBacktick) {
      const trimmed = current.trim();
      if (trimmed) statements.push(trimmed);
      current = '';
      continue;
    }

    current += ch;
  }

  const tail = current.trim();
  if (tail) statements.push(tail);
  return statements;
}

function splitTopLevelCommas(body) {
  const parts = [];
  let current = '';
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  let inBacktick = false;

  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i];
    if (ch === "'" && !inDouble && !inBacktick && body[i - 1] !== '\\') inSingle = !inSingle;
    else if (ch === '"' && !inSingle && !inBacktick && body[i - 1] !== '\\') inDouble = !inDouble;
    else if (ch === '`' && !inSingle && !inDouble) inBacktick = !inBacktick;
    else if (!inSingle && !inDouble && !inBacktick) {
      if (ch === '(') depth += 1;
      else if (ch === ')' && depth > 0) depth -= 1;
      else if (ch === ',' && depth === 0) {
        if (current.trim()) parts.push(current.trim());
        current = '';
        continue;
      }
    }
    current += ch;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

async function tableExists(conn, dbName, tableName) {
  const execFn = typeof conn.execute === 'function' ? conn.execute.bind(conn) : conn.query.bind(conn);
  const [rows] = await execFn(
    `SELECT COUNT(*) AS cnt
     FROM information_schema.tables
     WHERE table_schema = ? AND table_name = ?`,
    [dbName, tableName]
  );
  return Number(rows?.[0]?.cnt || 0) > 0;
}

async function columnExists(conn, dbName, tableName, columnName) {
  const execFn = typeof conn.execute === 'function' ? conn.execute.bind(conn) : conn.query.bind(conn);
  const [rows] = await execFn(
    `SELECT COUNT(*) AS cnt
     FROM information_schema.columns
     WHERE table_schema = ? AND table_name = ? AND column_name = ?`,
    [dbName, tableName, columnName]
  );
  return Number(rows?.[0]?.cnt || 0) > 0;
}

async function indexExists(conn, dbName, tableName, indexName) {
  const execFn = typeof conn.execute === 'function' ? conn.execute.bind(conn) : conn.query.bind(conn);
  const [rows] = await execFn(
    `SELECT COUNT(*) AS cnt
     FROM information_schema.statistics
     WHERE table_schema = ? AND table_name = ? AND index_name = ?`,
    [dbName, tableName, indexName]
  );
  return Number(rows?.[0]?.cnt || 0) > 0;
}

async function executeAlterTableIdempotently(conn, stmt, dbName) {
  const match = stmt.match(/^ALTER\s+TABLE\s+`?([A-Za-z0-9_]+)`?\s+([\s\S]+)$/i);
  if (!match) {
    await conn.query(stmt);
    return;
  }

  const tableName = match[1];
  const clauses = splitTopLevelCommas(match[2]);
  const safeClauses = [];

  for (const clause of clauses) {
    // Check index / constraint clauses BEFORE ADD COLUMN so keywords like INDEX/KEY/UNIQUE are never misread as column names
    const addUniqueIdxMatch = clause.match(
      /^ADD\s+UNIQUE\s+(?:INDEX|KEY)\s+(?:IF\s+NOT\s+EXISTS\s+)?`?([A-Za-z0-9_]+)`?\s+([\s\S]+)$/i
    );
    if (addUniqueIdxMatch) {
      const idxName = addUniqueIdxMatch[1];
      const idxDef = addUniqueIdxMatch[2];
      const exists = await indexExists(conn, dbName, tableName, idxName);
      if (!exists) {
        safeClauses.push(`ADD UNIQUE INDEX \`${idxName}\` ${idxDef}`);
      }
      continue;
    }

    const addIdxMatch = clause.match(
      /^ADD\s+(?:INDEX|KEY)\s+(?:IF\s+NOT\s+EXISTS\s+)?`?([A-Za-z0-9_]+)`?\s+([\s\S]+)$/i
    );
    if (addIdxMatch) {
      const idxName = addIdxMatch[1];
      const idxDef = addIdxMatch[2];
      const exists = await indexExists(conn, dbName, tableName, idxName);
      if (!exists) {
        safeClauses.push(`ADD INDEX \`${idxName}\` ${idxDef}`);
      }
      continue;
    }

    if (/^ADD\s+(?:CONSTRAINT|PRIMARY\s+KEY|FOREIGN\s+KEY|FULLTEXT|SPATIAL|UNIQUE\b)\b/i.test(clause)) {
      safeClauses.push(clause);
      continue;
    }

    const addColMatch = clause.match(
      /^ADD\s+(?:COLUMN\s+)?(?:IF\s+NOT\s+EXISTS\s+)?`?([A-Za-z0-9_]+)`?\s+([\s\S]+)$/i
    );
    if (
      addColMatch &&
      !/^(?:INDEX|KEY|UNIQUE|CONSTRAINT|PRIMARY|FOREIGN|FULLTEXT|SPATIAL|PARTITION)$/i.test(addColMatch[1])
    ) {
      const colName = addColMatch[1];
      let definition = addColMatch[2];
      const exists = await columnExists(conn, dbName, tableName, colName);
      if (!exists) {
        const afterMatch = definition.match(/\s+AFTER\s+`?([A-Za-z0-9_]+)`?\s*$/i);
        if (afterMatch) {
          const afterExists = await columnExists(conn, dbName, tableName, afterMatch[1]);
          if (!afterExists) {
            definition = definition.replace(/\s+AFTER\s+`?[A-Za-z0-9_]+`?\s*$/i, '').trim();
          }
        }
        safeClauses.push(`ADD COLUMN \`${colName}\` ${definition}`);
      }
      continue;
    }

    safeClauses.push(clause);
  }

  if (safeClauses.length > 0) {
    await conn.query(`ALTER TABLE \`${tableName}\` ${safeClauses.join(', ')}`);
  }
}

export async function applySqlScriptSafely(conn, sqlText, dbName, options = {}) {
  const { skipMigrationSelfInsert = false } = options;
  const statements = splitSqlStatements(sqlText);
  for (const rawStmt of statements) {
    const stmt = rawStmt.trim();
    if (!stmt) continue;

    // Skip hardcoded database selection/creation so configured DB_NAME is always respected
    if (/^CREATE\s+DATABASE\b/i.test(stmt) || /^USE\b/i.test(stmt)) {
      continue;
    }

    // When invoked by the migration runner, only the runner writes to schema_migrations AFTER all statements succeed
    if (skipMigrationSelfInsert && /^INSERT\s+(?:IGNORE\s+)?INTO\s+`?schema_migrations`?\b/i.test(stmt)) {
      continue;
    }

    // Check index existence before CREATE INDEX to remain idempotent on existing tables
    const idxMatch = stmt.match(
      /^CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?:IF\s+NOT\s+EXISTS\s+)?`?([A-Za-z0-9_]+)`?\s+ON\s+`?([A-Za-z0-9_]+)`?\s+[\s\S]+$/i
    );
    if (idxMatch) {
      const [, idxName, tableName] = idxMatch;
      const exists = await indexExists(conn, dbName, tableName, idxName);
      if (!exists) {
        await conn.query(stmt.replace(/\bIF\s+NOT\s+EXISTS\s+/i, ''));
      }
      continue;
    }

    if (/^ALTER\s+TABLE\b/i.test(stmt)) {
      await executeAlterTableIdempotently(conn, stmt, dbName);
      continue;
    }

    await conn.query(stmt);
  }
}

const CUSTOMER_ORDER_HISTORY_DDL = `CREATE TABLE IF NOT EXISTS \`customer_order_history\` (
  \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`order_id\` BIGINT UNSIGNED NOT NULL,
  \`action_type\` VARCHAR(40) NOT NULL DEFAULT 'EDIT',
  \`summary\` TEXT NOT NULL,
  \`old_value_json\` LONGTEXT NULL,
  \`new_value_json\` LONGTEXT NULL,
  \`changed_by\` VARCHAR(120) NULL,
  \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  KEY \`idx_coh_order\` (\`order_id\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`;

const CUSTOMER_VAULT_ITEMS_DDL = `CREATE TABLE IF NOT EXISTS \`customer_vault_items\` (
  \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`vault_code\` VARCHAR(48) NOT NULL,
  \`customer_id\` BIGINT UNSIGNED NOT NULL,
  \`item_name\` VARCHAR(255) NOT NULL,
  \`category_name\` VARCHAR(120) NULL,
  \`metal_name\` VARCHAR(60) NOT NULL DEFAULT 'Gold',
  \`purity_name\` VARCHAR(40) NOT NULL DEFAULT '22K',
  \`huid\` VARCHAR(48) NULL,
  \`size\` VARCHAR(64) NULL,
  \`gross_weight\` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  \`net_weight\` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  \`stone_weight\` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  \`photo_url\` VARCHAR(255) NULL,
  \`purchase_invoice_id\` BIGINT UNSIGNED NULL,
  \`purchase_invoice_no\` VARCHAR(64) NULL,
  \`purchase_date\` VARCHAR(20) NULL,
  \`purchase_value\` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  \`ownership_status\` VARCHAR(40) NOT NULL DEFAULT 'In Customer Vault',
  \`source_type\` VARCHAR(40) NOT NULL DEFAULT 'Showroom Purchase',
  \`source_order_id\` BIGINT UNSIGNED NULL,
  \`source_ornament_id\` BIGINT UNSIGNED NULL,
  \`notes\` TEXT NULL,
  \`is_demo\` TINYINT(1) NOT NULL DEFAULT 0,
  \`created_by\` VARCHAR(120) NULL,
  \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  UNIQUE KEY \`uq_cvi_code\` (\`vault_code\`),
  KEY \`idx_cvi_customer\` (\`customer_id\`),
  KEY \`idx_cvi_huid\` (\`huid\`),
  KEY \`idx_cvi_invoice_no\` (\`purchase_invoice_no\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`;

const CUSTOMER_VAULT_TRANSACTIONS_DDL = `CREATE TABLE IF NOT EXISTS \`customer_vault_transactions\` (
  \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`vault_item_id\` BIGINT UNSIGNED NOT NULL,
  \`customer_id\` BIGINT UNSIGNED NOT NULL,
  \`event_type\` VARCHAR(48) NOT NULL,
  \`event_date\` VARCHAR(20) NOT NULL,
  \`reference_no\` VARCHAR(120) NULL,
  \`amount\` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  \`notes\` TEXT NULL,
  \`created_by\` VARCHAR(120) NULL,
  \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  KEY \`idx_cvt_item\` (\`vault_item_id\`),
  KEY \`idx_cvt_customer\` (\`customer_id\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`;

async function runStatement(executor, sql) {
  if (typeof executor.query === 'function') {
    return executor.query(sql);
  }
  return executor.execute(sql);
}

export async function ensureCriticalSchemaObjects(connOrExecutor, dbName = getPoolConfig().database, logger = console) {
  const repaired = [];
  const criticalColumns = [
    ['customers', 'aadhaar', 'VARCHAR(12) NULL'],
    ['customers', 'is_demo', 'TINYINT(1) NOT NULL DEFAULT 0'],
    ['ornaments', 'size', 'VARCHAR(64) NULL'],
    ['ornaments', 'making_per_gm', 'DECIMAL(14,4) NOT NULL DEFAULT 0'],
    ['ornaments', 'remarks', 'TEXT NULL'],
    ['ornaments', 'is_demo', 'TINYINT(1) NOT NULL DEFAULT 0'],
    ['ornaments', 'is_archived', 'TINYINT(1) NOT NULL DEFAULT 0'],
    ['ornaments', 'archived_at', 'DATETIME NULL'],
    ['ornaments', 'archived_by', 'VARCHAR(120) NULL'],
    ['ornaments', 'qr_token', 'VARCHAR(32) NULL'],
    ['sales_invoice_items', 'hsn_code', "VARCHAR(191) DEFAULT '7113'"],
    ['sales_invoice_items', 'size', 'VARCHAR(64) NULL'],
    ['sales_invoice_items', 'making_per_gm', 'DECIMAL(14,4) NOT NULL DEFAULT 0'],
    ['non_stock_orders', 'hsn_code', "VARCHAR(32) NOT NULL DEFAULT '7113'"],
    ['non_stock_orders', 'size', 'VARCHAR(64) NULL'],
    ['non_stock_orders', 'metal_amount', 'DECIMAL(14,4) NOT NULL DEFAULT 0'],
    ['non_stock_orders', 'making_per_gm', 'DECIMAL(14,4) NOT NULL DEFAULT 0'],
    ['non_stock_orders', 'hallmark_charge', 'DECIMAL(14,4) NOT NULL DEFAULT 0'],
    ['non_stock_orders', 'other_charges', 'DECIMAL(14,4) NOT NULL DEFAULT 0'],
    ['non_stock_orders', 'gst_rate', 'DECIMAL(6,2) NOT NULL DEFAULT 3'],
    ['quotation_items', 'size', 'VARCHAR(64) NULL'],
    ['quotation_items', 'making_per_gm', 'DECIMAL(14,4) NOT NULL DEFAULT 0'],
    ['ornament_images', 'sort_order', 'BIGINT UNSIGNED DEFAULT 1'],
    ['customer_saving_accounts', 'is_demo', 'TINYINT(1) NOT NULL DEFAULT 0'],
    ['customer_interactions', 'follow_up_time', 'VARCHAR(32) NULL'],
    ['customer_interactions', 'is_private', 'TINYINT(1) NOT NULL DEFAULT 1'],
    ['customer_interactions', 'updated_by', 'VARCHAR(120) NULL'],
    ['customer_interactions', 'updated_at', 'DATETIME NULL'],
    ['customer_vault_items', 'size', 'VARCHAR(64) NULL'],
    ['customer_jewellery_orders', 'size', 'VARCHAR(64) NULL'],
    ['customer_jewellery_orders', 'making_per_gm', 'DECIMAL(14,2) NOT NULL DEFAULT 0.00'],
    ['customer_jewellery_orders', 'photo_url', 'VARCHAR(255) NULL'],
    ['customer_jewellery_orders', 'wastage_percent', 'DECIMAL(6,2) NOT NULL DEFAULT 0.00'],
    ['customer_jewellery_orders', 'wastage_charge', 'DECIMAL(14,2) NOT NULL DEFAULT 0.00'],
    ['customer_jewellery_orders', 'karigar_id', 'BIGINT UNSIGNED NULL'],
    ['customer_jewellery_orders', 'karigar_job_id', 'BIGINT UNSIGNED NULL'],
    ['customer_jewellery_orders', 'linked_ornament_id', 'BIGINT UNSIGNED NULL'],
    ['customer_jewellery_orders', 'is_demo', 'TINYINT(1) NOT NULL DEFAULT 0'],
  ];

  for (const [tbl, col, def] of criticalColumns) {
    if (await tableExists(connOrExecutor, dbName, tbl)) {
      if (!(await columnExists(connOrExecutor, dbName, tbl, col))) {
        await runStatement(connOrExecutor, `ALTER TABLE \`${tbl}\` ADD COLUMN \`${col}\` ${def}`);
        repaired.push(`${tbl}.${col}`);
      }
    }
  }

  for (const [tbl, ddl] of [
    ['customer_order_history', CUSTOMER_ORDER_HISTORY_DDL],
    ['customer_vault_items', CUSTOMER_VAULT_ITEMS_DDL],
    ['customer_vault_transactions', CUSTOMER_VAULT_TRANSACTIONS_DDL],
  ]) {
    const hadTable = await tableExists(connOrExecutor, dbName, tbl);
    await runStatement(connOrExecutor, ddl);
    if (!hadTable) {
      repaired.push(tbl);
    }
  }

  // Safely backfill customer_jewellery into customer_vault_items only when vault is still empty
  const hasCustomerJewellery = await tableExists(connOrExecutor, dbName, 'customer_jewellery');
  if (hasCustomerJewellery) {
    const execFn = typeof connOrExecutor.execute === 'function' ? connOrExecutor.execute.bind(connOrExecutor) : connOrExecutor.query.bind(connOrExecutor);
    const [countRows] = await execFn('SELECT COUNT(*) AS cnt FROM `customer_vault_items`');
    if (Number(countRows?.[0]?.cnt || 0) === 0) {
      const hasSize = await columnExists(connOrExecutor, dbName, 'ornaments', 'size');
      const hasSortOrder = await columnExists(connOrExecutor, dbName, 'ornament_images', 'sort_order');
      const sizeExpr = hasSize ? 'o.`size`' : 'NULL';
      const orderByImg = hasSortOrder ? 'oi.`is_primary` DESC, oi.`sort_order` ASC' : 'oi.`is_primary` DESC, oi.`id` ASC';
      await runStatement(
        connOrExecutor,
        `INSERT IGNORE INTO \`customer_vault_items\` (
          \`vault_code\`, \`customer_id\`, \`item_name\`, \`category_name\`, \`metal_name\`, \`purity_name\`, \`huid\`, \`size\`,
          \`gross_weight\`, \`net_weight\`, \`stone_weight\`, \`photo_url\`, \`purchase_invoice_id\`, \`purchase_invoice_no\`,
          \`purchase_date\`, \`purchase_value\`, \`ownership_status\`, \`source_type\`, \`source_ornament_id\`, \`notes\`,
          \`is_demo\`, \`created_by\`
        )
        SELECT
          CONCAT('CV-2026-', LPAD(cj.\`id\`, 4, '0')),
          cj.\`customer_id\`,
          COALESCE(o.\`name\`, 'Jewellery Item'),
          COALESCE(c.\`name\`, 'Ornament'),
          COALESCE(m.\`name\`, 'Gold'),
          COALESCE(p.\`code\`, '22K'),
          o.\`huid\`,
          ${sizeExpr},
          COALESCE(o.\`gross_weight\`, 0),
          COALESCE(o.\`net_weight\`, 0),
          COALESCE(o.\`stone_weight\`, 0),
          (SELECT oi.\`file_path\` FROM \`ornament_images\` oi WHERE oi.\`ornament_id\` = o.\`id\` ORDER BY ${orderByImg} LIMIT 1),
          cj.\`invoice_id\`,
          si.\`invoice_no\`,
          cj.\`acquired_date\`,
          COALESCE(cj.\`purchase_value\`, 0),
          CASE WHEN cj.\`status\` = 'Owned' THEN 'In Customer Vault' ELSE COALESCE(cj.\`status\`, 'In Customer Vault') END,
          'Showroom Purchase',
          cj.\`ornament_id\`,
          CASE WHEN cj.\`certificate_no\` IS NOT NULL THEN CONCAT('Certificate: ', cj.\`certificate_no\`) ELSE NULL END,
          0,
          'System'
        FROM \`customer_jewellery\` cj
        JOIN \`ornaments\` o ON o.\`id\` = cj.\`ornament_id\`
        LEFT JOIN \`categories\` c ON c.\`id\` = o.\`category_id\`
        LEFT JOIN \`metals\` m ON m.\`id\` = o.\`metal_id\`
        LEFT JOIN \`purities\` p ON p.\`id\` = o.\`purity_id\`
        LEFT JOIN \`sales_invoices\` si ON si.\`id\` = cj.\`invoice_id\``
      );
      await runStatement(
        connOrExecutor,
        `INSERT INTO \`customer_vault_transactions\` (
          \`vault_item_id\`, \`customer_id\`, \`event_type\`, \`event_date\`, \`reference_no\`, \`amount\`, \`notes\`, \`created_by\`
        )
        SELECT
          cvi.\`id\`,
          cvi.\`customer_id\`,
          'Purchase',
          COALESCE(cvi.\`purchase_date\`, CURDATE()),
          COALESCE(cvi.\`purchase_invoice_no\`, cvi.\`vault_code\`),
          cvi.\`purchase_value\`,
          CONCAT('Acquired via showroom purchase (', COALESCE(cvi.\`purchase_invoice_no\`, cvi.\`vault_code\`), ')'),
          'System'
        FROM \`customer_vault_items\` cvi
        WHERE NOT EXISTS (
          SELECT 1 FROM \`customer_vault_transactions\` cvt WHERE cvt.\`vault_item_id\` = cvi.\`id\`
        )`
      );
    }
  }

  if (repaired.length > 0) {
    logger?.log?.(`[JewelFlow DB] Auto-initialized schema objects in "${dbName}": ${repaired.join(', ')}`);
  }
  return repaired;
}

let schemaInitPending = false;
let schemaInitFatalError = null;
let schemaPendingPromise = null;
let vaultHealPromise = null;

export function markSchemaInitPending(flag = true) {
  schemaInitPending = Boolean(flag);
  if (flag) schemaInitFatalError = null;
}

export function setSchemaFatalError(err) {
  schemaInitFatalError = err || null;
  if (err) schemaInitPending = false;
}

export function getSchemaFatalError() {
  return schemaInitFatalError;
}

export function isSchemaInitPending() {
  return schemaInitPending;
}

export function resetSchemaReadyStateForTests() {
  schemaInitPending = false;
  schemaInitFatalError = null;
  schemaPendingPromise = null;
  vaultHealPromise = null;
}

function isTransientDbConnectionError(err) {
  const code = err && typeof err === 'object' ? err.code : '';
  return ['ECONNREFUSED', 'ETIMEDOUT', 'ENOTFOUND', 'ECONNRESET', 'EHOSTUNREACH', 'PROTOCOL_CONNECTION_LOST'].includes(code);
}

export async function ensureVaultTablesReady(executor = pool, logger = console) {
  if (vaultHealPromise) {
    return vaultHealPromise;
  }
  const dbName = getPoolConfig().database;
  vaultHealPromise = (async () => {
    try {
      return await ensureCriticalSchemaObjects(executor, dbName, logger);
    } finally {
      vaultHealPromise = null;
    }
  })();
  return vaultHealPromise;
}

/**
 * Safely ensures the target MySQL database, schema tables, indexes, relationships,
 * and pending SQL migrations exist without dropping, resetting, or deleting user data.
 */
export async function ensureDatabaseAndSchema({
  runMigrations = true,
  logger = console,
  connectionFactory = null,
} = {}) {
  const cfg = getPoolConfig();
  const dbName = cfg.database;
  const createConn = connectionFactory || ((opts) => mysql.createConnection(opts));

  const conn = await createConn({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    multipleStatements: true,
    charset: 'utf8mb4',
  });

  const lockName = `jewelflow_mig_${dbName}`.slice(0, 64);
  let lockAcquired = false;

  try {
    // Prevent concurrent migration execution across multiple server instances
    try {
      const [lockRows] = await conn.execute('SELECT GET_LOCK(?, 30) AS acquired', [lockName]);
      if (Array.isArray(lockRows) && lockRows.length > 0 && Number(lockRows[0]?.acquired) === 0) {
        throw new Error(`Could not acquire migration lock "${lockName}" within 30s — another server instance is running migrations.`);
      }
      lockAcquired = Array.isArray(lockRows) && lockRows.length > 0 && Number(lockRows[0]?.acquired) === 1;
    } catch (lockErr) {
      if (String(lockErr?.message || '').includes('Could not acquire migration lock')) {
        throw lockErr;
      }
      // Minimal test doubles without GET_LOCK continue safely
    }

    const [existingDbRows] = await conn.execute(
      `SELECT SCHEMA_NAME FROM information_schema.schemata WHERE SCHEMA_NAME = ?`,
      [dbName]
    );
    const createdDatabase = !Array.isArray(existingDbRows) || existingDbRows.length === 0;

    await conn.query(
      `CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
    );
    await conn.query(`USE \`${dbName}\`;`);

    // Ensure schema_migrations table matches database/schema.sql definition
    await conn.query(
      `CREATE TABLE IF NOT EXISTS \`schema_migrations\` (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        version VARCHAR(64) NOT NULL UNIQUE,
        name VARCHAR(191) NOT NULL UNIQUE,
        checksum VARCHAR(64) NOT NULL,
        applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`
    );

    const [coreTableRows] = await conn.execute(
      `SELECT COUNT(*) AS cnt
       FROM information_schema.tables
       WHERE table_schema = ? AND table_name = 'companies'`,
      [dbName]
    );
    const hasCoreSchema = Number(coreTableRows?.[0]?.cnt || 0) > 0;

    let schemaApplied = false;
    const schemaFile = path.join(DATABASE_DIR, 'schema.sql');
    if (!hasCoreSchema && fs.existsSync(schemaFile)) {
      logger?.log?.(`[JewelFlow DB] Initializing schema in "${dbName}" from database/schema.sql...`);
      const schemaSql = fs.readFileSync(schemaFile, 'utf8');
      await applySqlScriptSafely(conn, schemaSql, dbName);
      schemaApplied = true;
    }

    const appliedMigrations = [];
    if (runMigrations) {
      const migrationsDir = path.join(DATABASE_DIR, 'migrations');
      if (fs.existsSync(migrationsDir)) {
        const files = fs
          .readdirSync(migrationsDir)
          .filter((f) => f.endsWith('.sql'))
          .sort();

        // Fail fast if duplicate migration versions exist on disk
        const seenVersions = new Map();
        for (const file of files) {
          const baseName = file.replace(/\.sql$/i, '');
          const version = baseName.split('_')[0] || baseName;
          if (seenVersions.has(version)) {
            throw new Error(
              `Duplicate migration version "${version}" detected: "${seenVersions.get(version)}" and "${file}". Fix migration numbering before startup.`
            );
          }
          seenVersions.set(version, file);
        }

        const [appliedRows] = await conn.query('SELECT version, name FROM `schema_migrations`');
        const appliedVersions = new Set((appliedRows || []).map((r) => String(r.version)));
        const appliedNames = new Set((appliedRows || []).map((r) => String(r.name)));

        for (const file of files) {
          const baseName = file.replace(/\.sql$/i, '');
          const version = baseName.split('_')[0] || baseName;

          if (appliedVersions.has(version) || appliedNames.has(baseName) || appliedNames.has(file)) {
            continue;
          }

          const sqlText = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
          const checksum = crypto.createHash('sha256').update(sqlText).digest('hex').slice(0, 16);

          // If schema.sql already created the 001 tables cleanly, record 001 without redundant replay
          if (version === '001' && (schemaApplied || hasCoreSchema)) {
            await conn.execute(
              'INSERT IGNORE INTO `schema_migrations` (`version`, `name`, `checksum`) VALUES (?, ?, ?)',
              [version, baseName, checksum]
            );
            appliedVersions.add(version);
            appliedNames.add(baseName);
            appliedMigrations.push(file);
            continue;
          }

          logger?.log?.(`[JewelFlow DB] Applying migration ${file} on "${dbName}"...`);
          try {
            // Note: MySQL auto-commits DDL statements, so schema_migrations is recorded ONLY after
            // every statement in the script succeeds, wrapped in a transaction when supported.
            await applySqlScriptSafely(conn, sqlText, dbName, { skipMigrationSelfInsert: true });

            const canTx = typeof conn.beginTransaction === 'function' && typeof conn.commit === 'function';
            if (canTx) await conn.beginTransaction();
            try {
              await conn.execute(
                'INSERT IGNORE INTO `schema_migrations` (`version`, `name`, `checksum`) VALUES (?, ?, ?)',
                [version, baseName, checksum]
              );
              if (canTx) await conn.commit();
            } catch (recErr) {
              if (canTx && typeof conn.rollback === 'function') {
                await conn.rollback().catch(() => {});
              }
              throw recErr;
            }

            appliedVersions.add(version);
            appliedNames.add(baseName);
            appliedMigrations.push(file);
          } catch (migErr) {
            const detail = migErr instanceof Error ? migErr.message : String(migErr);
            throw new Error(`Migration "${file}" failed on "${dbName}": ${detail}`);
          }
        }
      }
    }

    // Verify additive tables/columns (including Customer Vault, Archive, and QR columns) even on older DBs
    await ensureCriticalSchemaObjects(conn, dbName, logger);
    schemaInitPending = false;
    schemaInitFatalError = null;

    return {
      database: dbName,
      createdDatabase,
      schemaApplied,
      appliedMigrations,
    };
  } catch (err) {
    if (!isTransientDbConnectionError(err)) {
      schemaInitFatalError = err;
      schemaInitPending = false;
    }
    throw err;
  } finally {
    if (lockAcquired) {
      await conn.execute('SELECT RELEASE_LOCK(?)', [lockName]).catch(() => {});
    }
    await conn.end();
  }
}

export async function ensureSchemaReadyIfPending({ logger = console, connectionFactory = null } = {}) {
  if (schemaInitFatalError) {
    throw schemaInitFatalError;
  }
  if (!schemaInitPending) return false;
  if (schemaPendingPromise) return schemaPendingPromise;
  schemaPendingPromise = (async () => {
    try {
      await ensureDatabaseAndSchema({ runMigrations: true, logger, connectionFactory });
      await ensureBootstrapReferenceData(pool, logger);
      await ensureVaultTablesReady(pool, logger);
      schemaInitPending = false;
      schemaInitFatalError = null;
      return true;
    } catch (err) {
      if (!isTransientDbConnectionError(err)) {
        schemaInitFatalError = err;
        schemaInitPending = false;
      }
      throw err;
    } finally {
      schemaPendingPromise = null;
    }
  })();
  return schemaPendingPromise;
}

/**
 * Populates essential non-credential structural & accounting reference rows idempotently
 * (never inserts users, customers, or demo passwords). Safe to run on every startup or setup.
 */
export async function ensureBootstrapReferenceData(executor = pool, logger = console) {
  const exec = async (sql, params = []) => {
    if (typeof executor.execute === 'function') {
      return executor.execute(sql, params);
    }
    return executor.query(sql, params);
  };

  const countRows = async (tableName) => {
    const [rows] = await exec(`SELECT COUNT(*) AS cnt FROM \`${tableName}\``);
    return Number(rows?.[0]?.cnt || 0);
  };

  if ((await countRows('companies')) === 0) {
    logger?.log?.('[JewelFlow DB] Bootstrapping default showroom organization & master reference data...');
    await exec(
      `INSERT IGNORE INTO \`companies\` (\`id\`, \`name\`, \`legal_name\`, \`gstin\`, \`pan\`, \`hm_license_no\`, \`phone\`, \`email\`, \`address\`)
       VALUES (1, 'Bansi Jewellers', 'Bansi Jewellers', '24ARPG6854G1ZD', 'ARPG6854G', '799027908', '+91 97120 50447, +91 98252 43727', 'bansijewellers4@gmail.com', 'Old Chandi Bazar, Jamnagar 3610001')`
    );
  }

  if ((await countRows('branches')) === 0) {
    await exec(
      `INSERT IGNORE INTO \`branches\` (\`id\`, \`company_id\`, \`code\`, \`name\`, \`city\`, \`state\`, \`phone\`, \`is_main\`, \`is_active\`)
       VALUES (1, 1, 'JMN-MAIN', 'Jamnagar Showroom', 'Jamnagar', 'Gujarat', '+91 97120 50447', 1, 1)`
    );
  }

  if ((await countRows('warehouses')) === 0) {
    await exec(
      `INSERT IGNORE INTO \`warehouses\` (\`id\`, \`branch_id\`, \`code\`, \`name\`, \`location_type\`, \`is_active\`)
       VALUES (1, 1, 'WH-JMN-01', 'Jamnagar Main Vault', 'High Security Vault', 1)`
    );
  }

  if ((await countRows('roles')) === 0) {
    await exec(
      `INSERT IGNORE INTO \`roles\` (\`id\`, \`code\`, \`name\`, \`description\`, \`permissions_json\`) VALUES
        (1, 'OWNER', 'Owner / Managing Director', 'Full ERP access including approvals, rates, accounting, and profit analysis', '["view","create","update","delete","approve","print","export"]'),
        (2, 'BRANCH_MGR', 'Branch Manager', 'Branch operations, inventory transfers, rate updates, and discount approvals', '["view","create","update","approve","print","export"]'),
        (3, 'SALES_EXEC', 'Sales Executive', 'POS billing, quotations, customer lookup, and repair intake', '["view","create","print"]'),
        (4, 'ACCOUNTANT', 'Chartered Accountant', 'Double-entry ledger, GST registers, trial balance, and expense audit', '["view","create","update","print","export"]')`
    );
  }

  if ((await countRows('permissions')) === 0) {
    await exec(
      `INSERT IGNORE INTO \`permissions\` (\`id\`, \`code\`, \`name\`, \`module\`, \`description\`, \`is_active\`) VALUES
        (1, 'view', 'View Records', 'Core', 'Read access across assigned ERP modules', 1),
        (2, 'create', 'Create Records', 'Core', 'Create new transactions and master entries', 1),
        (3, 'update', 'Update Records', 'Core', 'Modify existing records and statuses', 1),
        (4, 'delete', 'Delete / Deactivate', 'Core', 'Deactivate master data or cancel drafts', 1),
        (5, 'approve', 'Approve Workflows', 'Security', 'Approve rates, audits, discounts, and cancellations', 1),
        (6, 'print', 'Print Documents', 'Core', 'Print GST tax invoices and QR certificates', 1),
        (7, 'export', 'Export Data', 'Reports', 'Export CSV, Excel, and backup snapshots', 1)`
    );
    await exec(
      `INSERT IGNORE INTO \`role_permissions\` (\`role_id\`, \`permission_id\`) VALUES
        (1,1),(1,2),(1,3),(1,4),(1,5),(1,6),(1,7),
        (2,1),(2,2),(2,3),(2,5),(2,6),(2,7),
        (3,1),(3,2),(3,6),
        (4,1),(4,2),(4,3),(4,6),(4,7)`
    );
  }

  if ((await countRows('metals')) === 0) {
    await exec(
      `INSERT IGNORE INTO \`metals\` (\`id\`, \`code\`, \`name\`, \`unit\`, \`is_active\`) VALUES
        (1, 'AU', 'Gold', 'gm', 1),
        (2, 'AG', 'Silver', 'gm', 1),
        (3, 'PT', 'Platinum', 'gm', 1)`
    );
    await exec(
      `INSERT IGNORE INTO \`metal_master\` (\`id\`, \`code\`, \`name\`, \`unit\`, \`description\`, \`is_active\`) VALUES
        (1, 'AU', 'Gold', 'gm', 'Gold Bullion & Ornament Metal', 1),
        (2, 'AG', 'Silver', 'gm', 'Silver Bullion & Ornament Metal', 1),
        (3, 'PT', 'Platinum', 'gm', 'Platinum Bullion & Ornament Metal', 1)`
    );
  }

  if ((await countRows('purities')) === 0) {
    await exec(
      `INSERT IGNORE INTO \`purities\` (\`id\`, \`metal_id\`, \`code\`, \`name\`, \`fineness\`, \`is_active\`) VALUES
        (1, 1, '24K', '24K Fine Gold (999)', 0.999, 1),
        (2, 1, '22K', '22K BIS Hallmarked (916)', 0.916, 1),
        (3, 1, '18K', '18K Diamond Grade (750)', 0.750, 1),
        (4, 1, '14K', '14K Contemporary (585)', 0.585, 1),
        (5, 2, '999S', '999 Fine Silver', 0.999, 1),
        (6, 2, '925S', '925 Sterling Silver', 0.925, 1),
        (7, 3, '950PT', '950 Platinum', 0.950, 1),
        (8, 2, '900S', 'Silver 900 (Coin Silver)', 0.900, 1)`
    );
    await exec(
      `INSERT IGNORE INTO \`purity_master\` (\`id\`, \`metal_id\`, \`code\`, \`name\`, \`fineness\`, \`karat_label\`, \`is_active\`) VALUES
        (1, 1, '24K', '24K Fine Gold (999)', 0.999, '24K', 1),
        (2, 1, '22K', '22K BIS Hallmarked (916)', 0.916, '22K', 1),
        (3, 1, '18K', '18K Diamond Grade (750)', 0.750, '18K', 1),
        (4, 1, '14K', '14K Contemporary (585)', 0.585, '14K', 1),
        (5, 2, '999S', '999 Fine Silver', 0.999, '999S', 1),
        (6, 2, '925S', '925 Sterling Silver', 0.925, '925S', 1),
        (7, 3, '950PT', '950 Platinum', 0.950, '950PT', 1),
        (8, 2, '900S', 'Silver 900 (Coin Silver)', 0.900, '900S', 1)`
    );
  }

  if ((await countRows('categories')) === 0) {
    await exec(
      `INSERT IGNORE INTO \`categories\` (\`id\`, \`code\`, \`name\`, \`hsn_code\`, \`default_making_type\`, \`default_making_value\`, \`is_active\`) VALUES
        (1, 'NCK', 'Necklaces & Chokers', '7113', 'per_gram', 850, 1),
        (2, 'RNG', 'Rings & Solitaires', '7113', 'per_gram', 950, 1),
        (3, 'BNG', 'Bangles & Kadas', '7113', 'per_gram', 720, 1),
        (4, 'ERG', 'Earrings & Jhumkas', '7113', 'per_gram', 680, 1),
        (5, 'BLN', 'Bullion Coins & Bars', '7108', 'flat', 250, 1)`
    );
    await exec(
      `INSERT IGNORE INTO \`category_master\` (\`id\`, \`code\`, \`name\`, \`hsn_code\`, \`default_making_type\`, \`default_making_value\`, \`is_active\`) VALUES
        (1, 'NCK', 'Necklaces & Chokers', '7113', 'per_gram', 850, 1),
        (2, 'RNG', 'Rings & Solitaires', '7113', 'per_gram', 950, 1),
        (3, 'BNG', 'Bangles & Kadas', '7113', 'per_gram', 720, 1),
        (4, 'ERG', 'Earrings & Jhumkas', '7113', 'per_gram', 680, 1),
        (5, 'BLN', 'Bullion Coins & Bars', '7108', 'flat', 250, 1)`
    );
  }

  if ((await countRows('stones')) === 0) {
    await exec(
      `INSERT IGNORE INTO \`stones\` (\`id\`, \`code\`, \`name\`, \`shape\`, \`color\`, \`grade\`, \`unit\`, \`default_rate\`, \`is_active\`) VALUES
        (1, 'STN-DIA', 'Natural Diamond', 'Round Brilliant', 'E-F', 'VVS1', 'ct', 68000, 1),
        (2, 'STN-EMR', 'Emerald', 'Oval Cabochon', 'Vivid Green', 'AAA', 'ct', 14500, 1),
        (3, 'STN-RBY', 'Ruby', 'Cushion', 'Pigeon Blood', 'AAA', 'ct', 18000, 1),
        (4, 'STN-PRL', 'Freshwater Pearl', 'Drop', 'Ivory Lustre', 'AA+', 'ct', 1200, 1)`
    );
    await exec(
      `INSERT IGNORE INTO \`stone_master\` (\`id\`, \`code\`, \`name\`, \`shape\`, \`color\`, \`grade\`, \`unit\`, \`default_rate\`, \`is_active\`) VALUES
        (1, 'STN-DIA', 'Natural Diamond', 'Round Brilliant', 'E-F', 'VVS1', 'ct', 68000, 1),
        (2, 'STN-EMR', 'Emerald', 'Oval Cabochon', 'Vivid Green', 'AAA', 'ct', 14500, 1),
        (3, 'STN-RBY', 'Ruby', 'Cushion', 'Pigeon Blood', 'AAA', 'ct', 18000, 1),
        (4, 'STN-PRL', 'Freshwater Pearl', 'Drop', 'Ivory Lustre', 'AA+', 'ct', 1200, 1)`
    );
  }

  if ((await countRows('hsn_master')) === 0) {
    await exec(
      `INSERT IGNORE INTO \`hsn_master\` (\`id\`, \`hsn_code\`, \`description\`, \`default_cgst_rate\`, \`default_sgst_rate\`, \`default_igst_rate\`, \`is_active\`) VALUES
        (1, '7113', 'Articles of jewellery & parts thereof, of precious metal', 1.5, 1.5, 3, 1),
        (2, '7108', 'Gold bullion bars, coins & unwrought forms', 1.5, 1.5, 3, 1),
        (3, '7102', 'Cut & polished loose diamonds', 0.75, 0.75, 1.5, 1),
        (4, '9987', 'Jewellery repair, polishing & customization services', 9, 9, 18, 1)`
    );
  }

  if ((await countRows('unit_master')) === 0) {
    await exec(
      `INSERT IGNORE INTO \`unit_master\` (\`id\`, \`code\`, \`name\`, \`symbol\`, \`description\`, \`conversion_factor\`, \`is_active\`) VALUES
        (1, 'GM', 'Grams', 'g', 'Standard metric weight for precious metals', 1, 1),
        (2, 'CT', 'Carats', 'ct', 'Gemstone & diamond weight (1 ct = 0.200 gm)', 0.2, 1),
        (3, 'KG', 'Kilograms', 'kg', 'Bulk silver & refinery bullion', 1000, 1),
        (4, 'PCS', 'Pieces', 'pcs', 'Unit piece count for finished ornaments', 1, 1)`
    );
  }

  if ((await countRows('tax_configs')) === 0) {
    await exec(
      `INSERT IGNORE INTO \`tax_configs\` (\`id\`, \`name\`, \`tax_type\`, \`hsn_code\`, \`cgst_rate\`, \`sgst_rate\`, \`igst_rate\`, \`cess_rate\`, \`effective_from\`, \`is_active\`) VALUES
        (1, 'GST 3% Jewellery', 'GST', '7113', 1.5, 1.5, 3, 0, '2020-04-01', 1),
        (2, 'GST 5% Job Work & Repair', 'GST', '9988', 2.5, 2.5, 5, 0, '2020-04-01', 1)`
    );
  }

  if ((await countRows('payment_modes')) === 0) {
    await exec(
      `INSERT IGNORE INTO \`payment_modes\` (\`id\`, \`code\`, \`name\`, \`account_code\`, \`is_active\`) VALUES
        (1, 'CASH', 'Cash Counter', '1001', 1),
        (2, 'UPI', 'UPI / QR Instant', '1002', 1),
        (3, 'CARD', 'Credit / Debit Card', '1002', 1),
        (4, 'BANK', 'NEFT / RTGS / Bank', '1002', 1),
        (5, 'ADVANCE', 'Customer Advance', '2002', 1),
        (6, 'CREDIT', 'Customer Credit A/C', '1006', 1)`
    );
  }

  if ((await countRows('expense_categories')) === 0) {
    await exec(
      `INSERT IGNORE INTO \`expense_categories\` (\`id\`, \`code\`, \`name\`, \`account_code\`, \`is_active\`) VALUES
        (1, 'RENT', 'Showroom Rent', '5002', 1),
        (2, 'SALARY', 'Staff Salaries', '5001', 1),
        (3, 'ELEC', 'Electricity & Security', '5003', 1),
        (4, 'ADVT', 'Marketing & Exhibitions', '5004', 1),
        (5, 'HLMK', 'Hallmarking Charges', '5005', 1),
        (6, 'BANK', 'Card & Bank Charges', '5005', 1)`
    );
  }

  if ((await countRows('calculation_configs')) === 0) {
    await exec(
      `INSERT IGNORE INTO \`calculation_configs\` (\`id\`, \`name\`, \`method_code\`, \`description\`, \`making_rate_per_gm\`, \`making_percent\`, \`wastage_percent\`, \`hallmark_charge\`, \`is_default\`) VALUES
        (1, 'Method A — Component Detailed', 'METHOD_A', 'Gold Value + Making Charge + Wastage + Stone Value + Hallmark + Other Charges', 850, 12, 2.5, 45, 1),
        (2, 'Method B — Per Gram Making', 'METHOD_B', '(Net Weight × Metal Rate) + (Net Weight × Making/gm) + Stone Value + Other Charges', 950, 0, 0, 45, 0),
        (3, 'Method C — Percentage Making & Wastage', 'METHOD_C', 'Gold Value + Making % + Wastage % + Stone Value', 0, 14, 3, 45, 0)`
    );
  }

  if ((await countRows('account_groups')) === 0) {
    await exec(
      `INSERT IGNORE INTO \`account_groups\` (\`id\`, \`code\`, \`name\`, \`nature\`, \`display_order\`) VALUES
        (1, 'AST', 'Assets', 'Asset', 1),
        (2, 'LIA', 'Liabilities', 'Liability', 2),
        (3, 'EQT', 'Equity & Capital', 'Equity', 3),
        (4, 'INC', 'Income & Revenue', 'Income', 4),
        (5, 'EXP', 'Operating Expenses & COGS', 'Expense', 5)`
    );
    await exec(
      `INSERT IGNORE INTO \`account_types\` (\`id\`, \`group_id\`, \`code\`, \`name\`, \`normal_balance\`) VALUES
        (1, 1, 'CURR_AST', 'Current Assets', 'Debit'),
        (2, 2, 'CURR_LIA', 'Current Liabilities', 'Credit'),
        (3, 3, 'CAP_EQT', 'Owner Capital', 'Credit'),
        (4, 4, 'SALES_INC', 'Showroom Revenue', 'Credit'),
        (5, 5, 'OP_EXP', 'Showroom & Manufacturing Expense', 'Debit')`
    );
  }

  if ((await countRows('accounts')) === 0) {
    await exec(
      `INSERT IGNORE INTO \`accounts\` (\`id\`, \`code\`, \`name\`, \`account_group\`, \`account_type\`, \`opening_balance\`, \`is_system\`, \`is_active\`) VALUES
        (1, '1001', 'Cash in Hand', 'Assets', 'Current Asset', 0, 1, 1),
        (2, '1002', 'Bank Account', 'Assets', 'Bank', 0, 1, 1),
        (3, '1003', 'Gold Stock Inventory', 'Assets', 'Inventory', 0, 1, 1),
        (4, '1004', 'Silver Stock Inventory', 'Assets', 'Inventory', 0, 1, 1),
        (5, '1005', 'Diamond & Gemstone Inventory', 'Assets', 'Inventory', 0, 1, 1),
        (6, '1006', 'Customer Receivables', 'Assets', 'Receivable', 0, 1, 1),
        (7, '1007', 'GST Input Credit', 'Assets', 'Tax Asset', 0, 1, 1),
        (8, '2001', 'Supplier Payables', 'Liabilities', 'Payable', 0, 1, 1),
        (9, '2002', 'Customer Advances & Schemes', 'Liabilities', 'Current Liability', 0, 1, 1),
        (10, '2003', 'GST Output Payable', 'Liabilities', 'Tax Liability', 0, 1, 1),
        (11, '3001', 'Proprietor Capital A/C', 'Equity', 'Capital', 0, 1, 1),
        (12, '4001', 'Jewellery Sales A/C', 'Income', 'Revenue', 0, 1, 1),
        (13, '4002', 'Making & Labour Charges Income', 'Income', 'Revenue', 0, 1, 1),
        (14, '4003', 'Repair & Service Income', 'Income', 'Revenue', 0, 1, 1),
        (15, '5001', 'Staff Salaries Expense', 'Expenses', 'Operating Expense', 0, 1, 1),
        (16, '5002', 'Showroom Rent Expense', 'Expenses', 'Operating Expense', 0, 1, 1),
        (17, '5003', 'Electricity & Vault Security', 'Expenses', 'Operating Expense', 0, 1, 1),
        (18, '5004', 'Marketing & Exhibitions', 'Expenses', 'Operating Expense', 0, 1, 1),
        (19, '5005', 'Hallmarking & Bank Charges', 'Expenses', 'Operating Expense', 0, 1, 1)`
    );
    await exec(
      `INSERT IGNORE INTO \`chart_of_accounts\` (\`id\`, \`account_id\`, \`group_id\`, \`type_id\`, \`code\`, \`name\`, \`opening_balance\`, \`is_system\`, \`is_active\`) VALUES
        (1, 1, 1, NULL, '1001', 'Cash in Hand', 0, 1, 1),
        (2, 2, 1, NULL, '1002', 'Bank Account', 0, 1, 1),
        (3, 3, 1, NULL, '1003', 'Gold Stock Inventory', 0, 1, 1),
        (4, 4, 1, NULL, '1004', 'Silver Stock Inventory', 0, 1, 1),
        (5, 5, 1, NULL, '1005', 'Diamond & Gemstone Inventory', 0, 1, 1),
        (6, 6, 1, NULL, '1006', 'Customer Receivables', 0, 1, 1),
        (7, 7, 1, NULL, '1007', 'GST Input Credit', 0, 1, 1),
        (8, 8, 2, NULL, '2001', 'Supplier Payables', 0, 1, 1),
        (9, 9, 2, NULL, '2002', 'Customer Advances & Schemes', 0, 1, 1),
        (10, 10, 2, NULL, '2003', 'GST Output Payable', 0, 1, 1),
        (11, 11, 3, NULL, '3001', 'Proprietor Capital A/C', 0, 1, 1),
        (12, 12, 4, NULL, '4001', 'Jewellery Sales A/C', 0, 1, 1),
        (13, 13, 4, NULL, '4002', 'Making & Labour Charges Income', 0, 1, 1),
        (14, 14, 4, NULL, '4003', 'Repair & Service Income', 0, 1, 1),
        (15, 15, 5, NULL, '5001', 'Staff Salaries Expense', 0, 1, 1),
        (16, 16, 5, NULL, '5002', 'Showroom Rent Expense', 0, 1, 1),
        (17, 17, 5, NULL, '5003', 'Electricity & Vault Security', 0, 1, 1),
        (18, 18, 5, NULL, '5004', 'Marketing & Exhibitions', 0, 1, 1),
        (19, 19, 5, NULL, '5005', 'Hallmarking & Bank Charges', 0, 1, 1)`
    );
  }

  if ((await countRows('numbering_sequences')) === 0) {
    await exec(
      `INSERT IGNORE INTO \`numbering_sequences\` (\`id\`, \`module_code\`, \`prefix\`, \`next_number\`, \`padding\`, \`financial_year\`) VALUES
        (1, 'SALES_INVOICE', 'INV-2026-', 1, 4, '2026-27'),
        (2, 'QUOTATION', 'QTN-2026-', 1, 3, '2026-27'),
        (3, 'PURCHASE', 'PUR-2026-', 1, 3, '2026-27'),
        (4, 'ORNAMENT', 'ORN-2026-', 1, 3, '2026-27'),
        (5, 'KARIGAR_JOB', 'JOB-2026-', 1, 3, '2026-27'),
        (6, 'REPAIR', 'REP-2026-', 1, 3, '2026-27'),
        (7, 'HALLMARK', 'HLM-2026-', 1, 3, '2026-27'),
        (8, 'OLD_GOLD', 'OGE-2026-', 1, 3, '2026-27')`
    );
  }

  if ((await countRows('system_settings')) === 0) {
    await exec(
      `INSERT IGNORE INTO \`system_settings\` (\`setting_key\`, \`setting_group\`, \`setting_value\`, \`updated_by\`) VALUES
        ('invoice_prefix', 'Invoice', 'INV-2026-', 'System'),
        ('invoice_next_number', 'Invoice', '1', 'System'),
        ('currency_symbol', 'General', '₹', 'System'),
        ('date_format', 'General', 'DD MMM YYYY', 'System'),
        ('gst_pricing_mode', 'GST', 'exclusive', 'System'),
        ('default_gst_rate', 'GST', '3', 'System')`
    );
  }
}

/**
 * Disabled by default — JewelFlow ERP does not auto-seed demo business records.
 * Pass { allowDemoSeed: true } explicitly only for manual developer seeding.
 */
export async function applySeedSql({ logger = console, connectionFactory = null, allowDemoSeed = false } = {}) {
  if (!allowDemoSeed) {
    logger?.log?.('[JewelFlow Seed] Automatic demo data seeding is disabled. Use ensureBootstrapReferenceData() for clean master setup.');
    return { seeded: false, reason: 'demo_seed_disabled' };
  }

  const seedFile = path.join(DATABASE_DIR, 'seed.sql');
  if (!fs.existsSync(seedFile)) {
    throw new Error(`Missing seed file at ${seedFile}`);
  }

  const cfg = getPoolConfig();
  const createConn = connectionFactory || ((opts) => mysql.createConnection(opts));
  const conn = await createConn({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    database: cfg.database,
    multipleStatements: true,
    charset: 'utf8mb4',
  });

  try {
    const seedSql = fs.readFileSync(seedFile, 'utf8');
    await applySqlScriptSafely(conn, seedSql, cfg.database);
    logger?.log?.(`[JewelFlow Seed] Seeded MySQL database "${cfg.database}" from database/seed.sql.`);
    return { seeded: true, database: cfg.database };
  } finally {
    await conn.end();
  }
}

/**
 * Automatic demo seeding is permanently disabled so production/empty installs
 * start clean with zero mock business records. Bootstrap reference rows only.
 */
export async function ensureSeedDataIfEmpty(executor = pool, logger = console, options = {}) {
  if (options?.allowDemoSeed !== true) {
    return { seeded: false, reason: 'demo_seed_disabled' };
  }

  const exec = async (sql, params = []) => {
    if (typeof executor.execute === 'function') {
      return executor.execute(sql, params);
    }
    return executor.query(sql, params);
  };

  const [uRows] = await exec('SELECT COUNT(*) AS cnt FROM `users`');
  const [oRows] = await exec('SELECT COUNT(*) AS cnt FROM `ornaments`');
  const userCount = Number(uRows?.[0]?.cnt || 0);
  const ornamentCount = Number(oRows?.[0]?.cnt || 0);

  if (userCount > 0 || ornamentCount > 0) {
    return { seeded: false, reason: 'existing_data' };
  }

  return applySeedSql({ logger, ...options });
}

export default pool;
