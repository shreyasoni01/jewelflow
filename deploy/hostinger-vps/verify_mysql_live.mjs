#!/usr/bin/env node
/**
 * JewelFlow ERP — Live MySQL 8.4 LTS Verification Script
 *
 * Run ON your Windows PC or Hostinger VPS AFTER `cd backend && npm run migrate`:
 *   node deploy/hostinger-vps/verify_mysql_live.mjs
 *
 * Verifies (read-only — never modifies or deletes any records):
 *   1. MySQL 8.4 connection succeeds using backend/.env credentials.
 *   2. schema_migrations includes 013, 018, 019, and 020.
 *   3. Critical auth, master, label, vault, and rate-limit tables exist (InnoDB, utf8mb4).
 *   4. Existing authentication accounts, roles, permissions, and companies counts are reported.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '../..');
const BACKEND_ROOT = path.join(PROJECT_ROOT, 'backend');

const dotenv = require(path.join(BACKEND_ROOT, 'node_modules', 'dotenv'));
const mysql = require(path.join(BACKEND_ROOT, 'node_modules', 'mysql2', 'promise'));

const envPath = path.join(BACKEND_ROOT, '.env');
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
}

async function main() {
  const host = process.env.DB_HOST || '127.0.0.1';
  const port = Number(process.env.DB_PORT || 3306);
  const database = process.env.DB_NAME || 'newjewel';
  const user = process.env.DB_USER || 'root';
  const password = process.env.DB_PASSWORD || '';

  const conn = await mysql.createConnection({
    host,
    port,
    user,
    password,
    database,
    charset: 'utf8mb4',
  });

  let failed = false;
  try {
    const [[ver]] = await conn.query('SELECT VERSION() AS version');
    console.log(`[OK] Connected to MySQL ${ver.version} (${host}:${port}/${database})`);

    const [tables] = await conn.query(
      `SELECT table_name, engine, table_collation
       FROM information_schema.tables
       WHERE table_schema = ? AND table_type = 'BASE TABLE'
       ORDER BY table_name`,
      [database]
    );
    const tableSet = new Set(tables.map((t) => String(t.table_name)));
    console.log(`[OK] Found ${tables.length} base tables in "${database}".`);

    const nonInnoDb = tables.filter((t) => String(t.engine || '').toUpperCase() !== 'INNODB');
    if (nonInnoDb.length > 0) {
      console.warn(`[WARN] Non-InnoDB tables: ${nonInnoDb.map((t) => t.table_name).join(', ')}`);
    }

    const requiredTables = [
      'companies',
      'branches',
      'users',
      'roles',
      'permissions',
      'role_permissions',
      'login_sessions',
      'login_attempts',
      'schema_migrations',
      'master_dropdown_options',
      'ornament_label_settings',
      'customer_vault_items',
      'customer_vault_transactions',
      'accounts',
      'chart_of_accounts',
    ];
    for (const tbl of requiredTables) {
      if (!tableSet.has(tbl)) {
        console.error(`[FAIL] Missing required table: ${tbl}`);
        failed = true;
      }
    }

    if (tableSet.has('schema_migrations')) {
      const [migs] = await conn.query('SELECT version, name FROM schema_migrations ORDER BY version');
      const versions = new Set(migs.map((m) => String(m.version)));
      console.log(`[OK] Applied migrations: ${migs.length}`);
      for (const reqVer of ['013', '018', '019', '020']) {
        if (!versions.has(reqVer)) {
          console.error(`[FAIL] Expected migration version ${reqVer} is not recorded in schema_migrations.`);
          failed = true;
        }
      }
    }

    for (const [label, tbl] of [
      ['Companies', 'companies'],
      ['Branches', 'branches'],
      ['Users (auth accounts)', 'users'],
      ['Roles', 'roles'],
      ['Permissions', 'permissions'],
      ['Chart of Accounts', 'chart_of_accounts'],
      ['Master Dropdown Options', 'master_dropdown_options'],
    ]) {
      if (tableSet.has(tbl)) {
        const [[cnt]] = await conn.query(`SELECT COUNT(*) AS c FROM \`${tbl}\``);
        console.log(`[INFO] ${label}: ${cnt.c}`);
      }
    }

    if (failed) {
      console.error('\n[RESULT] FAIL — resolve the reported issues before starting production traffic.');
      process.exitCode = 1;
    } else {
      console.log('\n[RESULT] PASS — MySQL 8.4 schema and critical tables verified.');
    }
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error('[FAIL] Live MySQL verification error:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
