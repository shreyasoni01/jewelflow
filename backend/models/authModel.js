import pool, { ensureBootstrapReferenceData, execute, query, queryOne, withTransaction } from '../config/database.js';

export async function getSystemAuthStatus() {
  const [staffCountRow, ownerCountRow, customerCountRow, roleRows, company] = await Promise.all([
    queryOne('SELECT COUNT(*) AS cnt FROM users'),
    queryOne(
      `SELECT COUNT(*) AS cnt
       FROM users u
       JOIN roles r ON r.id = u.role_id
       WHERE r.code = 'OWNER' AND u.is_active = 1`
    ),
    queryOne('SELECT COUNT(*) AS cnt FROM customers'),
    query(
      `SELECT DISTINCT r.code
       FROM users u
       JOIN roles r ON r.id = u.role_id
       WHERE u.is_active = 1`
    ),
    queryOne('SELECT name, legal_name, gstin, phone, email, address FROM companies ORDER BY id ASC LIMIT 1'),
  ]);

  const staffCount = Number(staffCountRow?.cnt || 0);
  const activeOwnerCount = Number(ownerCountRow?.cnt || 0);
  const customerCount = Number(customerCountRow?.cnt || 0);
  const activeRoleCodes = new Set((roleRows || []).map((r) => String(r.code)));

  return {
    staffCount,
    activeOwnerCount,
    customerCount,
    hasOwner: activeOwnerCount > 0 || staffCount > 0,
    needsSetup: staffCount === 0,
    availableDemoPresets: {
      owner: activeRoleCodes.has('OWNER'),
      manager: activeRoleCodes.has('BRANCH_MGR'),
      sales: activeRoleCodes.has('SALES_EXEC'),
      accountant: activeRoleCodes.has('ACCOUNTANT'),
      customer: customerCount > 0,
    },
    company: company || null,
  };
}

export async function setupInitialOwner({
  fullName,
  username,
  email,
  mobile,
  passwordHash,
  companyName,
  legalName,
  gstin,
  branchName,
  branchCity,
}) {
  return withTransaction(async (conn) => {
    const existingCountRow = await queryOne('SELECT COUNT(*) AS cnt FROM users FOR UPDATE', [], conn);
    if (Number(existingCountRow?.cnt || 0) > 0) {
      return { alreadyInitialized: true };
    }

    await ensureBootstrapReferenceData(conn, { log: () => {} });

    const comp = await queryOne('SELECT id FROM companies ORDER BY id ASC LIMIT 1', [], conn);
    if (comp && (companyName || legalName || gstin !== undefined || email || mobile)) {
      await execute(
        `UPDATE companies
         SET name = COALESCE(?, name),
             legal_name = COALESCE(?, legal_name),
             gstin = COALESCE(?, gstin),
             phone = COALESCE(?, phone),
             email = COALESCE(?, email)
         WHERE id = ?`,
        [
          companyName ? String(companyName).trim() : null,
          legalName ? String(legalName).trim() : companyName ? String(companyName).trim() : null,
          gstin !== undefined ? String(gstin).trim() : null,
          mobile ? String(mobile).trim() : null,
          email ? String(email).trim() : null,
          comp.id,
        ],
        conn
      );
    }

    let branch = await queryOne('SELECT id FROM branches ORDER BY is_main DESC, id ASC LIMIT 1', [], conn);
    if (branch && (branchName || branchCity)) {
      await execute(
        `UPDATE branches
         SET name = COALESCE(?, name),
             city = COALESCE(?, city)
         WHERE id = ?`,
        [
          branchName ? String(branchName).trim() : null,
          branchCity ? String(branchCity).trim() : null,
          branch.id,
        ],
        conn
      );
    } else if (!branch) {
      const brInfo = await execute(
        `INSERT INTO branches (company_id, code, name, city, state, phone, is_main, is_active)
         VALUES (?, 'MAIN', ?, ?, '', ?, 1, 1)`,
        [comp?.id || 1, branchName ? String(branchName).trim() : 'Jamnagar Showroom', branchCity ? String(branchCity).trim() : 'Jamnagar', mobile || ''],
        conn
      );
      branch = { id: Number(brInfo.insertId) };
    }

    let ownerRole = await queryOne("SELECT id FROM roles WHERE code = 'OWNER' LIMIT 1", [], conn);
    if (!ownerRole) {
      const rInfo = await execute(
        `INSERT INTO roles (code, name, description, permissions_json)
         VALUES ('OWNER', 'Owner / Managing Director', 'Full ERP access', '["view","create","update","delete","approve","print","export"]')`,
        [],
        conn
      );
      ownerRole = { id: Number(rInfo.insertId) };
    }

    const res = await execute(
      `INSERT INTO users (company_id, branch_id, role_id, username, email, full_name, password_hash, phone, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [comp?.id || 1, branch.id, ownerRole.id, username, email, fullName, passwordHash, mobile || null],
      conn
    );
    const userId = Number(res.insertId);
    await execute('INSERT IGNORE INTO user_roles (user_id, role_id, is_primary) VALUES (?, ?, 1)', [userId, ownerRole.id], conn);
    await execute('INSERT IGNORE INTO user_branches (user_id, branch_id, is_default) VALUES (?, ?, 1)', [userId, branch.id], conn);
    return { alreadyInitialized: false, userId };
  });
}

export async function recordSession(payload, sessionId, expiresAt, reqInfo, rememberMe = false) {
  const ua = String(reqInfo.userAgent || 'Web Browser').slice(0, 240);
  const ip = reqInfo.ip || '';
  if (payload.accountType === 'staff') {
    await execute(
      `INSERT IGNORE INTO login_sessions (user_id, session_token_id, ip_address, user_agent, remember_me, is_active, expires_at)
       VALUES (?, ?, ?, ?, ?, 1, ?)`,
      [payload.id, sessionId, ip, ua, rememberMe ? 1 : 0, expiresAt]
    );
  } else {
    await execute(
      `INSERT IGNORE INTO customer_sessions (customer_id, session_token_id, ip_address, user_agent, is_active, expires_at)
       VALUES (?, ?, ?, ?, 1, ?)`,
      [payload.id, sessionId, ip, ua, expiresAt]
    );
  }
}

export async function findStaffByIdentifier(identifier) {
  return queryOne(
    `SELECT id, password_hash, is_active
     FROM users
     WHERE LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?)`,
    [identifier, identifier]
  );
}

export async function touchStaffLastLogin(userId) {
  await execute('UPDATE users SET last_login_at = NOW() WHERE id = ?', [userId]);
}

export async function findCustomerByIdentifier(identifier) {
  const customer = await queryOne(
    `SELECT id, customer_code, full_name, mobile, email, password_hash
     FROM customers
     WHERE mobile = ? OR LOWER(email) = LOWER(?)`,
    [identifier, identifier]
  );
  if (!customer) return null;
  if (!customer.password_hash) {
    const loginRec = await queryOne(
      'SELECT password_hash FROM customer_login WHERE customer_id = ?',
      [customer.id]
    );
    if (loginRec?.password_hash) {
      return { ...customer, password_hash: loginRec.password_hash };
    }
  }
  return customer;
}

export async function upsertCustomerLoginRecord(customerId, loginIdentifier, passwordHash) {
  await execute(
    `INSERT INTO customer_login (customer_id, login_identifier, password_hash, last_login_at)
     VALUES (?, ?, ?, NOW())
     ON DUPLICATE KEY UPDATE last_login_at = NOW()`,
    [customerId, loginIdentifier, passwordHash]
  );
}

export async function findFirstCustomer() {
  return queryOne('SELECT id, full_name, mobile, email FROM customers ORDER BY id ASC LIMIT 1');
}

export async function findFirstActiveStaffByRole(roleCode) {
  return queryOne(
    `SELECT u.id
     FROM users u
     JOIN roles r ON r.id = u.role_id
     WHERE r.code = ? AND u.is_active = 1
     LIMIT 1`,
    [roleCode]
  );
}

export async function findDuplicateCustomer(mobile, email) {
  return queryOne(
    'SELECT id FROM customers WHERE mobile = ? OR (email IS NOT NULL AND LOWER(email) = LOWER(?))',
    [mobile, email || '']
  );
}

export async function registerCustomerAccount({ fullName, mobile, email, hash }) {
  return withTransaction(async (conn) => {
    const code = `CUS-${Date.now().toString().slice(-4)}`;
    const res = await execute(
      `INSERT INTO customers (customer_code, full_name, mobile, email, password_hash)
       VALUES (?, ?, ?, ?, ?)`,
      [code, fullName, mobile, email || null, hash],
      conn
    );
    const custId = Number(res.insertId);
    await execute(
      'INSERT IGNORE INTO customer_login (customer_id, login_identifier, password_hash) VALUES (?, ?, ?)',
      [custId, mobile, hash],
      conn
    );
    return custId;
  });
}

export async function findDuplicateStaff(username, email) {
  return queryOne(
    'SELECT id FROM users WHERE LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?)',
    [username, email]
  );
}

export async function registerStaffAccount({ fullName, username, email, mobile, hash }) {
  return withTransaction(async (conn) => {
    let salesRole = await queryOne("SELECT id FROM roles WHERE code = 'SALES_EXEC'", [], conn);
    let branch = await queryOne('SELECT id FROM branches WHERE is_main = 1 LIMIT 1', [], conn);
    let comp = await queryOne('SELECT id FROM companies LIMIT 1', [], conn);

    if (!salesRole || !branch || !comp) {
      await ensureBootstrapReferenceData(conn, { log: () => {} });
      salesRole = await queryOne("SELECT id FROM roles WHERE code = 'SALES_EXEC'", [], conn);
      branch = await queryOne('SELECT id FROM branches ORDER BY is_main DESC, id ASC LIMIT 1', [], conn);
      comp = await queryOne('SELECT id FROM companies ORDER BY id ASC LIMIT 1', [], conn);
    }

    if (!salesRole || !branch || !comp) {
      throw new Error('Core company, branch, or role master data is missing. Run migrations and setup first.');
    }

    const res = await execute(
      `INSERT INTO users (company_id, branch_id, role_id, username, email, full_name, password_hash, phone)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [comp.id, branch.id, salesRole.id, username, email, fullName, hash, mobile || null],
      conn
    );
    const userId = Number(res.insertId);
    await execute('INSERT IGNORE INTO user_roles (user_id, role_id, is_primary) VALUES (?, ?, 1)', [userId, salesRole.id], conn);
    await execute('INSERT IGNORE INTO user_branches (user_id, branch_id, is_default) VALUES (?, ?, 1)', [userId, branch.id], conn);
    return userId;
  });
}

export async function findAccountForReset(accountType, normalized) {
  if (accountType === 'customer') {
    return queryOne('SELECT id, full_name, mobile, email FROM customers WHERE mobile = ? OR LOWER(email) = LOWER(?)', [normalized, normalized]);
  }
  return queryOne('SELECT id, full_name, username, email FROM users WHERE LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?)', [normalized, normalized]);
}

export async function createResetToken({ isCustomer, accountId, identifier, tokenHash, expiresAt }) {
  await withTransaction(async (conn) => {
    await execute(
      'UPDATE password_reset_tokens SET used_at = NOW() WHERE account_type = ? AND account_id = ? AND used_at IS NULL',
      [isCustomer ? 'customer' : 'staff', accountId],
      conn
    );
    await execute(
      `INSERT INTO password_reset_tokens (account_type, account_id, identifier, token_hash, expires_at)
       VALUES (?, ?, ?, ?, ?)`,
      [isCustomer ? 'customer' : 'staff', accountId, identifier, tokenHash, expiresAt],
      conn
    );
    if (isCustomer) {
      await execute(
        `INSERT INTO customer_otp (customer_id, mobile_or_email, otp_code_hash, purpose, expires_at)
         VALUES (?, ?, ?, 'PASSWORD_RESET', ?)`,
        [accountId, identifier, tokenHash, expiresAt],
        conn
      );
    }
  });
}

export async function findValidResetToken(acctType, identifier, tokenHash) {
  return queryOne(
    `SELECT * FROM password_reset_tokens
     WHERE account_type = ? AND LOWER(identifier) = LOWER(?) AND token_hash = ? AND used_at IS NULL
     ORDER BY id DESC LIMIT 1`,
    [acctType, identifier, tokenHash]
  );
}

export async function completePasswordReset({ acctType, accountId, tokenId, newHash }) {
  await withTransaction(async (conn) => {
    if (acctType === 'staff') {
      await execute('UPDATE users SET password_hash = ? WHERE id = ?', [newHash, accountId], conn);
      await execute('UPDATE login_sessions SET is_active = 0, revoked_at = NOW() WHERE user_id = ?', [accountId], conn);
    } else {
      await execute('UPDATE customers SET password_hash = ? WHERE id = ?', [newHash, accountId], conn);
      await execute('UPDATE customer_login SET password_hash = ?, updated_at = NOW() WHERE customer_id = ?', [newHash, accountId], conn);
      await execute('UPDATE customer_sessions SET is_active = 0, revoked_at = NOW() WHERE customer_id = ?', [accountId], conn);
    }
    await execute('UPDATE password_reset_tokens SET used_at = NOW() WHERE id = ?', [tokenId], conn);
  });
}

export async function getPasswordHashForAccount(accountType, id) {
  if (accountType === 'staff') {
    return queryOne('SELECT id, password_hash, is_active FROM users WHERE id = ?', [id], pool);
  }
  const cust = await queryOne('SELECT id, full_name, mobile, email, password_hash FROM customers WHERE id = ?', [id], pool);
  if (!cust) return null;
  if (!cust.password_hash) {
    const loginRec = await queryOne('SELECT password_hash FROM customer_login WHERE customer_id = ?', [id], pool);
    if (loginRec?.password_hash) {
      return { ...cust, password_hash: loginRec.password_hash };
    }
  }
  return cust;
}

export async function updatePasswordHashForAccount(accountType, id, newHash, identifier = '') {
  if (accountType === 'staff') {
    await withTransaction(async (conn) => {
      await execute('UPDATE users SET password_hash = ? WHERE id = ?', [newHash, id], conn);
      await execute('UPDATE login_sessions SET is_active = 0, revoked_at = NOW() WHERE user_id = ?', [id], conn);
    });
  } else {
    await withTransaction(async (conn) => {
      await execute('UPDATE customers SET password_hash = ? WHERE id = ?', [newHash, id], conn);
      await execute(
        `INSERT INTO customer_login (customer_id, login_identifier, password_hash, last_login_at, updated_at)
         VALUES (?, ?, ?, NOW(), NOW())
         ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), updated_at = NOW()`,
        [id, identifier || String(id), newHash],
        conn
      );
      await execute('UPDATE customer_sessions SET is_active = 0, revoked_at = NOW() WHERE customer_id = ?', [id], conn);
    });
  }
}

export async function createCustomerOtp(customerId, identifier, hash, expiresAt) {
  await withTransaction(async (conn) => {
    await execute(
      `UPDATE customer_otp
       SET verified_at = NOW()
       WHERE customer_id = ? AND purpose = 'LOGIN' AND verified_at IS NULL`,
      [customerId],
      conn
    );
    await execute(
      `INSERT INTO customer_otp (customer_id, mobile_or_email, otp_code_hash, purpose, expires_at)
       VALUES (?, ?, ?, 'LOGIN', ?)`,
      [customerId, identifier, hash, expiresAt],
      conn
    );
  });
}

export async function findCustomerOtp(identifier, hash) {
  return queryOne(
    `SELECT o.id, o.expires_at, c.id AS customer_id, c.full_name, c.mobile, c.email
     FROM customer_otp o
     JOIN customers c ON c.id = o.customer_id
     WHERE (c.mobile = ? OR LOWER(c.email) = LOWER(?))
       AND o.otp_code_hash = ?
       AND o.purpose = 'LOGIN'
       AND o.verified_at IS NULL
     ORDER BY o.id DESC LIMIT 1`,
    [identifier, identifier, hash]
  );
}

export async function markCustomerOtpVerified(otpId) {
  await execute('UPDATE customer_otp SET verified_at = NOW() WHERE id = ?', [otpId]);
}

export async function revokeSession(accountType, jti) {
  if (accountType === 'staff') {
    await execute('UPDATE login_sessions SET is_active = 0, revoked_at = NOW() WHERE session_token_id = ?', [jti]);
  } else {
    await execute('UPDATE customer_sessions SET is_active = 0, revoked_at = NOW() WHERE session_token_id = ?', [jti]);
  }
}
