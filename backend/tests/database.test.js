import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import mysql from 'mysql2';
import mp from 'mysql2/promise';
import {
  applySqlScriptSafely,
  ensureDatabaseAndSchema,
  getPool,
  getPoolConfig,
  setPool,
  splitSqlStatements,
  testConnection,
} from '../config/database.js';

describe('JewelFlow Backend — MySQL2/Promise Config, Safe DB Creation & Schema Init', () => {
  test('loads backend/.env defaults (DB_HOST=127.0.0.1, DB_USER=root, DB_NAME=newjewel)', () => {
    const cfg = getPoolConfig();
    assert.equal(cfg.host, '127.0.0.1');
    assert.equal(cfg.port, 3306);
    assert.equal(cfg.user, 'root');
    assert.equal(cfg.database, 'newjewel');
    assert.equal(cfg.charset, 'utf8mb4');
  });

  test('ensureDatabaseAndSchema recovers Unknown database error safely without dropping or deleting data', async () => {
    const state = {
      dbExists: false,
      currentDb: null,
      tables: new Set(),
      columnsByTable: new Map(),
      indexesByTable: new Map(),
      appliedMigrations: [],
      executedSql: [],
    };

    const mockConn = {
      async changeUser({ database }) {
        if (!state.dbExists) {
          const err = new Error(`Unknown database '${database}'`);
          err.code = 'ER_BAD_DB_ERROR';
          throw err;
        }
        state.currentDb = database;
      },
      async execute(sql, params = []) {
        const s = String(sql).replace(/\s+/g, ' ').trim();
        state.executedSql.push(s);

        if (s.includes('FROM information_schema.schemata')) {
          return [state.dbExists ? [{ SCHEMA_NAME: params[0] }] : [], []];
        }
        if (s.includes('FROM information_schema.tables')) {
          const literalMatch = s.match(/table_name\s*=\s*'([^']+)'/i);
          const tbl = params[1] || literalMatch?.[1];
          return [[{ cnt: state.tables.has(tbl) ? 1 : 0 }], []];
        }
        if (s.includes('FROM information_schema.columns')) {
          const [, tbl, col] = params;
          const cols = state.columnsByTable.get(tbl);
          return [[{ cnt: cols?.has(col) ? 1 : 0 }], []];
        }
        if (s.includes('FROM information_schema.statistics')) {
          const [, tbl, idx] = params;
          const idxs = state.indexesByTable.get(tbl);
          return [[{ cnt: idxs?.has(idx) ? 1 : 0 }], []];
        }
        if (s.includes('INSERT IGNORE INTO `schema_migrations`')) {
          const [version, name] = params;
          if (!state.appliedMigrations.some((m) => m.version === version)) {
            state.appliedMigrations.push({ version, name });
          }
          return [{ affectedRows: 1 }, []];
        }
        return [[], []];
      },
      async query(sql) {
        const s = String(sql).replace(/\s+/g, ' ').trim();
        state.executedSql.push(s);

        assert.equal(/\bDROP\s+(DATABASE|TABLE)\b/i.test(s), false, `Must never drop existing DB/table: ${s}`);
        assert.equal(/\bTRUNCATE\b/i.test(s), false, `Must never truncate tables: ${s}`);
        assert.equal(
          /\bDELETE\s+FROM\s+`?(customers|sales_invoices|sales_invoice_items|payments|users|customer_vault_items|customer_vault_transactions|customer_saving_accounts|customer_saving_installments|non_stock_orders|suppliers|repair_tickets|quotations)`?\b/i.test(s),
          false,
          `Must never delete protected user/business data: ${s}`
        );

        if (/^CREATE DATABASE IF NOT EXISTS\b/i.test(s)) {
          state.dbExists = true;
          return [{ affectedRows: 1 }, []];
        }
        const useMatch = s.match(/^USE\s+`?([A-Za-z0-9_]+)`?;?$/i);
        if (useMatch) {
          if (!state.dbExists) {
            const err = new Error(`Unknown database '${useMatch[1]}'`);
            err.code = 'ER_BAD_DB_ERROR';
            throw err;
          }
          state.currentDb = useMatch[1];
          return [{ affectedRows: 0 }, []];
        }
        if (s.startsWith('SELECT version, name FROM `schema_migrations`')) {
          return [state.appliedMigrations, []];
        }
        const createTbl = s.match(/^CREATE TABLE IF NOT EXISTS `([A-Za-z0-9_]+)`/i);
        if (createTbl) {
          state.tables.add(createTbl[1]);
          const cols = new Set();
          for (const m of s.matchAll(/^\s*`?([a-z][a-z0-9_]*)`?\s+(?:BIGINT|INT|TINYINT|VARCHAR|DECIMAL|TEXT|DATETIME)/gim)) {
            cols.add(m[1]);
          }
          state.columnsByTable.set(createTbl[1], cols);
        }
        const createIdx = s.match(/^CREATE (?:UNIQUE )?INDEX `([A-Za-z0-9_]+)` ON `([A-Za-z0-9_]+)`/i);
        if (createIdx) {
          if (!state.indexesByTable.has(createIdx[2])) state.indexesByTable.set(createIdx[2], new Set());
          state.indexesByTable.get(createIdx[2]).add(createIdx[1]);
        }
        if (/^ALTER TABLE\b/i.test(s)) {
          assert.equal(/\bADD COLUMN IF NOT EXISTS\b/i.test(s), false, 'Must rewrite ADD COLUMN IF NOT EXISTS for MySQL 8 compatibility');
        }
        return [{ affectedRows: 1 }, []];
      },
      async end() {},
    };

    // Pass 1: fresh MySQL instance where newjewel does not exist yet
    const init1 = await ensureDatabaseAndSchema({
      runMigrations: true,
      logger: { log: () => {} },
      connectionFactory: async () => mockConn,
    });

    assert.equal(init1.database, 'newjewel');
    assert.equal(init1.createdDatabase, true);
    assert.equal(init1.schemaApplied, true);
    assert.ok(state.tables.has('companies'));
    assert.ok(state.tables.has('customer_saving_accounts'));
    assert.ok(state.tables.has('non_stock_orders'));
    assert.ok(state.appliedMigrations.some((m) => m.version === '001'));
    assert.ok(state.appliedMigrations.some((m) => m.version === '006'));

    // Pass 2: existing populated DB -> must NOT recreate DB, re-run schema.sql, or delete data
    const init2 = await ensureDatabaseAndSchema({
      runMigrations: true,
      logger: { log: () => {} },
      connectionFactory: async () => mockConn,
    });

    assert.equal(init2.createdDatabase, false);
    assert.equal(init2.schemaApplied, false);
    assert.deepEqual(init2.appliedMigrations, []);
  });

  test('applySqlScriptSafely strips hardcoded USE newjewel and skips existing columns/indexes', async () => {
    const ran = [];
    const fakeConn = {
      async execute(sql, params) {
        if (sql.includes('information_schema.columns')) {
          return [[{ cnt: params[2] === 'existing_col' ? 1 : 0 }], []];
        }
        if (sql.includes('information_schema.statistics')) {
          return [[{ cnt: params[2] === 'idx_existing' ? 1 : 0 }], []];
        }
        return [[], []];
      },
      async query(sql) {
        ran.push(sql.replace(/\s+/g, ' ').trim());
        return [{}, []];
      },
    };

    const sql = `
      CREATE DATABASE IF NOT EXISTS newjewel;
      USE newjewel;
      CREATE INDEX idx_existing ON ornaments (ornament_code);
      CREATE INDEX idx_new ON ornaments (huid);
      ALTER TABLE sales_invoices
        ADD COLUMN IF NOT EXISTS existing_col INT DEFAULT 0,
        ADD COLUMN IF NOT EXISTS new_col VARCHAR(64) NULL;
    `;
    await applySqlScriptSafely(fakeConn, sql, 'custom_jewelflow_db');

    assert.equal(ran.some((s) => /^USE\b/i.test(s)), false);
    assert.equal(ran.some((s) => /^CREATE DATABASE\b/i.test(s)), false);
    assert.equal(ran.some((s) => s.includes('idx_existing')), false);
    assert.ok(ran.some((s) => s.includes('idx_new')));
    const alterStmt = ran.find((s) => s.startsWith('ALTER TABLE'));
    assert.ok(alterStmt);
    assert.equal(alterStmt.includes('existing_col'), false);
    assert.ok(alterStmt.includes('ADD COLUMN `new_col` VARCHAR(64) NULL'));
    assert.equal(splitSqlStatements("SELECT ';'; SELECT 2;").length, 2);
  });

  test('verifies MySQL2/Promise TCP wire-protocol connection & testConnection() check', async () => {
    let dbCreatedOverWire = false;
    const originalPool = getPool();
    let wirePool = null;

    const srv = mysql.createServer((conn) => {
      conn.on('error', () => {});
      conn.serverHandshake({
        protocolVersion: 10,
        serverVersion: '8.0.36',
        connectionId: 42,
        statusFlags: 2,
        characterSet: 33,
        capabilityFlags: 0xffffff,
        authCallback: (auth, cb) => {
          conn.sequenceId = 2;
          if (auth?.database === 'newjewel' && !dbCreatedOverWire) {
            cb(null, { code: 1049, message: "Unknown database 'newjewel'" });
            return;
          }
          cb(null);
        },
      });
      conn.on('init_db', (schemaName) => {
        conn.sequenceId = 1;
        if (schemaName === 'newjewel' && !dbCreatedOverWire) {
          conn.writeError({ code: 1049, message: "Unknown database 'newjewel'" });
        } else {
          conn.writeOk();
        }
      });
      conn.on('query', (sql) => {
        conn.sequenceId = 1;
        if (/CREATE DATABASE IF NOT EXISTS `newjewel`/i.test(sql)) {
          dbCreatedOverWire = true;
          conn.writeOk();
        } else if (/^USE\s+`?newjewel`?;?$/i.test(sql.trim())) {
          if (!dbCreatedOverWire) {
            conn.writeError({ code: 1049, message: "Unknown database 'newjewel'" });
          } else {
            conn.writeOk();
          }
        } else if (sql.includes('SELECT 1 AS ok')) {
          conn.writeColumns([
            {
              catalog: 'def',
              schema: 'newjewel',
              table: '',
              orgTable: '',
              name: 'ok',
              orgName: 'ok',
              characterSet: 63,
              columnLength: 11,
              columnType: 8,
              flags: 0,
              decimals: 0,
            },
          ]);
          conn.writeTextRow([1]);
          conn.writeEof();
        } else {
          conn.writeOk();
        }
      });
    });

    await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
    const port = srv._server.address().port;

    try {
      // 1. Verify raw connection before CREATE DATABASE sees ER_BAD_DB_ERROR (Unknown database 'newjewel')
      await assert.rejects(
        async () => {
          const badConn = await mp.createConnection({
            host: '127.0.0.1',
            port,
            user: 'root',
            database: 'newjewel',
          });
          await badConn.end();
        },
        /Unknown database 'newjewel'/
      );

      // 2. Connect without database, create newjewel safely, switch database via USE
      const adminConn = await mp.createConnection({ host: '127.0.0.1', port, user: 'root' });
      await adminConn.query('CREATE DATABASE IF NOT EXISTS `newjewel` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
      await adminConn.query('USE `newjewel`');
      const [pingRows] = await adminConn.query('SELECT 1 AS ok');
      assert.equal(Number(pingRows[0].ok), 1);
      await adminConn.end();

      // 3. Connect mysql2/promise pool targeting newjewel and verify testConnection()
      wirePool = mp.createPool({ host: '127.0.0.1', port, user: 'root', database: 'newjewel' });
      const adapterPool = {
        async execute(sql, params) {
          return wirePool.query(sql, params);
        },
        getConnection() {
          return wirePool.getConnection();
        },
      };
      setPool(adapterPool);
      const ok = await testConnection();
      assert.equal(ok, true);
    } finally {
      setPool(originalPool);
      if (wirePool) {
        await wirePool.end().catch(() => {});
      }
      await new Promise((resolve) => srv.close(resolve));
    }
  });

  test('strips missing AFTER columns in ALTER TABLE and ensures Customer Vault tables on existing DBs', async () => {
    const state = {
      tables: new Set(['companies', 'ornaments', 'ornament_images', 'customers', 'customer_saving_accounts', 'customer_jewellery']),
      columnsByTable: new Map([
        ['ornaments', new Set(['id', 'name', 'gross_weight', 'net_weight', 'stone_weight', 'huid'])],
        ['ornament_images', new Set(['id', 'ornament_id', 'file_path', 'is_primary'])],
        ['customers', new Set(['id', 'customer_code', 'full_name', 'mobile', 'notes'])],
        ['customer_saving_accounts', new Set(['id', 'account_no', 'notes'])],
        ['customer_jewellery', new Set(['id', 'customer_id', 'ornament_id', 'invoice_id', 'acquired_date', 'purchase_value', 'status'])],
      ]),
      indexesByTable: new Map(),
      appliedMigrations: [
        { version: '001', name: '001_initial_136_tables' },
        { version: '002', name: '002_rate_data_source' },
        { version: '003', name: '003_jamnagar_live_rates' },
        { version: '004', name: '004_jamnagar_verified_market_rate' },
        { version: '005', name: '005_live_market_movement_and_timestamps' },
        { version: '006', name: '006_non_stock_billing_and_customer_savings' },
        { version: '007', name: '007_ornament_and_pos_bill_columns' },
        { version: '008', name: '008_savings_jewellery_orders' },
        { version: '009', name: '009_bansi_jewellers_and_demo_cap' },
        { version: '010', name: '010_customer_aadhaar_part1' },
        { version: '011', name: '011_part2a_updates' },
      ],
      executedSql: [],
    };

    const mockConn = {
      async execute(sql, params = []) {
        const s = String(sql).replace(/\s+/g, ' ').trim();
        state.executedSql.push(s);
        if (s.includes('FROM information_schema.schemata')) return [[{ SCHEMA_NAME: 'newjewel' }], []];
        if (s.includes('FROM information_schema.tables')) {
          const literalMatch = s.match(/table_name\s*=\s*'([^']+)'/i);
          const tbl = params[1] || literalMatch?.[1];
          return [[{ cnt: state.tables.has(tbl) ? 1 : 0 }], []];
        }
        if (s.includes('FROM information_schema.columns')) {
          const [, tbl, col] = params;
          return [[{ cnt: state.columnsByTable.get(tbl)?.has(col) ? 1 : 0 }], []];
        }
        if (s.includes('FROM information_schema.statistics')) {
          const [, tbl, idx] = params;
          return [[{ cnt: state.indexesByTable.get(tbl)?.has(idx) ? 1 : 0 }], []];
        }
        if (s.includes('SELECT COUNT(*) AS cnt FROM `customer_vault_items`')) {
          return [[{ cnt: 0 }], []];
        }
        if (s.includes('INSERT IGNORE INTO `schema_migrations`')) {
          state.appliedMigrations.push({ version: params[0], name: params[1] });
          return [{ affectedRows: 1 }, []];
        }
        return [[], []];
      },
      async query(sql) {
        const s = String(sql).replace(/\s+/g, ' ').trim();
        state.executedSql.push(s);
        if (s.startsWith('SELECT version, name FROM `schema_migrations`')) {
          return [state.appliedMigrations, []];
        }
        const createTbl = s.match(/^CREATE TABLE IF NOT EXISTS `([A-Za-z0-9_]+)`/i);
        if (createTbl) {
          state.tables.add(createTbl[1]);
          if (!state.columnsByTable.has(createTbl[1])) state.columnsByTable.set(createTbl[1], new Set());
        }
        const alterCol = s.match(/^ALTER TABLE `([A-Za-z0-9_]+)` ADD COLUMN `([A-Za-z0-9_]+)`/i);
        if (alterCol) {
          // Verify brittle AFTER remarks was stripped because remarks didn't exist on ornaments
          if (alterCol[1] === 'ornaments' && alterCol[2] === 'is_demo') {
            assert.equal(s.includes('AFTER `remarks`'), false, 'Should strip missing AFTER column to avoid ER_BAD_FIELD_ERROR');
          }
          if (!state.columnsByTable.has(alterCol[1])) state.columnsByTable.set(alterCol[1], new Set());
          state.columnsByTable.get(alterCol[1]).add(alterCol[2]);
        }
        return [{ affectedRows: 1 }, []];
      },
      async end() {},
    };

    const res = await ensureDatabaseAndSchema({
      runMigrations: true,
      logger: { log: () => {} },
      connectionFactory: async () => mockConn,
    });

    assert.ok(res.appliedMigrations.includes('012_part2b_updates.sql'));
    assert.ok(state.tables.has('customer_vault_items'));
    assert.ok(state.tables.has('customer_vault_transactions'));
    assert.ok(state.tables.has('customer_order_history'));
    assert.ok(state.columnsByTable.get('ornaments').has('is_demo'));
    assert.ok(state.columnsByTable.get('ornaments').has('size'));
  });

  test('crmModel.listVaultItems auto-heals ER_NO_SUCH_TABLE without returning 503', async () => {
    const { listVaultItems } = await import('../models/crmModel.js');
    const originalPool = getPool();
    let hasVaultTable = false;

    const mockPool = {
      async execute(sql, params = []) {
        const s = String(sql).replace(/\s+/g, ' ').trim();
        if (s.includes('FROM customer_vault_items v')) {
          if (!hasVaultTable) {
            const err = new Error("Table 'newjewel.customer_vault_items' doesn't exist");
            err.code = 'ER_NO_SUCH_TABLE';
            throw err;
          }
          return [[], []];
        }
        if (s.includes('FROM information_schema.tables')) {
          const tbl = params[1];
          const exists = tbl === 'customer_vault_items' || tbl === 'customer_vault_transactions' || tbl === 'customer_order_history' ? hasVaultTable : false;
          return [[{ cnt: exists ? 1 : 0 }], []];
        }
        if (s.startsWith('CREATE TABLE IF NOT EXISTS `customer_vault_items`')) {
          hasVaultTable = true;
          return [{ affectedRows: 0 }, []];
        }
        return [[], []];
      },
      async query(sql) {
        const s = String(sql).replace(/\s+/g, ' ').trim();
        if (s.startsWith('CREATE TABLE IF NOT EXISTS `customer_vault_items`')) {
          hasVaultTable = true;
        }
        return [{ affectedRows: 0 }, []];
      },
    };

    setPool(mockPool);
    try {
      const result = await listVaultItems({});
      assert.equal(hasVaultTable, true);
      assert.deepEqual(result.items, []);
      assert.equal(result.summary.totalItems, 0);
    } finally {
      setPool(originalPool);
    }
  });

  test('ornamentsModel.createOrnamentWithBom auto-heals ER_BAD_FIELD_ERROR (Unknown column size) and saves ornament', async () => {
    const { createOrnamentWithBom } = await import('../models/ornamentsModel.js');
    const originalPool = getPool();
    let hasSizeColumn = false;
    let insertedOrnamentParams = null;

    const execFn = async (sql, params = []) => {
      const s = String(sql).replace(/\s+/g, ' ').trim();
      if (s.includes('FROM purities WHERE id = ?')) {
        return [[{ fineness: 0.916, code: '22K' }], []];
      }
      if (s.includes('FROM metal_rates mr')) {
        return [[{ rate_per_gram: 7500 }], []];
      }
      if (s.includes('FROM warehouses WHERE branch_id = ?')) {
        return [[{ id: 1 }], []];
      }
      if (s.includes('SELECT COALESCE(MAX(id), 0) + 1')) {
        return [[{ nxt: 1 }], []];
      }
      if (s.includes('FROM numbering_sequences')) {
        return [[], []];
      }
      if (s.includes('FROM information_schema.tables')) {
        return [[{ cnt: 1 }], []];
      }
      if (s.includes('FROM information_schema.columns')) {
        const col = params[2];
        if (params[1] === 'ornaments' && ['size', 'making_per_gm', 'hallmark_charge', 'other_cost', 'item_discount', 'remarks'].includes(col)) {
          return [[{ cnt: hasSizeColumn ? 1 : 0 }], []];
        }
        return [[{ cnt: 1 }], []];
      }
      if (s.includes('FROM information_schema.statistics')) {
        return [[{ cnt: 1 }], []];
      }
      if (s.startsWith('INSERT INTO ornaments (')) {
        if (!hasSizeColumn) {
          const err = new Error("Unknown column 'size' in 'field list'");
          err.code = 'ER_BAD_FIELD_ERROR';
          throw err;
        }
        insertedOrnamentParams = params;
        return [{ insertId: 42, affectedRows: 1 }, []];
      }
      if (s.includes('FROM ornaments o') && s.includes('WHERE o.id = ?')) {
        return [[{ id: 42, ornament_code: 'ORN-2026-001', name: 'Healed Ring', size: 'Ring 15', making_per_gm: 500, making_cost: 2500 }], []];
      }
      return [[{ insertId: 1, affectedRows: 1 }], []];
    };

    const queryFn = async (sql) => {
      const s = String(sql).replace(/\s+/g, ' ').trim();
      if (/^ALTER TABLE `ornaments` ADD COLUMN `size`/i.test(s)) {
        hasSizeColumn = true;
      }
      return [{ affectedRows: 1 }, []];
    };

    const mockPool = {
      execute: execFn,
      query: queryFn,
      getConnection: async () => ({
        beginTransaction: async () => {},
        commit: async () => {},
        rollback: async () => {},
        release: () => {},
        execute: execFn,
        query: queryFn,
      }),
    };

    setPool(mockPool);
    try {
      const created = await createOrnamentWithBom({
        body: {
          name: 'Healed Ring',
          categoryId: 1,
          metalId: 1,
          purityId: 2,
          size: 'Ring 15',
          grossWeight: 5.2,
          netWeight: 5.0,
          makingPerGm: 500,
        },
        user: { id: 1, fullName: 'Ankitbhai Soni', branchId: 1 },
      });
      assert.equal(hasSizeColumn, true);
      assert.ok(Array.isArray(insertedOrnamentParams));
      assert.ok(insertedOrnamentParams.includes('Ring 15'));
      assert.equal(created.size, 'Ring 15');
    } finally {
      setPool(originalPool);
    }
  });

  test('salesModel.createPosInvoice persists size, hsn_code, and making_per_gm for Non-Stock billing', async () => {
    const { createPosInvoice } = await import('../models/salesModel.js');
    const originalPool = getPool();
    let invoiceItemInsert = null;
    let nonStockInsert = null;

    const execFn = async (sql, params = []) => {
      const s = String(sql).replace(/\s+/g, ' ').trim();
      if (s.includes('FROM customers WHERE id = ?')) {
        return [[{ id: 7, full_name: 'Ankitbhai Soni', mobile: '9820112233', city: 'Jamnagar', gstin: '', advance_balance: 0 }], []];
      }
      if (s.includes('FROM tax_configs WHERE hsn_code')) {
        return [[{ cgst_rate: 1.5, sgst_rate: 1.5, igst_rate: 3.0 }], []];
      }
      if (s.includes('FROM numbering_sequences')) {
        return [[], []];
      }
      if (s.includes('SELECT COALESCE(MAX(id), 0) + 1')) {
        return [[{ nxt: 1 }], []];
      }
      if (s.includes('FROM sales_invoices WHERE id = ?')) {
        return [[{ id: 101, invoice_no: 'INV-2026-001', customer_id: 7, branch_id: 1, total_amount: 1030 }], []];
      }
      if (s.startsWith('INSERT INTO sales_invoice_items (')) {
        invoiceItemInsert = { sql: s, params };
        return [{ insertId: 501, affectedRows: 1 }, []];
      }
      if (s.startsWith('INSERT INTO non_stock_orders (')) {
        nonStockInsert = { sql: s, params };
        return [{ insertId: 601, affectedRows: 1 }, []];
      }
      if (s.includes('FROM sales_invoice_items sii')) {
        return [[{ id: 501, ornament_name: 'Custom Bangle', size: '2.4 in', hsn_code: '7114', making_per_gm: 150 }], []];
      }
      if (s.includes('FROM non_stock_orders nso')) {
        return [[{ id: 601, order_no: 'NSO-2026-001', size: '2.4 in', hsn_code: '7114', making_per_gm: 150 }], []];
      }
      if (s.includes('FROM companies WHERE id = 1')) {
        return [[{ id: 1, name: 'Bansi Jewellers' }], []];
      }
      if (s.includes('FROM branches WHERE id = ?')) {
        return [[{ id: 1, name: 'Jamnagar Showroom' }], []];
      }
      if (s.includes('FROM accounts WHERE code = ?')) {
        return [[{ id: 10, code: params[0], name: `Account ${params[0]}` }], []];
      }
      if (s.includes('FROM journal_entries') || s.includes('FROM payments') || s.includes('FROM old_gold_exchanges') || s.includes('FROM invoice_saving_adjustments') || s.includes('FROM stock_transactions') || s.includes('FROM digital_certificates')) {
        return [[], []];
      }
      if (/^SELECT\b/i.test(s)) {
        return [[], []];
      }
      return [{ insertId: 1, affectedRows: 1 }, []];
    };

    const queryFn = async () => [[], []];
    const mockPool = {
      execute: execFn,
      query: queryFn,
      getConnection: async () => ({
        beginTransaction: async () => {},
        commit: async () => {},
        rollback: async () => {},
        release: () => {},
        execute: execFn,
        query: queryFn,
      }),
    };

    setPool(mockPool);
    try {
      await createPosInvoice(
        {
          customerId: 7,
          branchId: 1,
          items: [
            {
              isNonStock: true,
              itemName: 'Custom Bangle',
              categoryName: 'Bangle',
              hsnCode: '7114',
              metalName: 'Silver',
              purityName: '925S',
              size: '2.4 in',
              grossWeight: 32,
              netWeight: 30,
              quantity: 1,
              lockedRate: 100,
              makingPerGm: 150,
              hallmarkCharge: 50,
              otherCharges: 80,
              gstRate: 3,
              remarks: 'Made to Order',
              orderStatus: 'Ordered',
            },
          ],
          payments: [{ mode: 'Cash', amount: 1000 }],
        },
        { id: 1, fullName: 'Ankitbhai Soni', branchId: 1 }
      );

      assert.ok(invoiceItemInsert, 'sales_invoice_items INSERT should run');
      assert.ok(invoiceItemInsert.sql.includes('making_per_gm'));
      assert.ok(invoiceItemInsert.sql.includes('hsn_code'));
      assert.ok(invoiceItemInsert.sql.includes('size'));
      assert.ok(invoiceItemInsert.params.includes('2.4 in'));
      assert.ok(invoiceItemInsert.params.includes('7114'));
      assert.ok(invoiceItemInsert.params.includes(150));
      assert.ok(invoiceItemInsert.params.includes(4500));

      assert.ok(nonStockInsert, 'non_stock_orders INSERT should run');
      assert.ok(nonStockInsert.sql.includes('hsn_code'));
      assert.ok(nonStockInsert.sql.includes('size'));
      assert.ok(nonStockInsert.sql.includes('making_per_gm'));
      assert.ok(nonStockInsert.params.includes('2.4 in'));
      assert.ok(nonStockInsert.params.includes('7114'));
      assert.ok(nonStockInsert.params.includes(150));
      assert.ok(nonStockInsert.params.includes(4500));
    } finally {
      setPool(originalPool);
    }
  });

  test('migration 010_customer_aadhaar_part1.sql rewrites ADD INDEX properly (never ADD COLUMN INDEX) and executes exactly once', async () => {
    const { readFileSync } = await import('node:fs');
    const pathMod = await import('node:path');
    const { fileURLToPath } = await import('node:url');
    const testDir = pathMod.dirname(fileURLToPath(import.meta.url));
    const sql010 = readFileSync(pathMod.resolve(testDir, '../../database/migrations/010_customer_aadhaar_part1.sql'), 'utf8');

    const executed = [];
    const cols = new Set(['id', 'customer_code', 'full_name', 'pan', 'gstin']);
    const idxs = new Set();
    const fakeConn = {
      async execute(sql, params = []) {
        if (sql.includes('information_schema.columns')) {
          return [[{ cnt: cols.has(params[2]) ? 1 : 0 }], []];
        }
        if (sql.includes('information_schema.statistics')) {
          return [[{ cnt: idxs.has(params[2]) ? 1 : 0 }], []];
        }
        return [[], []];
      },
      async query(sql) {
        const s = String(sql).replace(/\s+/g, ' ').trim();
        executed.push(s);
        assert.equal(/ADD\s+COLUMN\s+`?INDEX`?/i.test(s), false, `Must never rewrite ADD INDEX into ADD COLUMN INDEX: ${s}`);
        assert.equal(/\bIF\s+NOT\s+EXISTS\b/i.test(s) && /^ALTER\s+TABLE/i.test(s), false, `Must produce MySQL 8 compatible ALTER TABLE: ${s}`);
        if (s.includes('ADD COLUMN `aadhaar`')) cols.add('aadhaar');
        if (s.includes('ADD INDEX `idx_customers_aadhaar`')) idxs.add('idx_customers_aadhaar');
        return [{ affectedRows: 1 }, []];
      },
    };

    // Pass 1: applies aadhaar column and index cleanly while preserving PAN & skipping runner-owned schema_migrations self-insert
    await applySqlScriptSafely(fakeConn, sql010, 'newjewel', { skipMigrationSelfInsert: true });
    assert.ok(cols.has('pan'), 'Existing PAN column must remain untouched');
    assert.ok(cols.has('aadhaar'), 'Aadhaar column must be added');
    assert.ok(idxs.has('idx_customers_aadhaar'), 'Aadhaar index must be added');
    const alterStmts = executed.filter((s) => /^ALTER\s+TABLE/i.test(s));
    assert.equal(alterStmts.length, 2);

    // Pass 2: idempotent replay executes zero ALTER statements
    executed.length = 0;
    await applySqlScriptSafely(fakeConn, sql010, 'newjewel', { skipMigrationSelfInsert: true });
    assert.equal(executed.filter((s) => /^ALTER\s+TABLE/i.test(s)).length, 0);
  });

  test('failed migration throws clear error, is not recorded, and stops retry loop in ensureSchemaReadyIfPending', async () => {
    const {
      ensureSchemaReadyIfPending,
      getSchemaFatalError,
      resetSchemaReadyStateForTests,
    } = await import('../config/database.js');
    resetSchemaReadyStateForTests();
    let lockReleased = false;
    let recordedMigrations = 0;

    const failConn = {
      async execute(sql) {
        const s = String(sql);
        if (s.includes('GET_LOCK')) return [[{ acquired: 1 }], []];
        if (s.includes('RELEASE_LOCK')) {
          lockReleased = true;
          return [[{ released: 1 }], []];
        }
        if (s.includes('information_schema.schemata')) return [[{ SCHEMA_NAME: 'newjewel' }], []];
        if (s.includes('information_schema.tables')) return [[{ cnt: 1 }], []];
        if (s.includes('information_schema.columns')) return [[{ cnt: 0 }], []];
        if (s.includes('INSERT IGNORE INTO `schema_migrations`')) {
          recordedMigrations += 1;
        }
        return [[], []];
      },
      async query(sql) {
        const s = String(sql);
        if (s.startsWith('SELECT version, name FROM `schema_migrations`')) {
          return [[{ version: '001', name: '001_initial_136_tables' }], []];
        }
        if (/^ALTER TABLE/i.test(s)) {
          throw new Error('Simulated MySQL syntax error during migration');
        }
        return [[], []];
      },
      async end() {},
    };

    try {
      await assert.rejects(
        () =>
          ensureDatabaseAndSchema({
            runMigrations: true,
            logger: { log: () => {} },
            connectionFactory: async () => failConn,
          }),
        /Migration ".*" failed on "newjewel": Simulated MySQL syntax error/
      );
      assert.equal(lockReleased, true, 'Advisory lock must always be released on error');
      assert.equal(recordedMigrations, 0, 'Failed migration must never be recorded as applied');
      assert.ok(getSchemaFatalError(), 'Fatal error must be retained to prevent retry loop');

      await assert.rejects(
        () => ensureSchemaReadyIfPending({ logger: { log: () => {} }, connectionFactory: async () => failConn }),
        /Simulated MySQL syntax error/
      );
    } finally {
      resetSchemaReadyStateForTests();
    }
  });

  test('ornamentsModel supports safe delete (unused), 409 block (linked), and archive preserving history', async () => {
    const {
      archiveOrnament,
      deleteUnusedOrnament,
      getOrnamentUsageSummary,
    } = await import('../models/ornamentsModel.js');
    const originalPool = getPool();
    const state = {
      ornaments: new Map([
        [10, { id: 10, ornament_code: 'ORN-2026-010', name: 'Unused Ring', barcode: '890412001010', huid: 'AB1234', status: 'Available', branch_id: 1, is_archived: 0, gross_weight: 5, net_weight: 5, selling_price: 45000 }],
        [11, { id: 11, ornament_code: 'ORN-2026-011', name: 'Linked Bangle', barcode: '890412001011', huid: 'CD5678', status: 'Sold', branch_id: 1, is_archived: 0, gross_weight: 20, net_weight: 20, selling_price: 180000 }],
      ]),
      salesLinks: new Set([11]),
      audits: [],
    };

    const execFn = async (sql, params = []) => {
      const s = String(sql).replace(/\s+/g, ' ').trim();
      if (s.includes('FROM information_schema.tables')) return [[{ cnt: 1 }], []];
      if (s.startsWith('SELECT') && s.includes('FROM ornaments WHERE id = ?')) {
        const row = state.ornaments.get(Number(params[0]));
        return [row ? [row] : [], []];
      }
      if (s.includes('FROM sales_invoice_items WHERE')) {
        return [[{ cnt: state.salesLinks.has(Number(params[0])) ? 1 : 0 }], []];
      }
      if (s.startsWith('SELECT COUNT(*) AS cnt FROM ')) {
        return [[{ cnt: 0 }], []];
      }
      if (s.startsWith('SELECT file_path FROM ornament_images')) {
        return [[], []];
      }
      if (s.startsWith('UPDATE ornaments SET is_archived = 1')) {
        const row = state.ornaments.get(Number(params[1]));
        if (row) {
          row.is_archived = 1;
          row.status = 'Archived';
          row.archived_by = params[0];
        }
        return [{ affectedRows: row ? 1 : 0 }, []];
      }
      if (s.startsWith('DELETE FROM ornaments WHERE id = ?')) {
        const deleted = state.ornaments.delete(Number(params[0]));
        return [{ affectedRows: deleted ? 1 : 0 }, []];
      }
      if (s.startsWith('INSERT INTO audit_logs')) {
        state.audits.push({ action: params[3], ref: params[5] });
        return [{ insertId: state.audits.length, affectedRows: 1 }, []];
      }
      return [{ insertId: 1, affectedRows: 1 }, []];
    };

    const mockPool = {
      execute: execFn,
      query: execFn,
      getConnection: async () => ({
        beginTransaction: async () => {},
        commit: async () => {},
        rollback: async () => {},
        release: () => {},
        execute: execFn,
        query: execFn,
      }),
    };

    setPool(mockPool);
    try {
      const user = { id: 1, fullName: 'Ankitbhai Soni', roleCode: 'OWNER', permissions: ['view', 'create', 'update', 'delete'] };

      // 1. Usage check
      const u10 = await getOrnamentUsageSummary(10);
      assert.equal(u10.canDelete, true);
      const u11 = await getOrnamentUsageSummary(11);
      assert.equal(u11.canDelete, false);
      assert.ok(u11.links.some((l) => l.key === 'sales_invoices'));

      // 2. Linked ornament delete blocked with ORNAMENT_LINKED
      const blocked = await deleteUnusedOrnament(11, { user, ipAddress: '127.0.0.1' });
      assert.equal(blocked.linkedError?.code, 'ORNAMENT_LINKED');
      assert.ok(state.ornaments.has(11), 'Linked ornament must never be permanently deleted');

      // 3. Linked ornament archive preserves record & barcode
      const archived = await archiveOrnament(11, { reason: 'Retired design', user, ipAddress: '127.0.0.1' });
      assert.equal(archived.ok, true);
      assert.equal(archived.isArchived, true);
      assert.equal(state.ornaments.get(11).status, 'Archived');
      assert.equal(state.ornaments.get(11).barcode, '890412001011');

      // 4. Re-archiving is idempotent
      const archivedAgain = await archiveOrnament(11, { reason: 'Retired design', user, ipAddress: '127.0.0.1' });
      assert.equal(archivedAgain.alreadyArchived, true);

      // 5. Unused ornament permanently deleted
      const deleted = await deleteUnusedOrnament(10, { user, ipAddress: '127.0.0.1' });
      assert.equal(deleted.ok, true);
      assert.equal(state.ornaments.has(10), false);
      assert.ok(state.audits.some((a) => a.action === 'ARCHIVE_ORNAMENT'));
      assert.ok(state.audits.some((a) => a.action === 'DELETE_ORNAMENT'));
    } finally {
      setPool(originalPool);
    }
  });
});
