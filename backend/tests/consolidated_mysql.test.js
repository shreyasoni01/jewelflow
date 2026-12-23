import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import jwt from 'jsonwebtoken';
import { setPool } from '../config/database.js';
import {
  AUTH_COOKIE_NAME,
  checkLoginRateLimitAsync,
  clearAuthCookie,
  clearLoginRateLimitAsync,
  extractAuthToken,
  getJwtSecret,
  parseCookies,
  setAuthCookie,
} from '../middleware/auth.js';
import { createApp } from '../app.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../..');

function makeRes() {
  const headers = {};
  return {
    statusCode: 200,
    body: undefined,
    headers,
    setHeader(k, v) {
      headers[k] = v;
    },
    getHeader(k) {
      return headers[k];
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

function createMockPool() {
  const attempts = new Map();
  const mockConn = {
    async beginTransaction() {},
    async commit() {},
    async rollback() {},
    release() {},
    async execute(sql, params = []) {
      return mockPool.execute(sql, params);
    },
    async query(sql, params = []) {
      return mockPool.query(sql, params);
    },
  };

  const mockPool = {
    attempts,
    async getConnection() {
      return mockConn;
    },
    async query(sql, params = []) {
      return mockPool.execute(sql, params);
    },
    async execute(sql, params = []) {
      const s = String(sql).replace(/\s+/g, ' ').trim();

      if (/^INSERT INTO login_attempts/i.test(s)) {
        const key = params[0];
        const prev = attempts.get(key) || 0;
        attempts.set(key, prev + 1);
        return [{ affectedRows: 1 }];
      }
      if (/^SELECT attempt_count FROM login_attempts/i.test(s)) {
        const key = params[0];
        return [[{ attempt_count: attempts.get(key) || 0 }]];
      }
      if (/^DELETE FROM login_attempts/i.test(s)) {
        attempts.delete(params[0]);
        return [{ affectedRows: 1 }];
      }
      if (/SELECT is_active, expires_at FROM login_sessions/i.test(s)) {
        return [[{ is_active: 1, expires_at: new Date(Date.now() + 3600_000).toISOString() }]];
      }
      if (/SELECT COUNT\(\*\) AS branches FROM branches/i.test(s)) {
        return [[{ branches: 1 }]];
      }
      if (/SELECT COUNT\(\*\) AS count FROM schema_migrations/i.test(s)) {
        return [[{ count: 20 }]];
      }
      if (/FROM master_dropdown_options/i.test(s) && /^SELECT/i.test(s)) {
        if (/id\s*<>\s*\?/i.test(s) || /LOWER\((label|value|code)\)/i.test(s)) {
          return [[]];
        }
        return [[{ id: 1, group_key: 'category', code: 'NCK', label: 'Necklace', is_active: 1, sort_order: 1 }]];
      }
      if (/FROM ornament_label_settings/i.test(s) && /^SELECT/i.test(s)) {
        return [[{
          setting_key: 'default',
          template_name: 'Thermal Dual-Section',
          label_width_mm: 50,
          label_height_mm: 12,
          fields_json: JSON.stringify(['barcode', 'purity', 'net_weight']),
          qr_enabled: 1,
          barcode_enabled: 1,
          show_company_name: 1,
        }]];
      }
      if (/INSERT IGNORE INTO ornament_label_settings/i.test(s)) {
        return [{ affectedRows: 1 }];
      }
      if (/INSERT INTO ornament_label_settings/i.test(s) && /ON DUPLICATE KEY UPDATE/i.test(s)) {
        return [{ affectedRows: 1 }];
      }
      if (/SELECT barcode FROM ornaments/i.test(s)) {
        return [[{ barcode: 'BJ005' }]];
      }
      if (/SELECT \* FROM ornaments/i.test(s)) {
        return [[]];
      }
      if (/SELECT COUNT\(\*\) AS c/i.test(s) || /SELECT COUNT\(\*\) AS cnt/i.test(s)) {
        return [[{ c: 0, cnt: 0 }]];
      }
      if (/FROM categories/i.test(s) && /^SELECT/i.test(s)) {
        if (/id\s*(<>|!=)\s*\?/i.test(s)) {
          return [[]];
        }
        return [[{ id: 1, code: 'NCK', name: 'Necklaces', hsn_code: '7113', default_making_type: 'per_gram', default_making_value: 850, is_active: 1 }]];
      }
      if (/FROM customers WHERE/i.test(s)) {
        return [[]];
      }
      if (/SELECT.*FROM information_schema/i.test(s)) {
        return [[{ cnt: 1, table_name: 'ornaments' }]];
      }
      if (/^UPDATE /i.test(s) || /^INSERT /i.test(s) || /^DELETE /i.test(s)) {
        return [{ affectedRows: 1, insertId: 10 }];
      }
      return [[]];
    },
    async end() {},
  };
  return mockPool;
}

function makeStaffToken(roleCode = 'OWNER', permissions = ['view', 'create', 'update', 'delete', 'approve']) {
  return jwt.sign(
    {
      id: 1,
      jti: 'test-session-1',
      accountType: 'staff',
      username: 'owner.test',
      fullName: 'Test Owner',
      roleCode,
      roleName: roleCode === 'OWNER' ? 'Owner' : 'Sales Executive',
      branchId: 1,
      permissions,
    },
    getJwtSecret(),
    { expiresIn: '1h' }
  );
}

test('Cookie helpers parse, set HttpOnly/SameSite/Secure flags, clear, and extract auth token', () => {
  const cookies = parseCookies(`foo=bar; ${AUTH_COOKIE_NAME}=abc%2Edef; theme=dark`);
  assert.equal(cookies.foo, 'bar');
  assert.equal(cookies[AUTH_COOKIE_NAME], 'abc.def');
  assert.equal(cookies.theme, 'dark');

  const res = makeRes();
  setAuthCookie(res, { secure: false, headers: { 'x-forwarded-proto': 'https' } }, 'tok123', false);
  const setHeader = Array.isArray(res.headers['Set-Cookie']) ? res.headers['Set-Cookie'][0] : res.headers['Set-Cookie'];
  assert.match(setHeader, /jf_auth_token=tok123/);
  assert.match(setHeader, /HttpOnly/);
  assert.match(setHeader, /SameSite=Lax/);
  assert.match(setHeader, /Secure/);

  const clearRes = makeRes();
  clearAuthCookie(clearRes, { secure: false, headers: {} });
  assert.match(String(clearRes.headers['Set-Cookie']), /Max-Age=0/);

  // Bearer takes precedence over cookie
  assert.equal(
    extractAuthToken({ headers: { authorization: 'Bearer fromHeader', cookie: `${AUTH_COOKIE_NAME}=fromCookie` } }),
    'fromHeader'
  );
  // Cookie fallback works when Authorization header is absent
  assert.equal(extractAuthToken({ headers: { cookie: `${AUTH_COOKIE_NAME}=fromCookie` } }), 'fromCookie');
  assert.equal(extractAuthToken({ headers: {} }), null);
});

test('MySQL-backed login_attempts rate limiter enforces 25-attempt window and clears cleanly', async () => {
  const mockPool = createMockPool();
  setPool(mockPool);

  const key = 'staff:127.0.0.1:owner.test';
  for (let i = 1; i <= 25; i += 1) {
    assert.equal(await checkLoginRateLimitAsync(key), true, `attempt ${i} should pass`);
  }
  assert.equal(await checkLoginRateLimitAsync(key), false, 'attempt 26 must be blocked');
  await clearLoginRateLimitAsync(key);
  assert.equal(await checkLoginRateLimitAsync(key), true, 'after clear, attempts should be allowed again');
});

test('Consolidated Express routes serve health, all 13 migrated endpoints, cookie auth, and frontend/dist SPA', async () => {
  const mockPool = createMockPool();
  setPool(mockPool);

  const app = createApp();
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  const ownerToken = makeStaffToken('OWNER');
  const salesToken = makeStaffToken('SALES_EXEC', ['view']);

  try {
    // Health endpoint
    const healthRes = await fetch(`${base}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.ok, true);
    assert.equal(health.databaseEngine, 'mysql2/promise');

    // Cookie authentication accepted on /api/auth/me
    const meCookieRes = await fetch(`${base}/api/auth/me`, {
      headers: { Cookie: `${AUTH_COOKIE_NAME}=${encodeURIComponent(ownerToken)}` },
    });
    assert.equal(meCookieRes.status, 200);
    const meData = await meCookieRes.json();
    assert.equal(meData.user.roleCode, 'OWNER');

    // All 13 newly migrated routes mounted (no 404s)
    const routesToCheck = [
      ['GET', '/api/masters/dropdowns', ownerToken, null, 200],
      ['POST', '/api/masters/dropdowns', ownerToken, { groupKey: 'purity', code: '22K', label: '22K Gold' }, 201],
      ['PATCH', '/api/masters/dropdowns/reorder', ownerToken, { groupKey: 'purity', orderedIds: [1] }, 200],
      ['PATCH', '/api/masters/dropdowns/1/toggle', ownerToken, {}, 200],
      ['PATCH', '/api/masters/dropdowns/1', ownerToken, { label: '22K Updated' }, 200],
      ['DELETE', '/api/masters/dropdowns/1', ownerToken, null, 200],
      ['GET', '/api/masters/demo-data/status', ownerToken, null, 200],
      ['POST', '/api/masters/demo-data/clear', salesToken, { confirmText: 'CLEAR DEMO DATA' }, 403],
      ['POST', '/api/masters/demo-data/clear', ownerToken, { confirmText: 'WRONG' }, 400],
      ['PATCH', '/api/masters/categories/1', ownerToken, { name: 'Necklaces Updated' }, 200],
      ['GET', '/api/ornaments/next-barcode', ownerToken, null, 200],
      ['GET', '/api/ornaments/label-settings', ownerToken, null, 200],
      ['PUT', '/api/ornaments/label-settings', ownerToken, { templateName: 'Dual' }, 200],
      ['POST', '/api/ornaments/label-settings/reset', ownerToken, {}, 200],
    ];
    for (const [method, url, token, body, expectedStatus] of routesToCheck) {
      const r = await fetch(`${base}${url}`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      assert.equal(r.status, expectedStatus, `${method} ${url} expected ${expectedStatus} got ${r.status}`);
    }

    // SPA fallback serves built frontend/dist/index.html
    const spaRes = await fetch(`${base}/customer-preview`);
    assert.equal(spaRes.status, 200);
    const html = await spaRes.text();
    assert.match(html, /JewelFlow ERP/);

    // Unknown API route returns JSON 404 (not HTML)
    const missingApi = await fetch(`${base}/api/does-not-exist`);
    assert.equal(missingApi.status, 404);
    assert.match(missingApi.headers.get('content-type') || '', /application\/json/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Workspace contains zero SQLite files or runtime SQLite package dependencies', () => {
  const pkgPaths = [
    path.join(PROJECT_ROOT, 'package.json'),
    path.join(PROJECT_ROOT, 'backend/package.json'),
    path.join(PROJECT_ROOT, 'frontend/package.json'),
  ];
  for (const p of pkgPaths) {
    const raw = fs.readFileSync(p, 'utf8');
    assert.doesNotMatch(raw, /better-sqlite3/i, `${p} must not reference better-sqlite3`);
    assert.doesNotMatch(raw, /sqlite/i, `${p} must not reference sqlite`);
  }

  for (const forbidden of [
    'jewelflow.db',
    'jewelflow.db-journal',
    'jewelflow.db-wal',
    'jewelflow.db-shm',
    'server.ts',
    'server',
    'backend/scripts/migrate_sqlite_to_mysql.js',
  ]) {
    assert.equal(
      fs.existsSync(path.join(PROJECT_ROOT, forbidden)),
      false,
      `Forbidden legacy path still exists: ${forbidden}`
    );
  }
});
