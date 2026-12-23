/**
 * JewelFlow ERP — Safe Demo Business Data Purge Tool for Existing Local MySQL Databases
 *
 * WHY THIS EXISTS:
 *   The downloadable JewelFlow ERP ZIP ships with zero demo business records.
 *   If demo ornaments/customers/invoices still appear locally after extracting a new ZIP,
 *   they are stored inside an ALREADY-EXISTENT local MySQL database (e.g., `newjewel` on XAMPP).
 *
 * STRICTLY PROTECTED (NEVER DELETED OR ALTERED):
 *   users (login accounts, usernames, emails, password hashes),
 *   roles, permissions, role_permissions, user_roles, user_branches,
 *   companies, branches, warehouses, warehouse_locations, tenants, tenant_subscriptions,
 *   master catalogs (metals, purities, categories, subcategories, stones, hsn_master,
 *   tax_configs, tax_master, payment_modes, expense_categories, calculation_configs, *_master),
 *   settings, system_settings (except resetting invoice_next_number to '1' on full reset),
 *   ornament_label_settings, master_dropdown_options,
 *   accounts & chart_of_accounts (opening_balance reset to 0 on full reset),
 *   financial_years, accounting_periods, numbering_sequences (next_number reset to 1 on full reset),
 *   notification_templates, hallmark_centres, password_reset_tokens, schema_migrations.
 *
 * SAFETY GUARANTEES:
 *   - Default mode is READ-ONLY (--dry-run). Nothing is deleted without explicit flags.
 *   - Destructive modes REQUIRE --database=<exact_db_name> matching SELECT DATABASE(),
 *     so it is impossible to accidentally delete data from any other database.
 *   - Inspects INFORMATION_SCHEMA foreign keys and ABORTS if any protected table references
 *     a table targeted for reset.
 *   - Verifies auth user IDs and password hash integrity before and after cleanup.
 *
 * USAGE (run inside backend/):
 *   # 1. Read-only audit + FK dependency check (default):
 *   node scripts/purge_demo_business_data.js --dry-run
 *
 *   # 2. Delete ONLY verified demo-flagged records & linked rows (keeps genuine data):
 *   node scripts/purge_demo_business_data.js --confirm-delete-demo --database=newjewel
 *
 *   # 3. Reset ALL business/transaction tables on a demo-only local DB (keeps login & masters):
 *   node scripts/purge_demo_business_data.js --reset-business-data-keep-login --database=newjewel --confirm=RESET_BUSINESS_DATA
 */

import crypto from 'crypto';
import pool, { getPoolConfig, testConnection } from '../config/database.js';

const DEMO_ORNAMENT_NAMES = [
  'Maharaja Radiant Solitaire Band',
  'Chandni Filigree Pearl Silver Jhumkas',
  'Nizam Emerald & Ruby Gold Kada Pair',
  'Aurelia Halo Diamond Solitaire Ring',
  'Rajwada Kundan Filigree Choker',
];

const DEMO_ORNAMENT_CODES = [
  'ORN-2026-001',
  'ORN-2026-002',
  'ORN-2026-003',
  'ORN-2026-004',
  'ORN-2026-005',
  'ORN-2026-006',
];

const DEMO_CUSTOMER_CODES = [
  'CUS-1001',
  'CUS-1002',
  'CUS-1003',
  'CUST-0001',
  'CUST-0002',
  'CUST-0003',
];

const BUSINESS_TABLES_TO_RESET = [
  'appointments', 'approval_requests', 'audit_logs', 'crm_appointments', 'crm_leads',
  'customer_addresses', 'customer_advance_adjustments', 'customer_advances',
  'customer_devices', 'customer_documents', 'customer_feedback', 'customer_interactions',
  'customer_jewellery', 'customer_jewellery_orders', 'customer_login', 'customer_notes',
  'customer_notifications', 'customer_order_history', 'customer_order_old_gold',
  'customer_order_payments', 'customer_otp', 'customer_saving_accounts',
  'customer_saving_transactions', 'customer_schemes', 'customer_sessions',
  'customer_vault_items', 'customer_vault_transactions', 'customer_wishlist',
  'customer_wishlist_items', 'customer_wishlists', 'customers',
  'digital_certificates', 'exchange_transactions', 'expense_attachments', 'expenses',
  'file_attachments', 'goods_receipt_items', 'goods_receipts',
  'hallmark_items', 'hallmark_request_items', 'hallmark_requests', 'hallmark_status_history',
  'huid_records', 'invoice_saving_adjustments', 'invoice_tax_details',
  'journal_entries', 'journal_entry_items',
  'karigar_job_materials', 'karigar_jobs', 'karigar_losses', 'karigar_material_issues',
  'karigar_material_returns', 'karigar_payments', 'karigar_settlements', 'karigars',
  'lead_followups', 'leads', 'ledger_transactions', 'live_rate_snapshots',
  'login_sessions', 'loose_materials', 'metal_inventory', 'metal_ledger',
  'metal_ledger_transactions', 'metal_rate_history', 'metal_rates',
  'non_stock_orders', 'notification_logs', 'notification_queue', 'notifications',
  'old_gold_exchanges', 'old_gold_items', 'old_gold_transactions',
  'ornament_barcodes', 'ornament_components', 'ornament_documents', 'ornament_images',
  'ornament_location_history', 'ornament_status_history', 'ornament_timeline', 'ornaments',
  'payment_allocations', 'payments',
  'purchase_invoice_items', 'purchase_invoices', 'purchase_items', 'purchase_order_items',
  'purchase_orders', 'purchases', 'quotation_items', 'quotations',
  'rate_approvals', 'rate_sources', 'receipt_allocations', 'receipts',
  'repair_images', 'repair_items', 'repair_materials', 'repair_orders',
  'repair_payments', 'repair_status_history', 'repairs',
  'sales_invoice_items', 'sales_invoices', 'sales_order_items', 'sales_orders',
  'sales_return_items', 'sales_returns', 'scheme_installments', 'scheme_maturity',
  'scheme_payments', 'scheme_rules', 'schemes',
  'stock_adjustment_items', 'stock_adjustments', 'stock_audits', 'stock_balances',
  'stock_count_items', 'stock_counts', 'stock_transactions', 'stock_transfer_items',
  'stock_transfers', 'stock_variances', 'stone_inventory',
  'supplier_addresses', 'supplier_documents', 'suppliers',
];

const RESET_TABLE_SET = new Set(BUSINESS_TABLES_TO_RESET);

const PROTECTED_SUMMARY_TABLES = [
  'users', 'roles', 'permissions', 'role_permissions', 'user_roles', 'user_branches',
  'companies', 'branches', 'warehouses', 'accounts', 'chart_of_accounts',
  'settings', 'system_settings', 'ornament_label_settings', 'master_dropdown_options',
  'numbering_sequences', 'schema_migrations',
];

function getArgValue(args, prefix) {
  const hit = args.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length).trim() : null;
}

async function tableExists(conn, dbName, table) {
  const [rows] = await conn.execute(
    'SELECT COUNT(*) AS c FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?',
    [dbName, table]
  );
  return Number(rows[0]?.c || 0) > 0;
}

async function columnExists(conn, dbName, table, col) {
  const [rows] = await conn.execute(
    'SELECT COUNT(*) AS c FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?',
    [dbName, table, col]
  );
  return Number(rows[0]?.c || 0) > 0;
}

async function countRows(conn, table) {
  const [[row]] = await conn.query(`SELECT COUNT(*) AS c FROM \`${table}\``);
  return Number(row?.c || 0);
}

async function getForeignKeys(conn, dbName) {
  const [rows] = await conn.execute(
    `SELECT TABLE_NAME AS table_name,
            COLUMN_NAME AS column_name,
            REFERENCED_TABLE_NAME AS ref_table,
            REFERENCED_COLUMN_NAME AS ref_column,
            CONSTRAINT_NAME AS constraint_name
     FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
     WHERE TABLE_SCHEMA = ?
       AND REFERENCED_TABLE_NAME IS NOT NULL
     ORDER BY TABLE_NAME, CONSTRAINT_NAME`,
    [dbName]
  );
  return rows;
}

async function snapshotAuthUsers(conn, dbName) {
  if (!(await tableExists(conn, dbName, 'users'))) return { count: 0, fingerprint: 'none', users: [] };
  const hasRoleId = await columnExists(conn, dbName, 'users', 'role_id');
  const hasIsActive = await columnExists(conn, dbName, 'users', 'is_active');
  const cols = [
    'id',
    'username',
    'email',
    'password_hash',
    hasRoleId ? 'role_id' : 'NULL AS role_id',
    hasIsActive ? 'is_active' : '1 AS is_active',
  ].join(', ');
  const [rows] = await conn.query(`SELECT ${cols} FROM \`users\` ORDER BY id ASC`);
  const digest = crypto.createHash('sha256');
  for (const r of rows) {
    digest.update(`${r.id}|${r.username}|${r.email}|${r.password_hash}|${r.role_id}|${r.is_active}\n`);
  }
  return {
    count: rows.length,
    fingerprint: digest.digest('hex'),
    users: rows.map((r) => ({ id: r.id, username: r.username, email: r.email, role_id: r.role_id, is_active: r.is_active })),
  };
}

function assertNoDangerousForeignKeys(fks) {
  const protectedToReset = fks.filter(
    (fk) => !RESET_TABLE_SET.has(fk.table_name) && RESET_TABLE_SET.has(fk.ref_table)
  );
  const internalResetFks = fks.filter(
    (fk) => RESET_TABLE_SET.has(fk.table_name) && RESET_TABLE_SET.has(fk.ref_table)
  );
  const resetToProtectedFks = fks.filter(
    (fk) => RESET_TABLE_SET.has(fk.table_name) && !RESET_TABLE_SET.has(fk.ref_table)
  );

  console.log('\n--- Foreign-Key Dependency Scan ---');
  console.log(`  Total FKs in database              : ${fks.length}`);
  console.log(`  Business -> Business FKs           : ${internalResetFks.length} (handled via FK-safe reset order)`);
  console.log(`  Business -> Protected Master FKs   : ${resetToProtectedFks.length} (safe; masters stay intact)`);
  console.log(`  Protected -> Business FKs (DANGER) : ${protectedToReset.length}`);

  if (protectedToReset.length > 0) {
    for (const fk of protectedToReset) {
      console.error(`  [BLOCKED] ${fk.table_name}.${fk.column_name} -> ${fk.ref_table}.${fk.ref_column} (${fk.constraint_name})`);
    }
    throw new Error('Safety abort: one or more protected tables hold foreign keys referencing business tables.');
  }
  return { internalResetFks, resetToProtectedFks, protectedToReset };
}

async function printProtectedSummary(conn, dbName, authSnap) {
  console.log('\n--- Protected Tables (NEVER DELETED) ---');
  for (const t of PROTECTED_SUMMARY_TABLES) {
    if (!(await tableExists(conn, dbName, t))) continue;
    const c = await countRows(conn, t);
    console.log(`  ${t}: ${c} row(s)`);
  }
  if (authSnap.users.length) {
    console.log('\n  Preserved auth accounts (usernames only, hashes never printed):');
    for (const u of authSnap.users) {
      console.log(`    - id=${u.id} username=${u.username} email=${u.email} role_id=${u.role_id} active=${u.is_active}`);
    }
  }
}

async function runDryRun(conn, dbName) {
  const cfg = getPoolConfig();
  console.log('====================================================================');
  console.log('  JewelFlow ERP — MySQL Demo Data Dry-Run Audit (READ-ONLY)');
  console.log('====================================================================');
  console.log(`  Host            : ${cfg.host}:${cfg.port}`);
  console.log(`  User            : ${cfg.user}`);
  console.log(`  Target Database : ${dbName}`);
  console.log('  Mode            : DRY-RUN (NO data will be modified or deleted)');
  console.log('====================================================================\n');

  const fks = await getForeignKeys(conn, dbName);
  assertNoDangerousForeignKeys(fks);

  console.log('\n--- Affected Business / Transaction / Log Tables (non-empty) ---');
  let totalBizRows = 0;
  let nonEmptyCount = 0;
  for (const t of BUSINESS_TABLES_TO_RESET) {
    if (!(await tableExists(conn, dbName, t))) continue;
    const c = await countRows(conn, t);
    if (c > 0) {
      totalBizRows += c;
      nonEmptyCount += 1;
      console.log(`  ${t}: ${c} row(s)`);
    }
  }
  if (nonEmptyCount === 0) {
    console.log('  (All checked business/transaction/log tables are already empty — 0 rows!)');
  }

  console.log(`\nTotal non-empty business tables : ${nonEmptyCount}`);
  console.log(`Total business/log/rate rows    : ${totalBizRows}`);

  if (await tableExists(conn, dbName, 'accounts')) {
    const [[nz]] = await conn.query('SELECT COUNT(*) AS c FROM `accounts` WHERE COALESCE(`opening_balance`, 0) != 0');
    console.log(`accounts with non-zero opening  : ${Number(nz?.c || 0)}`);
  }
  if (await tableExists(conn, dbName, 'chart_of_accounts')) {
    const [[nz]] = await conn.query('SELECT COUNT(*) AS c FROM `chart_of_accounts` WHERE COALESCE(`opening_balance`, 0) != 0');
    console.log(`chart_of_accounts non-zero open : ${Number(nz?.c || 0)}`);
  }

  const authSnap = await snapshotAuthUsers(conn, dbName);
  await printProtectedSummary(conn, dbName, authSnap);

  console.log('\n--- Next Steps (CREATE A FULL MYSQLDUMP BACKUP FIRST!) ---');
  console.log(`  1. Delete verified demo records only (keeps non-demo rows):`);
  console.log(`     node scripts/purge_demo_business_data.js --confirm-delete-demo --database=${dbName}`);
  console.log(`  2. Wipe ALL business/transaction tables & reset balances/numbering (keeps login & masters):`);
  console.log(`     node scripts/purge_demo_business_data.js --reset-business-data-keep-login --database=${dbName} --confirm=RESET_BUSINESS_DATA`);
}

async function deleteByIds(conn, dbName, table, col, ids) {
  if (!ids.length) return 0;
  if (!(await tableExists(conn, dbName, table))) return 0;
  if (!(await columnExists(conn, dbName, table, col))) return 0;
  const ph = ids.map(() => '?').join(', ');
  const [res] = await conn.execute(`DELETE FROM \`${table}\` WHERE \`${col}\` IN (${ph})`, ids);
  return Number(res.affectedRows || 0);
}

async function fetchDistinctIds(conn, dbName, table, selectCol, whereCol, whereIds) {
  if (!whereIds.length) return [];
  if (!(await tableExists(conn, dbName, table))) return [];
  if (!(await columnExists(conn, dbName, table, selectCol))) return [];
  if (!(await columnExists(conn, dbName, table, whereCol))) return [];
  const ph = whereIds.map(() => '?').join(', ');
  const [rows] = await conn.execute(
    `SELECT DISTINCT \`${selectCol}\` AS id FROM \`${table}\` WHERE \`${whereCol}\` IN (${ph})`,
    whereIds
  );
  return rows.map((r) => r.id).filter((v) => v !== null && v !== undefined);
}

function mergeIds(target, extra) {
  for (const id of extra) {
    if (!target.includes(id)) target.push(id);
  }
  return target;
}

async function runDeleteDemoOnly(conn, dbName) {
  console.log(`=== Removing verified demo records & linked rows on "${dbName}" ===`);

  const fks = await getForeignKeys(conn, dbName);
  assertNoDangerousForeignKeys(fks);
  const authBefore = await snapshotAuthUsers(conn, dbName);

  const ornNamePh = DEMO_ORNAMENT_NAMES.map(() => '?').join(', ');
  const ornCodePh = DEMO_ORNAMENT_CODES.map(() => '?').join(', ');

  let demoOrnIds = [];
  if (await tableExists(conn, dbName, 'ornaments')) {
    const hasOrnIsDemo = await columnExists(conn, dbName, 'ornaments', 'is_demo');
    const [demoOrnRows] = await conn.execute(
      `SELECT id FROM \`ornaments\` WHERE ${hasOrnIsDemo ? 'is_demo = 1 OR ' : ''} name IN (${ornNamePh}) OR ornament_code IN (${ornCodePh})`,
      [...DEMO_ORNAMENT_NAMES, ...DEMO_ORNAMENT_CODES]
    );
    demoOrnIds = demoOrnRows.map((r) => r.id);
  }

  let demoCustIds = [];
  if (await tableExists(conn, dbName, 'customers')) {
    const hasCustIsDemo = await columnExists(conn, dbName, 'customers', 'is_demo');
    const custCodePh = DEMO_CUSTOMER_CODES.map(() => '?').join(', ');
    const [demoCustRows] = await conn.execute(
      `SELECT id FROM \`customers\` WHERE ${hasCustIsDemo ? 'is_demo = 1 OR ' : ''} customer_code IN (${custCodePh})`,
      DEMO_CUSTOMER_CODES
    );
    demoCustIds = demoCustRows.map((r) => r.id);
  }

  const invIds = [];
  mergeIds(invIds, await fetchDistinctIds(conn, dbName, 'sales_invoice_items', 'invoice_id', 'ornament_id', demoOrnIds));
  mergeIds(invIds, await fetchDistinctIds(conn, dbName, 'sales_invoices', 'id', 'customer_id', demoCustIds));

  const purchaseIds = [];
  mergeIds(purchaseIds, await fetchDistinctIds(conn, dbName, 'purchase_items', 'purchase_id', 'ornament_id', demoOrnIds));
  const purchaseInvIds = [];
  mergeIds(purchaseInvIds, await fetchDistinctIds(conn, dbName, 'purchase_invoice_items', 'purchase_invoice_id', 'ornament_id', demoOrnIds));

  const orderIds = await fetchDistinctIds(conn, dbName, 'customer_jewellery_orders', 'id', 'customer_id', demoCustIds);
  const returnIds = await fetchDistinctIds(conn, dbName, 'sales_returns', 'id', 'invoice_id', invIds);
  const savingAccIds = await fetchDistinctIds(conn, dbName, 'customer_saving_accounts', 'id', 'customer_id', demoCustIds);
  const receiptIds = await fetchDistinctIds(conn, dbName, 'receipt_allocations', 'receipt_id', 'invoice_id', invIds);
  mergeIds(receiptIds, await fetchDistinctIds(conn, dbName, 'receipts', 'id', 'customer_id', demoCustIds));
  const oldGoldTxnIds = await fetchDistinctIds(conn, dbName, 'old_gold_transactions', 'id', 'invoice_id', invIds);
  mergeIds(oldGoldTxnIds, await fetchDistinctIds(conn, dbName, 'old_gold_transactions', 'id', 'customer_id', demoCustIds));
  const repairIds = await fetchDistinctIds(conn, dbName, 'repairs', 'id', 'customer_id', demoCustIds);
  mergeIds(repairIds, await fetchDistinctIds(conn, dbName, 'repairs', 'id', 'ornament_id', demoOrnIds));

  const paymentIds = [];
  if (invIds.length && (await tableExists(conn, dbName, 'payments'))) {
    const ph = invIds.map(() => '?').join(', ');
    const [rows] = await conn.execute(
      `SELECT id FROM \`payments\` WHERE reference_type = 'SalesInvoice' AND reference_id IN (${ph})`,
      invIds
    );
    mergeIds(paymentIds, rows.map((r) => r.id));
  }
  if (purchaseIds.length && (await tableExists(conn, dbName, 'payments'))) {
    const ph = purchaseIds.map(() => '?').join(', ');
    const [rows] = await conn.execute(
      `SELECT id FROM \`payments\` WHERE reference_type = 'Purchase' AND reference_id IN (${ph})`,
      purchaseIds
    );
    mergeIds(paymentIds, rows.map((r) => r.id));
  }

  const journalIds = [];
  if (invIds.length && (await tableExists(conn, dbName, 'journal_entries'))) {
    const ph = invIds.map(() => '?').join(', ');
    const [rows] = await conn.execute(
      `SELECT id FROM \`journal_entries\` WHERE reference_type = 'SalesInvoice' AND reference_id IN (${ph})`,
      invIds
    );
    mergeIds(journalIds, rows.map((r) => r.id));
  }

  let deletedTotal = 0;
  await conn.query('SET FOREIGN_KEY_CHECKS = 0');
  try {
    // 1. Sales return & invoice child records
    deletedTotal += await deleteByIds(conn, dbName, 'sales_return_items', 'return_id', returnIds);
    deletedTotal += await deleteByIds(conn, dbName, 'sales_returns', 'id', returnIds);

    for (const tbl of [
      'sales_invoice_items', 'invoice_tax_details', 'invoice_saving_adjustments',
      'receipt_allocations', 'customer_jewellery', 'customer_vault_items',
      'digital_certificates', 'non_stock_orders',
    ]) {
      deletedTotal += await deleteByIds(conn, dbName, tbl, 'invoice_id', invIds);
    }
    deletedTotal += await deleteByIds(conn, dbName, 'old_gold_exchanges', 'invoice_id', invIds);
    deletedTotal += await deleteByIds(conn, dbName, 'exchange_transactions', 'invoice_id', invIds);
    deletedTotal += await deleteByIds(conn, dbName, 'old_gold_items', 'transaction_id', oldGoldTxnIds);
    deletedTotal += await deleteByIds(conn, dbName, 'exchange_transactions', 'old_gold_txn_id', oldGoldTxnIds);
    deletedTotal += await deleteByIds(conn, dbName, 'old_gold_transactions', 'id', oldGoldTxnIds);

    deletedTotal += await deleteByIds(conn, dbName, 'receipt_allocations', 'receipt_id', receiptIds);
    deletedTotal += await deleteByIds(conn, dbName, 'receipts', 'id', receiptIds);
    deletedTotal += await deleteByIds(conn, dbName, 'payment_allocations', 'payment_id', paymentIds);
    deletedTotal += await deleteByIds(conn, dbName, 'payments', 'id', paymentIds);

    deletedTotal += await deleteByIds(conn, dbName, 'journal_entry_items', 'journal_entry_id', journalIds);
    deletedTotal += await deleteByIds(conn, dbName, 'journal_entries', 'id', journalIds);
    deletedTotal += await deleteByIds(conn, dbName, 'ledger_transactions', 'journal_entry_id', journalIds);

    deletedTotal += await deleteByIds(conn, dbName, 'sales_invoices', 'id', invIds);

    // 2. Purchase items & headers linked strictly to demo ornaments
    deletedTotal += await deleteByIds(conn, dbName, 'purchase_invoice_items', 'purchase_invoice_id', purchaseInvIds);
    deletedTotal += await deleteByIds(conn, dbName, 'purchase_invoice_items', 'ornament_id', demoOrnIds);
    deletedTotal += await deleteByIds(conn, dbName, 'purchase_items', 'ornament_id', demoOrnIds);

    // 3. Repairs linked to demo customers/ornaments
    for (const tbl of ['repair_images', 'repair_items', 'repair_materials', 'repair_payments', 'repair_status_history']) {
      deletedTotal += await deleteByIds(conn, dbName, tbl, 'repair_id', repairIds);
    }
    deletedTotal += await deleteByIds(conn, dbName, 'repairs', 'id', repairIds);

    // 4. Ornament child records & demo ornaments
    for (const tbl of [
      'ornament_barcodes', 'ornament_components', 'ornament_documents', 'ornament_images',
      'ornament_location_history', 'ornament_status_history', 'ornament_timeline',
      'digital_certificates', 'customer_jewellery', 'customer_wishlist',
      'customer_wishlist_items', 'huid_records', 'hallmark_items', 'hallmark_request_items',
      'stock_transactions', 'stock_transfer_items', 'stock_count_items', 'stock_adjustment_items',
      'sales_order_items', 'quotation_items',
    ]) {
      deletedTotal += await deleteByIds(conn, dbName, tbl, 'ornament_id', demoOrnIds);
    }
    deletedTotal += await deleteByIds(conn, dbName, 'customer_vault_items', 'source_ornament_id', demoOrnIds);
    if (demoOrnIds.length && (await tableExists(conn, dbName, 'stock_balances'))) {
      const ph = DEMO_ORNAMENT_CODES.map(() => '?').join(', ');
      const [res] = await conn.execute(
        `DELETE FROM \`stock_balances\` WHERE layer_type = 'Piece' AND item_code IN (${ph})`,
        DEMO_ORNAMENT_CODES
      );
      deletedTotal += Number(res.affectedRows || 0);
    }
    const delOrns = await deleteByIds(conn, dbName, 'ornaments', 'id', demoOrnIds);
    deletedTotal += delOrns;

    // 5. Customer orders, savings, wishlists & demo customers
    for (const tbl of ['customer_order_history', 'customer_order_old_gold', 'customer_order_payments']) {
      deletedTotal += await deleteByIds(conn, dbName, tbl, 'order_id', orderIds);
    }
    deletedTotal += await deleteByIds(conn, dbName, 'customer_saving_transactions', 'saving_account_id', savingAccIds);

    for (const tbl of [
      'customer_addresses', 'customer_documents', 'customer_devices', 'customer_feedback',
      'customer_interactions', 'customer_jewellery', 'customer_jewellery_orders',
      'customer_login', 'customer_notes', 'customer_notifications', 'customer_otp',
      'customer_saving_accounts', 'customer_saving_transactions', 'customer_schemes',
      'customer_sessions', 'customer_vault_items', 'customer_vault_transactions',
      'customer_wishlist', 'customer_wishlists', 'customer_advances',
      'quotations', 'sales_orders', 'crm_appointments', 'appointments', 'old_gold_exchanges',
    ]) {
      deletedTotal += await deleteByIds(conn, dbName, tbl, 'customer_id', demoCustIds);
    }
    const delCusts = await deleteByIds(conn, dbName, 'customers', 'id', demoCustIds);
    deletedTotal += delCusts;

    // 6. Demo-prefixed leads / appointments & seeded legacy rates
    if (await tableExists(conn, dbName, 'crm_leads')) {
      const [leadIdsRows] = await conn.execute("SELECT id FROM `crm_leads` WHERE lead_no LIKE 'LD-2026-%'");
      deletedTotal += await deleteByIds(conn, dbName, 'lead_followups', 'lead_id', leadIdsRows.map((r) => r.id));
      const [res] = await conn.execute("DELETE FROM `crm_leads` WHERE lead_no LIKE 'LD-2026-%'");
      deletedTotal += Number(res.affectedRows || 0);
    }
    if (await tableExists(conn, dbName, 'leads')) {
      const [res] = await conn.execute("DELETE FROM `leads` WHERE lead_no LIKE 'LD-2026-%'");
      deletedTotal += Number(res.affectedRows || 0);
    }
    if (await tableExists(conn, dbName, 'crm_appointments')) {
      const [res] = await conn.execute("DELETE FROM `crm_appointments` WHERE appointment_no LIKE 'APT-2026-%'");
      deletedTotal += Number(res.affectedRows || 0);
    }
    if (await tableExists(conn, dbName, 'appointments')) {
      const [res] = await conn.execute("DELETE FROM `appointments` WHERE appointment_no LIKE 'APT-2026-%'");
      deletedTotal += Number(res.affectedRows || 0);
    }
    if ((await tableExists(conn, dbName, 'metal_rates')) && (await columnExists(conn, dbName, 'metal_rates', 'data_source'))) {
      const [res] = await conn.execute("DELETE FROM `metal_rates` WHERE data_source = 'Seeded'");
      deletedTotal += Number(res.affectedRows || 0);
    }

    console.log(`\nRemoved ${delOrns} demo ornament(s), ${delCusts} demo customer(s), ${invIds.length} demo-linked invoice(s), and ${deletedTotal} total row(s).`);
  } finally {
    await conn.query('SET FOREIGN_KEY_CHECKS = 1').catch(() => {});
  }

  const authAfter = await snapshotAuthUsers(conn, dbName);
  if (authBefore.count !== authAfter.count || authBefore.fingerprint !== authAfter.fingerprint) {
    throw new Error('CRITICAL: Auth users changed unexpectedly — restore from backup immediately!');
  }
  console.log(`VERIFIED: All ${authAfter.count} auth account(s) & password hashes are 100% intact.`);
}

async function runFullBusinessResetKeepLogin(conn, dbName) {
  console.log(`=== Resetting ALL business/transaction tables in "${dbName}" (preserving login & masters) ===`);

  const fks = await getForeignKeys(conn, dbName);
  assertNoDangerousForeignKeys(fks);
  const authBefore = await snapshotAuthUsers(conn, dbName);

  await conn.query('SET FOREIGN_KEY_CHECKS = 0');
  try {
    let clearedTables = 0;
    let totalDeleted = 0;
    for (const t of BUSINESS_TABLES_TO_RESET) {
      if (!(await tableExists(conn, dbName, t))) continue;
      const c = await countRows(conn, t);
      if (c > 0) {
        await conn.query(`TRUNCATE TABLE \`${t}\``);
        clearedTables += 1;
        totalDeleted += c;
        console.log(`  Cleared \`${t}\`: ${c} row(s)`);
      }
    }
    if (await tableExists(conn, dbName, 'accounts')) {
      await conn.query('UPDATE `accounts` SET `opening_balance` = 0');
    }
    if (await tableExists(conn, dbName, 'chart_of_accounts')) {
      await conn.query('UPDATE `chart_of_accounts` SET `opening_balance` = 0');
    }
    if (await tableExists(conn, dbName, 'numbering_sequences')) {
      await conn.query('UPDATE `numbering_sequences` SET `next_number` = 1');
    }
    if (await tableExists(conn, dbName, 'system_settings')) {
      await conn.query("UPDATE `system_settings` SET `setting_value` = '1' WHERE `setting_key` = 'invoice_next_number'");
    }
    if (await tableExists(conn, dbName, 'settings')) {
      await conn.query("UPDATE `settings` SET `setting_value` = '1' WHERE `setting_key` = 'invoice_next_number'");
    }
    console.log(`\nReset complete: ${clearedTables} table(s) cleared (${totalDeleted} rows removed).`);
  } finally {
    await conn.query('SET FOREIGN_KEY_CHECKS = 1').catch(() => {});
  }

  // Post-cleanup verification
  console.log('\n--- Post-Cleanup Verification ---');
  let remainingBizRows = 0;
  for (const t of BUSINESS_TABLES_TO_RESET) {
    if (!(await tableExists(conn, dbName, t))) continue;
    const c = await countRows(conn, t);
    if (c > 0) {
      remainingBizRows += c;
      console.log(`  [STILL NON-EMPTY] ${t}: ${c} row(s)`);
    }
  }
  const authAfter = await snapshotAuthUsers(conn, dbName);
  if (authBefore.count !== authAfter.count || authBefore.fingerprint !== authAfter.fingerprint) {
    throw new Error('CRITICAL: Auth users changed unexpectedly — restore from backup immediately!');
  }
  console.log(`  Remaining business/transaction rows : ${remainingBizRows}`);
  console.log(`  Preserved auth accounts             : ${authAfter.count} (IDs & password hashes verified intact)`);

  if (await tableExists(conn, dbName, 'accounts')) {
    const [[nz]] = await conn.query('SELECT COUNT(*) AS c FROM `accounts` WHERE COALESCE(`opening_balance`, 0) != 0');
    console.log(`  accounts non-zero opening balances  : ${Number(nz?.c || 0)}`);
  }
  if (await tableExists(conn, dbName, 'chart_of_accounts')) {
    const [[nz]] = await conn.query('SELECT COUNT(*) AS c FROM `chart_of_accounts` WHERE COALESCE(`opening_balance`, 0) != 0');
    console.log(`  chart_of_accounts non-zero balances : ${Number(nz?.c || 0)}`);
  }
  if (await tableExists(conn, dbName, 'numbering_sequences')) {
    const [[ns]] = await conn.query('SELECT COUNT(*) AS c FROM `numbering_sequences` WHERE `next_number` != 1');
    console.log(`  numbering_sequences not at 1        : ${Number(ns?.c || 0)}`);
  }

  if (remainingBizRows > 0) {
    throw new Error(`Verification failed: ${remainingBizRows} business row(s) still remain.`);
  }
  console.log('\nALL CLEAN: Business tables are at 0 rows; login accounts, password hashes, roles, permissions, and masters are preserved.');
}

async function main() {
  const args = process.argv.slice(2);
  const confirmDemo = args.includes('--confirm-delete-demo');
  const fullReset = args.includes('--reset-business-data-keep-login');
  const resetTokenOk = args.includes('--confirm=RESET_BUSINESS_DATA');
  const targetDbArg = getArgValue(args, '--database=');

  const ok = await testConnection();
  if (!ok) {
    throw new Error('Cannot connect to MySQL. Check backend/.env credentials and ensure MySQL is running.');
  }

  const conn = await pool.getConnection();
  try {
    const [[dbRow]] = await conn.query('SELECT DATABASE() AS db');
    const liveDbName = String(dbRow?.db || getPoolConfig().database || '').trim();
    if (!liveDbName) {
      throw new Error('Safety abort: could not determine active MySQL database name.');
    }

    if (targetDbArg && targetDbArg !== liveDbName) {
      throw new Error(
        `Safety abort: --database=${targetDbArg} does NOT match active connection database "${liveDbName}". No data was touched.`
      );
    }

    if (fullReset) {
      if (!resetTokenOk || !targetDbArg) {
        throw new Error(
          `Safety check: pass BOTH --database=${liveDbName} AND --confirm=RESET_BUSINESS_DATA together with --reset-business-data-keep-login.`
        );
      }
      await runFullBusinessResetKeepLogin(conn, liveDbName);
    } else if (confirmDemo) {
      if (!targetDbArg) {
        throw new Error(
          `Safety check: pass --database=${liveDbName} together with --confirm-delete-demo so no other database can be touched.`
        );
      }
      await runDeleteDemoOnly(conn, liveDbName);
    } else {
      await runDryRun(conn, liveDbName);
    }
  } finally {
    conn.release();
    await pool.end().catch(() => {});
  }
}

main().catch((err) => {
  console.error('[purge_demo_business_data] FAILED:', err.message);
  process.exit(1);
});
