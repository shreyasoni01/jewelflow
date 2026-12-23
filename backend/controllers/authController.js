import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import * as AuthModel from '../models/authModel.js';
import {
  buildStaffPayload,
  checkLoginRateLimitAsync,
  clearAuthCookie,
  clearLoginRateLimitAsync,
  setAuthCookie,
  signAuthToken,
} from '../middleware/auth.js';
import { logAudit } from '../services/accountingService.js';

function reqMeta(req) {
  return { ip: req.ip || '', userAgent: req.headers['user-agent'] || 'Web Browser' };
}

export async function staffLogin(req, res) {
  const { identifier, password, rememberMe } = req.body || {};
  if (!identifier || !password) {
    res.status(400).json({ error: 'Username/email and password are required' });
    return;
  }

  const rateKey = `staff:${req.ip}:${String(identifier).toLowerCase()}`;
  if (!(await checkLoginRateLimitAsync(rateKey))) {
    res.status(429).json({ error: 'Too many login attempts. Please wait 15 minutes.' });
    return;
  }

  const user = await AuthModel.findStaffByIdentifier(String(identifier).trim());
  if (!user || !bcrypt.compareSync(String(password), user.password_hash)) {
    res.status(401).json({ error: 'Invalid credentials' });
    return;
  }
  if (!user.is_active) {
    res.status(403).json({ error: 'Account is deactivated. Contact administrator.' });
    return;
  }

  const payload = await buildStaffPayload(user.id);
  if (!payload) {
    res.status(403).json({ error: 'Unable to load user permissions' });
    return;
  }

  await clearLoginRateLimitAsync(rateKey);
  await AuthModel.touchStaffLastLogin(user.id);

  const { token, sessionId, expiresAt } = signAuthToken(payload, Boolean(rememberMe));
  await AuthModel.recordSession(payload, sessionId, expiresAt, reqMeta(req), Boolean(rememberMe));

  await logAudit({
    userId: user.id,
    userName: payload.fullName,
    module: 'Auth',
    action: 'STAFF_LOGIN',
    referenceType: 'User',
    referenceId: user.id,
    ipAddress: req.ip,
  });

  setAuthCookie(res, req, token, Boolean(rememberMe));
  res.json({ token, user: { ...payload, jti: sessionId }, expiresAt });
}

export async function customerLogin(req, res) {
  const { identifier, password, rememberMe } = req.body || {};
  if (!identifier || !password) {
    res.status(400).json({ error: 'Mobile/email and password are required' });
    return;
  }

  const rateKey = `cust:${req.ip}:${String(identifier).toLowerCase()}`;
  if (!(await checkLoginRateLimitAsync(rateKey))) {
    res.status(429).json({ error: 'Too many login attempts. Please wait 15 minutes.' });
    return;
  }

  const customer = await AuthModel.findCustomerByIdentifier(String(identifier).trim());
  if (!customer || !customer.password_hash || !bcrypt.compareSync(String(password), customer.password_hash)) {
    res.status(401).json({ error: 'Invalid customer credentials' });
    return;
  }

  await clearLoginRateLimitAsync(rateKey);

  const payload = {
    id: customer.id,
    accountType: 'customer',
    username: customer.mobile,
    fullName: customer.full_name,
    email: customer.email,
    branchId: 1,
    roleCode: 'CUSTOMER',
    roleName: 'Jewellery Vault Member',
    permissions: ['vault:view'],
  };

  await AuthModel.upsertCustomerLoginRecord(customer.id, customer.mobile, customer.password_hash);
  const { token, sessionId, expiresAt } = signAuthToken(payload, Boolean(rememberMe));
  await AuthModel.recordSession(payload, sessionId, expiresAt, reqMeta(req), Boolean(rememberMe));

  await logAudit({
    userName: customer.full_name,
    module: 'CustomerPortal',
    action: 'CUSTOMER_LOGIN',
    referenceType: 'Customer',
    referenceId: customer.id,
    ipAddress: req.ip,
  });

  setAuthCookie(res, req, token, Boolean(rememberMe));
  res.json({ token, user: { ...payload, jti: sessionId }, expiresAt });
}

function isDemoLoginEnabled() {
  return process.env.NODE_ENV === 'test' && process.env.ALLOW_DEMO_LOGIN !== 'false';
}

export async function setupStatus(_req, res) {
  const status = await AuthModel.getSystemAuthStatus();
  const demoAllowed = isDemoLoginEnabled();
  res.json({
    ...status,
    allowDemoLogin: false,
    demoPresetsAvailable: false,
    availableDemoPresets: demoAllowed ? status.availableDemoPresets : {},
  });
}

export async function setupOwner(req, res) {
  const {
    fullName,
    username,
    email,
    mobile,
    password,
    companyName,
    legalName,
    gstin,
    branchName,
    branchCity,
  } = req.body || {};

  if (!fullName || !username || !email || !password || String(password).length < 6) {
    res.status(400).json({
      error: 'Owner full name, username, email, and a password of at least 6 characters are required',
    });
    return;
  }

  const cleanEmail = String(email).trim();
  const cleanUsername = String(username).trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    res.status(400).json({ error: 'Please enter a valid work email address' });
    return;
  }
  if (!/^[a-zA-Z0-9._-]{3,40}$/.test(cleanUsername)) {
    res.status(400).json({ error: 'Username must be 3-40 characters (letters, numbers, dot, underscore, hyphen)' });
    return;
  }

  const hash = bcrypt.hashSync(String(password), 10);
  const setupRes = await AuthModel.setupInitialOwner({
    fullName: String(fullName).trim(),
    username: cleanUsername,
    email: cleanEmail,
    mobile: mobile ? String(mobile).trim() : null,
    passwordHash: hash,
    companyName,
    legalName,
    gstin,
    branchName,
    branchCity,
  });

  if (setupRes.alreadyInitialized) {
    res.status(409).json({
      error: 'An administrator account already exists. Please sign in with your credentials.',
      code: 'ALREADY_INITIALIZED',
    });
    return;
  }

  const payload = await buildStaffPayload(setupRes.userId);
  const { token, sessionId, expiresAt } = signAuthToken(payload, false);
  await AuthModel.recordSession(payload, sessionId, expiresAt, reqMeta(req), false);

  await logAudit({
    userId: setupRes.userId,
    userName: payload.fullName,
    module: 'Auth',
    action: 'INITIAL_OWNER_SETUP',
    referenceType: 'User',
    referenceId: setupRes.userId,
    newValue: { username: cleanUsername, companyName: companyName || 'Default' },
    ipAddress: req.ip,
  });

  setAuthCookie(res, req, token, false);
  res.status(201).json({
    token,
    user: { ...payload, jti: sessionId },
    expiresAt,
  });
}

export async function demoLogin(req, res) {
  if (!isDemoLoginEnabled()) {
    res.status(403).json({ error: 'Sandbox quick-login is disabled in this environment.' });
    return;
  }

  const { preset } = req.body || {};
  if (preset === 'customer') {
    const customer = await AuthModel.findFirstCustomer();
    if (!customer) {
      res.status(404).json({
        error: 'No sandbox customer profile exists in the database yet. Register a customer or run `npm --prefix backend run seed`.',
        code: 'NO_DEMO_CUSTOMER',
      });
      return;
    }
    const payload = {
      id: customer.id,
      accountType: 'customer',
      username: customer.mobile,
      fullName: customer.full_name,
      email: customer.email,
      branchId: 1,
      roleCode: 'CUSTOMER',
      roleName: 'Jewellery Vault Member',
      permissions: ['vault:view'],
    };
    const { token, sessionId, expiresAt } = signAuthToken(payload, false);
    await AuthModel.recordSession(payload, sessionId, expiresAt, reqMeta(req), false);
    setAuthCookie(res, req, token, false);
    res.json({ token, user: { ...payload, jti: sessionId }, expiresAt });
    return;
  }

  const roleCodeMap = {
    owner: 'OWNER',
    manager: 'BRANCH_MGR',
    sales: 'SALES_EXEC',
    accountant: 'ACCOUNTANT',
  };
  const targetRole = roleCodeMap[String(preset || 'owner')] || 'OWNER';
  const row = await AuthModel.findFirstActiveStaffByRole(targetRole);
  if (!row) {
    const status = await AuthModel.getSystemAuthStatus();
    if (status.needsSetup) {
      res.status(409).json({
        error: 'No staff accounts are configured yet. Complete First-Time Owner Setup or run `npm --prefix backend run seed`.',
        code: 'SETUP_REQUIRED',
      });
      return;
    }
    res.status(404).json({
      error: `No active staff account exists for role "${targetRole}". Sign in with your registered staff credentials.`,
      code: 'DEMO_ROLE_MISSING',
    });
    return;
  }

  const payload = await buildStaffPayload(row.id);
  if (!payload) {
    res.status(404).json({ error: 'Unable to load demo user' });
    return;
  }

  await AuthModel.touchStaffLastLogin(row.id);
  const { token, sessionId, expiresAt } = signAuthToken(payload, false);
  await AuthModel.recordSession(payload, sessionId, expiresAt, reqMeta(req), false);

  await logAudit({
    userId: row.id,
    userName: payload.fullName,
    module: 'Auth',
    action: 'DEMO_LOGIN',
    referenceType: 'User',
    referenceId: row.id,
    ipAddress: req.ip,
  });

  setAuthCookie(res, req, token, false);
  res.json({ token, user: { ...payload, jti: sessionId }, expiresAt });
}

export async function register(req, res) {
  const { fullName, email, mobile, username, password, accountType = 'staff' } = req.body || {};
  if (!['staff', 'customer'].includes(String(accountType))) {
    res.status(400).json({ error: 'Invalid accountType' });
    return;
  }
  if (!fullName || !password || String(password).length < 6) {
    res.status(400).json({ error: 'Full name and a password of at least 6 characters are required' });
    return;
  }

  const hash = bcrypt.hashSync(String(password), 10);

  if (accountType === 'customer') {
    if (!mobile) {
      res.status(400).json({ error: 'Mobile number is required for Customer Portal registration' });
      return;
    }
    const cleanMobile = String(mobile).trim();
    if (cleanMobile.length < 7) {
      res.status(400).json({ error: 'Enter a valid mobile number' });
      return;
    }
    const existing = await AuthModel.findDuplicateCustomer(cleanMobile, email ? String(email).trim() : '');
    if (existing) {
      res.status(409).json({ error: 'Customer with this mobile or email already exists' });
      return;
    }
    const custId = await AuthModel.registerCustomerAccount({
      fullName: String(fullName).trim(),
      mobile: cleanMobile,
      email: email ? String(email).trim() : null,
      hash,
    });
    const payload = {
      id: custId,
      accountType: 'customer',
      username: cleanMobile,
      fullName: String(fullName).trim(),
      email: email ? String(email).trim() : null,
      branchId: 1,
      roleCode: 'CUSTOMER',
      roleName: 'Jewellery Vault Member',
      permissions: ['vault:view'],
    };
    const { token, sessionId, expiresAt } = signAuthToken(payload, false);
    await AuthModel.recordSession(payload, sessionId, expiresAt, reqMeta(req), false);
    setAuthCookie(res, req, token, false);
    res.status(201).json({ token, user: { ...payload, jti: sessionId }, expiresAt });
    return;
  }

  const status = await AuthModel.getSystemAuthStatus();
  if (status.needsSetup) {
    res.status(409).json({
      error: 'Complete First-Time Owner Setup before registering additional staff accounts.',
      code: 'SETUP_REQUIRED',
    });
    return;
  }

  if (!username || !email) {
    res.status(400).json({ error: 'Username and email are required' });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim())) {
    res.status(400).json({ error: 'Enter a valid email address' });
    return;
  }
  const dup = await AuthModel.findDuplicateStaff(String(username).trim(), String(email).trim());
  if (dup) {
    res.status(409).json({ error: 'Username or email already exists' });
    return;
  }

  const userId = await AuthModel.registerStaffAccount({
    fullName: String(fullName).trim(),
    username: String(username).trim(),
    email: String(email).trim(),
    mobile,
    hash,
  });

  const payload = await buildStaffPayload(userId);
  const { token, sessionId, expiresAt } = signAuthToken(payload, false);
  await AuthModel.recordSession(payload, sessionId, expiresAt, reqMeta(req), false);
  setAuthCookie(res, req, token, false);
  res.status(201).json({ token, user: { ...payload, jti: sessionId }, expiresAt });
}

export async function forgotPassword(req, res) {
  const { identifier, accountType = 'staff' } = req.body || {};
  if (!identifier) {
    res.status(400).json({ error: 'Username, email, or registered mobile is required' });
    return;
  }

  const normalized = String(identifier).trim();
  const isCustomer = accountType === 'customer';
  const account = await AuthModel.findAccountForReset(isCustomer ? 'customer' : 'staff', normalized);
  if (!account) {
    res.status(404).json({ error: 'No matching account found for the supplied identifier' });
    return;
  }

  const rawCode = String(crypto.randomInt(100000, 999999));
  const tokenHash = crypto.createHash('sha256').update(rawCode).digest('hex');
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  await AuthModel.createResetToken({
    isCustomer,
    accountId: account.id,
    identifier: normalized,
    tokenHash,
    expiresAt,
  });

  await logAudit({
    userId: isCustomer ? undefined : account.id,
    userName: account.full_name,
    module: 'Auth',
    action: 'FORGOT_PASSWORD_REQUEST',
    referenceType: isCustomer ? 'Customer' : 'User',
    referenceId: account.id,
    ipAddress: req.ip,
  });

  const smtpConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER);
  res.json({
    ok: true,
    message: smtpConfigured
      ? 'A 6-digit password reset code has been dispatched to your registered email.'
      : 'Password reset code generated (15-minute expiry).',
    expiresAt,
    ...(process.env.NODE_ENV !== 'production' ? { devResetCode: rawCode } : {}),
  });
}

export async function resetPassword(req, res) {
  const { identifier, resetCode, newPassword, accountType = 'staff' } = req.body || {};
  if (!identifier || !resetCode || !newPassword) {
    res.status(400).json({ error: 'Identifier, reset code, and new password are required' });
    return;
  }
  if (String(newPassword).length < 6) {
    res.status(400).json({ error: 'New password must be at least 6 characters' });
    return;
  }

  const normalized = String(identifier).trim();
  const tokenHash = crypto.createHash('sha256').update(String(resetCode).trim()).digest('hex');
  const acctType = accountType === 'customer' ? 'customer' : 'staff';

  const tokenRow = await AuthModel.findValidResetToken(acctType, normalized, tokenHash);
  if (!tokenRow) {
    res.status(400).json({ error: 'Invalid password reset code' });
    return;
  }
  if (new Date(tokenRow.expires_at).getTime() < Date.now()) {
    res.status(400).json({ error: 'Password reset code has expired. Please request a new one.' });
    return;
  }

  const newHash = bcrypt.hashSync(String(newPassword), 10);
  await AuthModel.completePasswordReset({
    acctType,
    accountId: tokenRow.account_id,
    tokenId: tokenRow.id,
    newHash,
  });

  await logAudit({
    userId: acctType === 'staff' ? tokenRow.account_id : undefined,
    userName: normalized,
    module: 'Auth',
    action: 'PASSWORD_RESET_COMPLETED',
    referenceType: acctType === 'staff' ? 'User' : 'Customer',
    referenceId: tokenRow.account_id,
    ipAddress: req.ip,
  });

  res.json({ ok: true, message: 'Password has been reset successfully. You can now sign in.' });
}

export async function changePassword(req, res) {
  const { currentPassword, newPassword, confirmPassword } = req.body || {};
  if (!currentPassword || !newPassword) {
    res.status(400).json({ error: 'Current password and new password are required' });
    return;
  }
  const cleanCurrent = String(currentPassword);
  const cleanNew = String(newPassword);
  if (cleanNew.length < 6) {
    res.status(400).json({ error: 'New password must be at least 6 characters long' });
    return;
  }
  if (confirmPassword !== undefined && cleanNew !== String(confirmPassword)) {
    res.status(400).json({ error: 'New password and confirm password do not match' });
    return;
  }
  if (cleanCurrent === cleanNew) {
    res.status(400).json({ error: 'New password must be different from your current password' });
    return;
  }

  const u = req.user;
  const row = await AuthModel.getPasswordHashForAccount(u.accountType, u.id);
  if (!row) {
    res.status(404).json({ error: 'Account not found' });
    return;
  }
  if (u.accountType === 'staff' && row.is_active === 0) {
    res.status(403).json({ error: 'Account is deactivated. Contact administrator.' });
    return;
  }
  if (!row.password_hash || !bcrypt.compareSync(cleanCurrent, row.password_hash)) {
    res.status(401).json({ error: 'Current password is incorrect' });
    return;
  }

  const nextHash = bcrypt.hashSync(cleanNew, 10);
  await AuthModel.updatePasswordHashForAccount(u.accountType, u.id, nextHash, row.mobile || u.username);

  const payload =
    u.accountType === 'staff'
      ? (await buildStaffPayload(u.id)) || u
      : {
          id: row.id,
          accountType: 'customer',
          username: row.mobile,
          fullName: row.full_name,
          email: row.email,
          branchId: 1,
          roleCode: 'CUSTOMER',
          roleName: 'Jewellery Vault Member',
          permissions: ['vault:view'],
        };

  const { token, sessionId, expiresAt } = signAuthToken(payload, false);
  await AuthModel.recordSession(payload, sessionId, expiresAt, reqMeta(req), false);

  await logAudit({
    userId: u.accountType === 'staff' ? u.id : undefined,
    userName: payload.fullName || u.fullName,
    module: 'Auth',
    action: 'CHANGE_PASSWORD',
    referenceType: u.accountType === 'staff' ? 'User' : 'Customer',
    referenceId: u.id,
    ipAddress: req.ip,
  });
  setAuthCookie(res, req, token, false);
  res.json({
    ok: true,
    message: 'Password updated successfully',
    token,
    user: { ...payload, jti: sessionId },
    expiresAt,
  });
}

export async function sendCustomerOtp(req, res) {
  const { identifier } = req.body || {};
  if (!identifier) {
    res.status(400).json({ error: 'Registered mobile or email is required' });
    return;
  }
  const norm = String(identifier).trim();
  const cust = await AuthModel.findCustomerByIdentifier(norm);
  if (!cust) {
    res.status(404).json({ error: 'Customer account not found' });
    return;
  }
  const otp = String(crypto.randomInt(100000, 999999));
  const hash = crypto.createHash('sha256').update(otp).digest('hex');
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  await AuthModel.createCustomerOtp(cust.id, norm, hash, expiresAt);

  res.json({
    ok: true,
    message: 'OTP generated (10-minute validity).',
    expiresAt,
    ...(process.env.NODE_ENV !== 'production' ? { devOtp: otp } : {}),
  });
}

export async function verifyCustomerOtp(req, res) {
  const { identifier, otp, rememberMe } = req.body || {};
  if (!identifier || !otp) {
    res.status(400).json({ error: 'Identifier and OTP are required' });
    return;
  }
  const norm = String(identifier).trim();
  const hash = crypto.createHash('sha256').update(String(otp).trim()).digest('hex');
  const row = await AuthModel.findCustomerOtp(norm, hash);
  if (!row || new Date(row.expires_at).getTime() < Date.now()) {
    res.status(401).json({ error: 'Invalid or expired OTP' });
    return;
  }
  await AuthModel.markCustomerOtpVerified(row.id);

  const payload = {
    id: row.customer_id,
    accountType: 'customer',
    username: row.mobile,
    fullName: row.full_name,
    email: row.email,
    branchId: 1,
    roleCode: 'CUSTOMER',
    roleName: 'Jewellery Vault Member',
    permissions: ['vault:view'],
  };
  const { token, sessionId, expiresAt } = signAuthToken(payload, Boolean(rememberMe));
  await AuthModel.recordSession(payload, sessionId, expiresAt, reqMeta(req), Boolean(rememberMe));
  setAuthCookie(res, req, token, Boolean(rememberMe));
  res.json({ token, user: { ...payload, jti: sessionId }, expiresAt });
}

export async function logout(req, res) {
  const u = req.user;
  if (u?.jti) {
    await AuthModel.revokeSession(u.accountType, u.jti);
  }
  await logAudit({
    userId: u?.accountType === 'staff' ? u.id : undefined,
    userName: u?.fullName || 'User',
    module: 'Auth',
    action: 'LOGOUT',
    referenceType: u?.accountType === 'staff' ? 'User' : 'Customer',
    referenceId: u?.id,
  });
  clearAuthCookie(res, req);
  res.json({ ok: true });
}

export async function me(req, res) {
  res.json({ user: req.user });
}
