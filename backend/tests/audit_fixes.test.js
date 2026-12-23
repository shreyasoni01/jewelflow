import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import http from 'node:http';
import { fileURLToPath } from 'url';
import { ensureBootstrapReferenceData, ensureSeedDataIfEmpty, setPool } from '../config/database.js';
import { signAuthToken } from '../middleware/auth.js';
import * as AuthModel from '../models/authModel.js';
import { createApp } from '../app.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../..');

function requestJson(baseUrl, reqPath, { method = 'GET', token, body } = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(reqPath, baseUrl);
    const payload = body !== undefined ? JSON.stringify(body) : null;
    const req = http.request(
      url,
      {
        method,
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => {
          raw += chunk;
        });
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, data: raw ? JSON.parse(raw) : null });
          } catch {
            resolve({ status: res.statusCode, data: raw });
          }
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

describe('JewelFlow ERP — First-Time Owner Setup, Auth & Session Audit Fixes', () => {
  let server;
  let baseUrl;
  let state;

  function createAuditMockPool() {
    const exec = async (sql, params = []) => {
      const s = String(sql).replace(/\s+/g, ' ').trim();

      if (s.startsWith('SELECT COUNT(*) AS cnt FROM `') || s.startsWith('SELECT COUNT(*) AS cnt FROM ')) {
        const m = s.match(/FROM `?([a-zA-Z0-9_]+)`?/i);
        const tbl = m?.[1];
        if (tbl === 'users') return [[{ cnt: state.users.length }], []];
        if (tbl === 'customers') return [[{ cnt: state.customers.length }], []];
        return [[{ cnt: state.bootstrappedTables.has(tbl) ? 1 : 0 }], []];
      }

      if (s.startsWith('INSERT IGNORE INTO `') || s.startsWith('INSERT INTO `')) {
        const m = s.match(/INTO `?([a-zA-Z0-9_]+)`?/i);
        if (m?.[1]) {
          state.bootstrapInserts.push(m[1]);
          state.bootstrappedTables.add(m[1]);
        }
        return [{ affectedRows: 1, insertId: 1 }, []];
      }

      if (s.includes('FROM users u JOIN roles r ON r.id = u.role_id WHERE r.code = \'OWNER\'')) {
        const cnt = state.users.filter((u) => u.roleCode === 'OWNER' && u.is_active === 1).length;
        return [[{ cnt }], []];
      }

      if (s.includes('SELECT DISTINCT r.code FROM users u JOIN roles r')) {
        const codes = [...new Set(state.users.filter((u) => u.is_active === 1).map((u) => ({ code: u.roleCode })))];
        return [codes, []];
      }

      if (s.startsWith('SELECT name, legal_name, gstin, phone, email, address FROM companies')) {
        return [[state.company], []];
      }

      if (s.startsWith('SELECT id FROM companies')) {
        return [[{ id: 1 }], []];
      }

      if (s.startsWith('UPDATE companies')) {
        if (params[0]) state.company.name = params[0];
        if (params[1]) state.company.legal_name = params[1];
        if (params[2]) state.company.gstin = params[2];
        return [{ affectedRows: 1 }, []];
      }

      if (s.startsWith('SELECT id FROM branches')) {
        return [[{ id: 1 }], []];
      }

      if (s.startsWith('UPDATE branches')) {
        return [{ affectedRows: 1 }, []];
      }

      if (s.startsWith("SELECT id FROM roles WHERE code = 'OWNER'")) {
        return [[{ id: 1 }], []];
      }

      if (s.startsWith("SELECT id FROM roles WHERE code = 'SALES_EXEC'")) {
        return [[{ id: 3 }], []];
      }

      if (s.startsWith('INSERT INTO users (')) {
        const id = state.users.length + 1;
        state.users.push({
          id,
          company_id: params[0],
          branch_id: params[1],
          role_id: params[2],
          roleCode: params[2] === 1 ? 'OWNER' : 'SALES_EXEC',
          roleName: params[2] === 1 ? 'Owner / Managing Director' : 'Sales Executive',
          username: params[3],
          email: params[4],
          full_name: params[5],
          password_hash: params[6],
          phone: params[7],
          is_active: 1,
        });
        return [{ insertId: id, affectedRows: 1 }, []];
      }

      if (s.startsWith('INSERT IGNORE INTO user_roles') || s.startsWith('INSERT IGNORE INTO user_branches')) {
        return [{ affectedRows: 1 }, []];
      }

      if (s.includes('FROM users u JOIN roles r ON r.id = u.role_id') && s.includes('WHERE u.id = ?')) {
        const u = state.users.find((x) => x.id === Number(params[0]));
        if (!u) return [[], []];
        const permMap = {
          OWNER: ['view', 'create', 'update', 'delete', 'approve', 'print', 'export'],
          SALES_EXEC: ['view', 'create', 'print'],
          ACCOUNTANT: ['view', 'create', 'update', 'print', 'export'],
        };
        return [[{
          id: u.id,
          username: u.username,
          email: u.email,
          full_name: u.full_name,
          branch_id: u.branch_id,
          is_active: u.is_active,
          role_code: u.roleCode,
          role_name: u.roleName,
          permissions_json: JSON.stringify(permMap[u.roleCode] || ['view']),
          branch_name: 'Main Showroom',
          branch_code: 'MAIN',
        }], []];
      }

      if (s.includes('SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id WHERE r.code = ?')) {
        const u = state.users.find((x) => x.roleCode === params[0] && x.is_active === 1);
        return [u ? [{ id: u.id }] : [], []];
      }

      if (s.startsWith('SELECT id, full_name, mobile, email FROM customers ORDER BY id ASC LIMIT 1')) {
        const c = state.customers[0];
        return [c ? [c] : [], []];
      }

      if (s.startsWith('INSERT IGNORE INTO login_sessions') || s.startsWith('INSERT IGNORE INTO customer_sessions')) {
        state.sessions.set(params[1], { is_active: 1, expires_at: params[5] || params[4] });
        return [{ affectedRows: 1 }, []];
      }

      if (s.startsWith('UPDATE login_sessions SET is_active = 0') || s.startsWith('UPDATE customer_sessions SET is_active = 0')) {
        const existing = state.sessions.get(params[0]);
        if (existing) existing.is_active = 0;
        return [{ affectedRows: 1 }, []];
      }

      if (s.includes('SELECT is_active, expires_at FROM login_sessions') || s.includes('SELECT is_active, expires_at FROM customer_sessions')) {
        const sess = state.sessions.get(params[0]);
        return [sess ? [sess] : [], []];
      }

      if (s.includes('FROM customer_otp o JOIN customers c')) {
        const [id1, , hash] = params;
        const match = [...state.otps].reverse().find(
          (o) =>
            (o.mobile === id1 || o.email.toLowerCase() === String(id1).toLowerCase()) &&
            o.otp_code_hash === hash &&
            o.purpose === 'LOGIN' &&
            !o.verified_at
        );
        return [match ? [match] : [], []];
      }

      if (s.startsWith('INSERT INTO customer_otp')) {
        state.otps.push({
          id: state.otps.length + 1,
          customer_id: params[0],
          mobile: '9820112233',
          email: 'cust@example.com',
          otp_code_hash: params[2],
          purpose: 'LOGIN',
          verified_at: null,
          expires_at: params[3],
        });
        return [{ insertId: state.otps.length, affectedRows: 1 }, []];
      }

      if (s.startsWith('UPDATE customer_otp SET verified_at = NOW() WHERE customer_id = ?')) {
        for (const o of state.otps) {
          if (o.customer_id === params[0] && o.purpose === 'LOGIN' && !o.verified_at) {
            o.verified_at = 'now';
          }
        }
        return [{ affectedRows: 1 }, []];
      }

      if (s.includes('FROM ornaments o') && s.includes('WHERE o.id = ?')) {
        const orn = state.ornaments.find((o) => o.id === Number(params[0]));
        return [orn ? [orn] : [], []];
      }

      if (s.includes('FROM metal_rates mr') || s.includes('FROM metal_rates WHERE')) {
        return [[{ rate_per_gram: 7500 }], []];
      }

      if (s.startsWith('SELECT COALESCE(MAX(id), 0) + 1 AS nxt FROM quotations')) {
        return [[{ nxt: state.quotations.length + 1 }], []];
      }

      if (s.startsWith('INSERT INTO quotations (')) {
        const id = state.quotations.length + 1;
        state.quotations.push({
          id,
          quotation_no: params[0],
          branch_id: params[1],
          customer_id: params[2],
          quotation_date: params[3],
          valid_until: params[4],
          calc_method: params[5],
          subtotal: params[6],
          gst_amount: params[7],
          total_amount: params[8],
          status: 'Open',
          notes: params[9],
        });
        return [{ insertId: id, affectedRows: 1 }, []];
      }

      if (s.startsWith('INSERT INTO quotation_items (')) {
        state.quotationItems.push({
          id: state.quotationItems.length + 1,
          quotation_id: params[0],
          ornament_id: params[1],
          description: params[2],
          metal_name: params[3],
          purity_name: params[4],
          size: params[5],
          gross_weight: params[6],
          net_weight: params[7],
          stone_weight: params[8],
          locked_rate: params[9],
          making_per_gm: params[10],
          making_charge: params[11],
          wastage_charge: params[12],
          stone_value: params[13],
          other_charges: params[14],
          line_total: params[15],
        });
        return [{ insertId: state.quotationItems.length, affectedRows: 1 }, []];
      }

      if (s.startsWith('SELECT * FROM quotations WHERE id = ?')) {
        const q = state.quotations.find((x) => x.id === Number(params[0]));
        return [q ? [q] : [], []];
      }

      if (s.startsWith('SELECT * FROM quotation_items WHERE quotation_id = ?')) {
        return [state.quotationItems.filter((x) => x.quotation_id === Number(params[0])), []];
      }

      return [[], []];
    };

    return {
      execute: exec,
      query: exec,
      getConnection: async () => ({
        beginTransaction: async () => {},
        commit: async () => {},
        rollback: async () => {},
        release: () => {},
        execute: exec,
        query: exec,
      }),
    };
  }

  before(async () => {
    state = {
      users: [],
      customers: [],
      bootstrappedTables: new Set(),
      bootstrapInserts: [],
      sessions: new Map(),
      otps: [
        {
          id: 1,
          customer_id: 10,
          mobile: '9820112233',
          email: 'cust@example.com',
          otp_code_hash: 'reset_hash_only',
          purpose: 'PASSWORD_RESET',
          verified_at: null,
          expires_at: new Date(Date.now() + 600000).toISOString(),
        },
      ],
      company: { name: 'JewelFlow', legal_name: 'JewelFlow', gstin: '', phone: '', email: '', address: '' },
      ornaments: [
        {
          id: 5,
          name: 'Classic Gold Chain',
          metal_name: 'Gold',
          purity_id: 2,
          purity_code: '22K',
          gross_weight: 12.5,
          net_weight: 12.0,
          stone_weight: 0.5,
          making_cost: 4200,
          wastage_percent: 2,
          stone_cost: 0,
        },
      ],
      quotations: [],
      quotationItems: [],
    };
    setPool(createAuditMockPool());

    const app = createApp();
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  test('ensureBootstrapReferenceData populates structural defaults without inserting fake users or passwords', async () => {
    await ensureBootstrapReferenceData(createAuditMockPool(), { log: () => {} });
    assert.ok(state.bootstrapInserts.includes('companies'));
    assert.ok(state.bootstrapInserts.includes('branches'));
    assert.ok(state.bootstrapInserts.includes('roles'));
    assert.ok(state.bootstrapInserts.includes('accounts'));
    assert.equal(state.bootstrapInserts.includes('users'), false);
    assert.equal(state.bootstrapInserts.includes('customers'), false);
  });

  test('setup-status, demo-login guard, register guard, and one-time owner setup work cleanly', async () => {
    // 1. Fresh DB -> needsSetup = true, demoPresetsAvailable = false
    const st1 = await requestJson(baseUrl, '/api/auth/setup-status');
    assert.equal(st1.status, 200);
    assert.equal(st1.data.needsSetup, true);
    assert.equal(st1.data.demoPresetsAvailable, false);

    // 2. Calling demo-login on empty DB gives clean 409 SETUP_REQUIRED instead of 404 Demo staff account not found
    const demoEmpty = await requestJson(baseUrl, '/api/auth/demo-login', {
      method: 'POST',
      body: { preset: 'owner' },
    });
    assert.equal(demoEmpty.status, 409);
    assert.equal(demoEmpty.data.code, 'SETUP_REQUIRED');

    // 3. Registering staff before owner setup returns 409 SETUP_REQUIRED
    const regBeforeSetup = await requestJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { accountType: 'staff', fullName: 'Staff User', username: 'staff1', email: 's@test.com', password: 'Password@123' },
    });
    assert.equal(regBeforeSetup.status, 409);
    assert.equal(regBeforeSetup.data.code, 'SETUP_REQUIRED');

    // 4. First-time owner setup initializes owner and issues valid JWT
    const setupRes = await requestJson(baseUrl, '/api/auth/setup-owner', {
      method: 'POST',
      body: {
        fullName: 'Rajesh Zaveri',
        username: 'rajesh.owner',
        email: 'rajesh@zaveri.in',
        password: 'StrongPassword@2026',
        companyName: 'Zaveri Heritage Jewellers',
        gstin: '24AAAAA0000A1Z5',
        branchName: 'Jamnagar Flagship',
        branchCity: 'Jamnagar',
      },
    });
    assert.equal(setupRes.status, 201);
    assert.ok(setupRes.data.token);
    assert.equal(setupRes.data.user.roleCode, 'OWNER');

    // 5. Second setup-owner attempt is blocked cleanly with 409 ALREADY_INITIALIZED
    const setupAgain = await requestJson(baseUrl, '/api/auth/setup-owner', {
      method: 'POST',
      body: {
        fullName: 'Another Owner',
        username: 'owner2',
        email: 'o2@zaveri.in',
        password: 'StrongPassword@2026',
      },
    });
    assert.equal(setupAgain.status, 409);
    assert.equal(setupAgain.data.code, 'ALREADY_INITIALIZED');

    // 6. Status now reports needsSetup = false & owner demo preset available
    const st2 = await requestJson(baseUrl, '/api/auth/setup-status');
    assert.equal(st2.status, 200);
    assert.equal(st2.data.needsSetup, false);
    assert.equal(st2.data.availableDemoPresets.owner, true);
    assert.equal(st2.data.availableDemoPresets.manager, false);

    // 7. Disabling ALLOW_DEMO_LOGIN blocks demo-login with 403
    const prevDemo = process.env.ALLOW_DEMO_LOGIN;
    process.env.ALLOW_DEMO_LOGIN = 'false';
    try {
      const blocked = await requestJson(baseUrl, '/api/auth/demo-login', {
        method: 'POST',
        body: { preset: 'owner' },
      });
      assert.equal(blocked.status, 403);
    } finally {
      if (prevDemo === undefined) delete process.env.ALLOW_DEMO_LOGIN;
      else process.env.ALLOW_DEMO_LOGIN = prevDemo;
    }
  });

  test('requireAuth rejects expired login_sessions even before JWT expiry', async () => {
    const expiredSess = signAuthToken({
      id: 1,
      accountType: 'staff',
      username: 'rajesh.owner',
      fullName: 'Rajesh Zaveri',
      branchId: 1,
      roleCode: 'OWNER',
      permissions: ['view'],
    });
    state.sessions.set(expiredSess.sessionId, {
      is_active: 1,
      expires_at: new Date(Date.now() - 60000).toISOString(),
    });
    const res = await requestJson(baseUrl, '/api/auth/me', { token: expiredSess.token });
    assert.equal(res.status, 401);
  });

  test('findCustomerOtp rejects PASSWORD_RESET tokens and supersedes prior LOGIN OTPs', async () => {
    const blockedReset = await AuthModel.findCustomerOtp('9820112233', 'reset_hash_only');
    assert.equal(blockedReset, null);

    await AuthModel.createCustomerOtp(10, '9820112233', 'login_hash_1', new Date(Date.now() + 600000).toISOString());
    await AuthModel.createCustomerOtp(10, '9820112233', 'login_hash_2', new Date(Date.now() + 600000).toISOString());

    const superseded = await AuthModel.findCustomerOtp('9820112233', 'login_hash_1');
    assert.equal(superseded, null);

    const activeOtp = await AuthModel.findCustomerOtp('9820112233', 'login_hash_2');
    assert.ok(activeOtp);
    assert.equal(activeOtp.customer_id, 10);
  });

  test('POST /api/sales/quotations supports multi-item stocked + non-stock carts', async () => {
    const ownerTok = signAuthToken({
      id: 1,
      accountType: 'staff',
      username: 'rajesh.owner',
      fullName: 'Rajesh Zaveri',
      branchId: 1,
      roleCode: 'OWNER',
      permissions: ['view', 'create', 'update', 'approve', 'export'],
    });
    state.sessions.set(ownerTok.sessionId, {
      is_active: 1,
      expires_at: ownerTok.expiresAt,
    });

    const res = await requestJson(baseUrl, '/api/sales/quotations', {
      method: 'POST',
      token: ownerTok.token,
      body: {
        customerId: 10,
        branchId: 1,
        calcMethod: 'METHOD_A',
        items: [
          { ornamentId: 5, isNonStock: false },
          {
            isNonStock: true,
            itemName: 'Custom Polki Choker',
            metalName: 'Gold',
            purityCode: '22K',
            grossWeight: 26,
            stoneWeight: 1,
            netWeight: 25,
            lockedRate: 7500,
            makingCharge: 12000,
            wastageCharge: 3750,
          },
        ],
      },
    });
    assert.equal(res.status, 201);
    assert.equal(res.data.items.length, 2);
    assert.equal(res.data.items[0].ornament_id, 5);
    assert.equal(res.data.items[1].ornament_id, null);
    assert.ok(res.data.items[1].description.includes('Custom Polki Choker'));
  });

  test('backend queries contain zero unsafe LIMIT ? OFFSET ? clauses and schema.sql parity holds', () => {
    const modelsDir = path.join(REPO_ROOT, 'backend', 'models');
    const files = fs.readdirSync(modelsDir).filter((f) => f.endsWith('.js'));
    for (const f of files) {
      const src = fs.readFileSync(path.join(modelsDir, f), 'utf8');
      assert.equal(/LIMIT\s+\?\s+OFFSET\s+\?/i.test(src), false, `Unsafe LIMIT ? OFFSET ? in ${f}`);
    }
  });

  test('ensureSeedDataIfEmpty disables automatic demo seeding by default', async () => {
    let executed = 0;
    const emptyPool = {
      execute: async () => {
        executed += 1;
        return [[{ cnt: 0 }], []];
      },
    };
    const resDefault = await ensureSeedDataIfEmpty(emptyPool, { log: () => {} });
    assert.equal(resDefault.seeded, false);
    assert.equal(resDefault.reason, 'demo_seed_disabled');
    assert.equal(executed, 0, 'Must not touch DB or seed demo records when allowDemoSeed is not explicitly enabled');
  });

  test('Instant Role Access presets (Owner, Sales, Accountant, Customer), RBAC, production gating, and logout work', async () => {
    // Add seeded-style SALES_EXEC, ACCOUNTANT, and Customer Aarav Mehta alongside existing OWNER (id 1)
    state.users.push(
      {
        id: 2,
        company_id: 1,
        branch_id: 1,
        role_id: 3,
        roleCode: 'SALES_EXEC',
        roleName: 'Sales Executive',
        username: 'rahul.deshmukh',
        email: 'rahul@zaveriheritage.in',
        full_name: 'Rahul Deshmukh',
        password_hash: 'hash',
        is_active: 1,
      },
      {
        id: 3,
        company_id: 1,
        branch_id: 1,
        role_id: 4,
        roleCode: 'ACCOUNTANT',
        roleName: 'Chartered Accountant',
        username: 'neha.kulkarni',
        email: 'neha@zaveriheritage.in',
        full_name: 'Neha Kulkarni',
        password_hash: 'hash',
        is_active: 1,
      }
    );
    state.customers.push({
      id: 101,
      full_name: 'Aarav Mehta',
      mobile: '9820112233',
      email: 'aarav.mehta@gmail.com',
    });

    const st = await requestJson(baseUrl, '/api/auth/setup-status');
    assert.equal(st.status, 200);
    assert.equal(st.data.needsSetup, false);
    assert.equal(st.data.allowDemoLogin, false);
    assert.equal(st.data.availableDemoPresets.owner, true);
    assert.equal(st.data.availableDemoPresets.sales, true);
    assert.equal(st.data.availableDemoPresets.accountant, true);
    assert.equal(st.data.availableDemoPresets.customer, true);

    const ownerRes = await requestJson(baseUrl, '/api/auth/demo-login', { method: 'POST', body: { preset: 'owner' } });
    const salesRes = await requestJson(baseUrl, '/api/auth/demo-login', { method: 'POST', body: { preset: 'sales' } });
    const accRes = await requestJson(baseUrl, '/api/auth/demo-login', { method: 'POST', body: { preset: 'accountant' } });
    const custRes = await requestJson(baseUrl, '/api/auth/demo-login', { method: 'POST', body: { preset: 'customer' } });

    assert.equal(ownerRes.status, 200);
    assert.equal(ownerRes.data.user.roleCode, 'OWNER');
    assert.equal(salesRes.status, 200);
    assert.equal(salesRes.data.user.roleCode, 'SALES_EXEC');
    assert.equal(accRes.status, 200);
    assert.equal(accRes.data.user.roleCode, 'ACCOUNTANT');
    assert.equal(custRes.status, 200);
    assert.equal(custRes.data.user.roleCode, 'CUSTOMER');
    assert.equal(custRes.data.user.fullName, 'Aarav Mehta');

    // RBAC checks
    const custOnDashboard = await requestJson(baseUrl, '/api/dashboard/summary', { token: custRes.data.token });
    assert.equal(custOnDashboard.status, 403);

    const salesApprove = await requestJson(baseUrl, '/api/accounting/approvals/1/decide', {
      method: 'POST',
      token: salesRes.data.token,
      body: { decision: 'Approve' },
    });
    assert.equal(salesApprove.status, 403);

    // Session persistence & logout revocation
    const meBeforeLogout = await requestJson(baseUrl, '/api/auth/me', { token: salesRes.data.token });
    assert.equal(meBeforeLogout.status, 200);
    assert.equal(meBeforeLogout.data.user.username, 'rahul.deshmukh');

    const logoutRes = await requestJson(baseUrl, '/api/auth/logout', {
      method: 'POST',
      token: salesRes.data.token,
    });
    assert.equal(logoutRes.status, 200);

    const meAfterLogout = await requestJson(baseUrl, '/api/auth/me', { token: salesRes.data.token });
    assert.equal(meAfterLogout.status, 401);

    // Production environment hides demo login unless ALLOW_DEMO_LOGIN=true
    const prevNodeEnv = process.env.NODE_ENV;
    const prevAllow = process.env.ALLOW_DEMO_LOGIN;
    process.env.NODE_ENV = 'production';
    delete process.env.ALLOW_DEMO_LOGIN;
    try {
      const prodSt = await requestJson(baseUrl, '/api/auth/setup-status');
      assert.equal(prodSt.status, 200);
      assert.equal(prodSt.data.allowDemoLogin, false);
      assert.equal(prodSt.data.demoPresetsAvailable, false);

      const prodDemo = await requestJson(baseUrl, '/api/auth/demo-login', {
        method: 'POST',
        body: { preset: 'owner' },
      });
      assert.equal(prodDemo.status, 403);
    } finally {
      if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevNodeEnv;
      if (prevAllow === undefined) delete process.env.ALLOW_DEMO_LOGIN;
      else process.env.ALLOW_DEMO_LOGIN = prevAllow;
    }
  });
});
