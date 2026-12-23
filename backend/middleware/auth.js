import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { execute, queryOne } from '../config/database.js';

export const AUTH_COOKIE_NAME = 'jf_auth_token';

const RUNTIME_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

const PLACEHOLDER_JWT_SECRETS = new Set([
  'replace_with_strong_64_char_random_secret',
  'changeme',
  'your_jwt_secret',
  'secret',
]);

export function getJwtSecret() {
  const configured = String(process.env.JWT_SECRET || '').trim();
  if (configured.length >= 16 && !PLACEHOLDER_JWT_SECRETS.has(configured.toLowerCase())) {
    return configured;
  }
  return RUNTIME_FALLBACK_SECRET;
}

export function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return cookies;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

function isSecureCookieRequest(req) {
  if (process.env.COOKIE_SECURE === 'true') return true;
  if (process.env.COOKIE_SECURE === 'false') return false;
  if (req?.secure) return true;
  const proto = String(req?.headers?.['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return proto === 'https';
}

export function setAuthCookie(res, req, token, rememberMe = false) {
  if (!res || typeof res.setHeader !== 'function') return;
  const maxAgeSeconds = rememberMe ? 30 * 24 * 60 * 60 : 12 * 60 * 60;
  const parts = [
    `${AUTH_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isSecureCookieRequest(req)) {
    parts.push('Secure');
  }
  const existing = res.getHeader?.('Set-Cookie');
  const next = Array.isArray(existing)
    ? [...existing, parts.join('; ')]
    : existing
      ? [String(existing), parts.join('; ')]
      : [parts.join('; ')];
  res.setHeader('Set-Cookie', next);
}

export function clearAuthCookie(res, req) {
  if (!res || typeof res.setHeader !== 'function') return;
  const parts = [
    `${AUTH_COOKIE_NAME}=`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (isSecureCookieRequest(req)) {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function extractAuthToken(req) {
  const header = req.headers?.authorization;
  if (header && header.startsWith('Bearer ')) {
    const bearer = header.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookies = parseCookies(req.headers?.cookie);
  return cookies[AUTH_COOKIE_NAME] || null;
}

export function signAuthToken(payload, rememberMe = false) {
  const sessionId = payload.jti || crypto.randomUUID();
  const ttlMs = rememberMe ? 30 * 24 * 60 * 60 * 1000 : 12 * 60 * 60 * 1000;
  const expiresIn = rememberMe ? '30d' : (process.env.JWT_EXPIRES_IN || '12h');
  const expiresAt = new Date(Date.now() + ttlMs).toISOString();
  const token = jwt.sign({ ...payload, jti: sessionId }, getJwtSecret(), { expiresIn });
  return { token, sessionId, expiresAt };
}

export async function requireAuth(req, res, next) {
  const token = extractAuthToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication token required' });
    return;
  }
  try {
    const decoded = jwt.verify(token, getJwtSecret());
    if (decoded.jti) {
      if (decoded.accountType === 'staff') {
        const sess = await queryOne(
          'SELECT is_active, expires_at FROM login_sessions WHERE session_token_id = ?',
          [decoded.jti]
        );
        const expired = sess?.expires_at && new Date(sess.expires_at).getTime() < Date.now();
        if (sess && (!sess.is_active || expired)) {
          res.status(401).json({ error: 'Session has expired or been signed out. Please login again.' });
          return;
        }
      } else {
        const sess = await queryOne(
          'SELECT is_active, expires_at FROM customer_sessions WHERE session_token_id = ?',
          [decoded.jti]
        );
        const expired = sess?.expires_at && new Date(sess.expires_at).getTime() < Date.now();
        if (sess && (!sess.is_active || expired)) {
          res.status(401).json({ error: 'Customer session expired or signed out.' });
          return;
        }
      }
    }
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired session token' });
  }
}

export function requireStaff(req, res, next) {
  requireAuth(req, res, () => {
    if (!req.user || req.user.accountType !== 'staff') {
      res.status(403).json({ error: 'Staff portal access required' });
      return;
    }
    next();
  });
}

export function requirePermission(permission) {
  return (req, res, next) => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const perms = Array.isArray(req.user.permissions) ? req.user.permissions : [];
    if (req.user.roleCode === 'OWNER' || perms.includes(permission)) {
      next();
      return;
    }
    res.status(403).json({ error: `Missing permission: ${permission}` });
  };
}

const LOGIN_RATE_LIMIT_MAX = 25;
const LOGIN_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const loginAttempts = new Map();

export function checkLoginRateLimit(key) {
  const safeKey = String(key || '').slice(0, 191);
  const now = Date.now();
  const entry = loginAttempts.get(safeKey);
  if (!entry || entry.resetAt < now) {
    loginAttempts.set(safeKey, { count: 1, resetAt: now + LOGIN_RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (entry.count >= LOGIN_RATE_LIMIT_MAX) {
    return false;
  }
  entry.count += 1;
  return true;
}

export function clearLoginRateLimit(key) {
  loginAttempts.delete(String(key || '').slice(0, 191));
}

export async function checkLoginRateLimitAsync(key) {
  const safeKey = String(key || '').slice(0, 191);
  try {
    await execute(
      `INSERT INTO login_attempts (attempt_key, attempt_count, reset_at)
       VALUES (?, 1, DATE_ADD(NOW(), INTERVAL 15 MINUTE))
       ON DUPLICATE KEY UPDATE
         attempt_count = IF(reset_at < NOW(), 1, attempt_count + 1),
         reset_at = IF(reset_at < NOW(), DATE_ADD(NOW(), INTERVAL 15 MINUTE), reset_at)`,
      [safeKey]
    );
    const row = await queryOne(
      'SELECT attempt_count FROM login_attempts WHERE attempt_key = ?',
      [safeKey]
    );
    if (!row) {
      return true;
    }
    return Number(row.attempt_count || 0) <= LOGIN_RATE_LIMIT_MAX;
  } catch {
    // Graceful fallback if login_attempts migration has not been applied yet
    return checkLoginRateLimit(safeKey);
  }
}

export async function clearLoginRateLimitAsync(key) {
  const safeKey = String(key || '').slice(0, 191);
  clearLoginRateLimit(safeKey);
  try {
    await execute(
      'DELETE FROM login_attempts WHERE attempt_key = ? OR reset_at < NOW()',
      [safeKey]
    );
  } catch {
    // Ignore cleanup error if table not yet available
  }
}

export async function buildStaffPayload(userId) {
  const row = await queryOne(
    `SELECT u.id, u.username, u.full_name, u.email, u.branch_id, u.is_active,
            r.code AS role_code, r.name AS role_name, r.permissions_json
     FROM users u
     JOIN roles r ON r.id = u.role_id
     WHERE u.id = ?`,
    [userId]
  );

  if (!row || !row.is_active) return null;
  let permissions = [];
  try {
    permissions = JSON.parse(row.permissions_json || '[]');
  } catch {
    permissions = [];
  }
  return {
    id: row.id,
    accountType: 'staff',
    username: row.username,
    fullName: row.full_name,
    email: row.email,
    branchId: row.branch_id,
    roleCode: row.role_code,
    roleName: row.role_name,
    permissions,
  };
}
