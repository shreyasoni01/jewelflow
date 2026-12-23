import { ensureBootstrapReferenceData, execute, query, queryOne, withTransaction } from '../config/database.js';
import { logAudit } from '../services/accountingService.js';

export async function getAllMasters() {
  const [
    company,
    branches,
    warehouses,
    metals,
    purities,
    categories,
    subcategories,
    stones,
    taxes,
    paymentModes,
    expenseCategories,
    calculationConfigs,
    roles,
    users,
    settingsRows,
    brands,
    designs,
    units,
    stoneShapes,
    stoneColors,
    stoneGrades,
    hsnMaster,
    warehouseLocations,
    accountGroups,
    accountTypes,
    numberingSequences,
    hallmarkCentres,
    permissions,
  ] = await Promise.all([
    queryOne('SELECT * FROM companies LIMIT 1'),
    query('SELECT * FROM branches ORDER BY is_main DESC, id ASC'),
    query('SELECT w.*, b.name AS branch_name FROM warehouses w JOIN branches b ON b.id = w.branch_id ORDER BY w.id ASC'),
    query('SELECT * FROM metals ORDER BY id ASC'),
    query('SELECT p.*, m.name AS metal_name, m.code AS metal_code FROM purities p JOIN metals m ON m.id = p.metal_id ORDER BY p.metal_id ASC, p.fineness DESC'),
    query('SELECT * FROM categories ORDER BY id ASC'),
    query('SELECT s.*, c.name AS category_name FROM subcategories s JOIN categories c ON c.id = s.category_id ORDER BY s.id ASC'),
    query('SELECT * FROM stones ORDER BY id ASC'),
    query('SELECT * FROM tax_configs ORDER BY id ASC'),
    query('SELECT * FROM payment_modes ORDER BY id ASC'),
    query('SELECT * FROM expense_categories ORDER BY id ASC'),
    query('SELECT * FROM calculation_configs ORDER BY is_default DESC, id ASC'),
    query('SELECT * FROM roles ORDER BY id ASC'),
    query(
      `SELECT u.id, u.username, u.email, u.full_name, u.phone, u.branch_id, u.role_id, u.is_active, u.last_login_at,
              b.name AS branch_name, r.name AS role_name, r.code AS role_code
       FROM users u
       JOIN branches b ON b.id = u.branch_id
       JOIN roles r ON r.id = u.role_id
       ORDER BY u.id ASC`
    ),
    query('SELECT setting_key, setting_value FROM system_settings'),
    query('SELECT * FROM brand_master ORDER BY id ASC'),
    query('SELECT d.*, c.name AS category_name FROM design_master d LEFT JOIN categories c ON c.id = d.category_id ORDER BY d.id ASC'),
    query('SELECT * FROM unit_master ORDER BY id ASC'),
    query('SELECT * FROM stone_shape_master ORDER BY id ASC'),
    query('SELECT * FROM stone_color_master ORDER BY id ASC'),
    query('SELECT * FROM stone_grade_master ORDER BY id ASC'),
    query('SELECT * FROM hsn_master ORDER BY hsn_code ASC'),
    query('SELECT wl.*, w.name AS warehouse_name FROM warehouse_locations wl JOIN warehouses w ON w.id = wl.warehouse_id ORDER BY wl.id ASC'),
    query('SELECT * FROM account_groups ORDER BY display_order ASC'),
    query('SELECT * FROM account_types ORDER BY id ASC'),
    query('SELECT * FROM numbering_sequences ORDER BY id ASC'),
    query('SELECT * FROM hallmark_centres ORDER BY id ASC'),
    query('SELECT * FROM permissions ORDER BY id ASC'),
  ]);

  const settings = Object.fromEntries(settingsRows.map((s) => [s.setting_key, s.setting_value]));
  return {
    company,
    branches,
    warehouses,
    warehouseLocations,
    metals,
    purities,
    categories,
    subcategories,
    brands,
    designs,
    units,
    stones,
    stoneShapes,
    stoneColors,
    stoneGrades,
    hsnMaster,
    taxes,
    paymentModes,
    expenseCategories,
    calculationConfigs,
    accountGroups,
    accountTypes,
    numberingSequences,
    hallmarkCentres,
    permissions,
    roles,
    users,
    settings,
  };
}

export async function createCategory({ code, name, hsn_code, default_making_type, default_making_value }) {
  const dup = await queryOne('SELECT id FROM categories WHERE LOWER(code) = LOWER(?) OR LOWER(name) = LOWER(?)', [code, name]);
  if (dup) return { conflict: true };
  return withTransaction(async (conn) => {
    const info = await execute(
      `INSERT INTO categories (code, name, hsn_code, default_making_type, default_making_value)
       VALUES (?, ?, ?, ?, ?)`,
      [String(code).toUpperCase(), String(name).trim(), hsn_code || '7113', default_making_type || 'per_gram', Number(default_making_value || 650)],
      conn
    );
    await execute(
      `INSERT IGNORE INTO category_master (id, code, name, hsn_code, default_making_type, default_making_value)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [info.insertId, String(code).toUpperCase(), String(name).trim(), hsn_code || '7113', default_making_type || 'per_gram', Number(default_making_value || 650)],
      conn
    );
    return queryOne('SELECT * FROM categories WHERE id = ?', [info.insertId], conn);
  });
}

export async function createBranch({ code, name, city, state, phone }) {
  const dup = await queryOne('SELECT id FROM branches WHERE LOWER(code) = LOWER(?)', [code]);
  if (dup) return { conflict: true };
  return withTransaction(async (conn) => {
    let comp = await queryOne('SELECT id FROM companies LIMIT 1', [], conn);
    if (!comp) {
      await ensureBootstrapReferenceData(conn);
      comp = await queryOne('SELECT id FROM companies LIMIT 1', [], conn);
    }
    if (!comp?.id) {
      throw new Error('Company master record is not initialized yet');
    }
    const info = await execute(
      `INSERT INTO branches (company_id, code, name, city, state, phone)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [comp.id, String(code).toUpperCase(), String(name).trim(), city || '', state || '', phone || ''],
      conn
    );
    await execute(
      "INSERT INTO warehouses (branch_id, code, name, location_type) VALUES (?, ?, ?, 'Showroom Vault')",
      [info.insertId, `WH-${String(code).toUpperCase()}`, `${String(name).trim()} Vault`],
      conn
    );
    return queryOne('SELECT * FROM branches WHERE id = ?', [info.insertId], conn);
  });
}

export async function createTax({ name, tax_type, hsn_code, cgst_rate, sgst_rate, igst_rate, cess_rate, effective_from }) {
  const info = await execute(
    `INSERT INTO tax_configs (name, tax_type, hsn_code, cgst_rate, sgst_rate, igst_rate, cess_rate, effective_from)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      name,
      tax_type || 'GST',
      hsn_code,
      Number(cgst_rate || 0),
      Number(sgst_rate || 0),
      Number(igst_rate || 0),
      Number(cess_rate || 0),
      effective_from || new Date().toISOString().slice(0, 10),
    ]
  );
  return queryOne('SELECT * FROM tax_configs WHERE id = ?', [info.insertId]);
}

export async function updateTax(id, body) {
  const existing = await queryOne('SELECT * FROM tax_configs WHERE id = ?', [id]);
  if (!existing) return null;
  const { name, tax_type, hsn_code, cgst_rate, sgst_rate, igst_rate, cess_rate, effective_from } = body;
  await execute(
    `UPDATE tax_configs
     SET name = COALESCE(?, name),
         tax_type = COALESCE(?, tax_type),
         hsn_code = COALESCE(?, hsn_code),
         cgst_rate = COALESCE(?, cgst_rate),
         sgst_rate = COALESCE(?, sgst_rate),
         igst_rate = COALESCE(?, igst_rate),
         cess_rate = COALESCE(?, cess_rate),
         effective_from = COALESCE(?, effective_from)
     WHERE id = ?`,
    [
      name ?? null,
      tax_type ?? null,
      hsn_code ?? null,
      cgst_rate !== undefined ? Number(cgst_rate) : null,
      sgst_rate !== undefined ? Number(sgst_rate) : null,
      igst_rate !== undefined ? Number(igst_rate) : null,
      cess_rate !== undefined ? Number(cess_rate) : null,
      effective_from ?? null,
      id,
    ]
  );
  return queryOne('SELECT * FROM tax_configs WHERE id = ?', [id]);
}

export async function createStone({ code, name, shape, color, grade, unit, default_rate }) {
  return withTransaction(async (conn) => {
    const info = await execute(
      `INSERT INTO stones (code, name, shape, color, grade, unit, default_rate)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [String(code).toUpperCase(), name, shape || 'Round', color || '', grade || '', unit || 'ct', Number(default_rate || 0)],
      conn
    );
    await execute(
      `INSERT IGNORE INTO stone_master (id, code, name, shape, color, grade, unit, default_rate)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [info.insertId, String(code).toUpperCase(), name, shape || 'Round', color || '', grade || '', unit || 'ct', Number(default_rate || 0)],
      conn
    );
    return queryOne('SELECT * FROM stones WHERE id = ?', [info.insertId], conn);
  });
}

export async function createBrand({ code, name, origin_city, description }) {
  const dup = await queryOne('SELECT id FROM brand_master WHERE LOWER(code) = LOWER(?)', [code]);
  if (dup) return { conflict: true };
  const info = await execute('INSERT INTO brand_master (code, name, origin_city, description) VALUES (?, ?, ?, ?)', [
    String(code).toUpperCase(),
    String(name).trim(),
    origin_city || '',
    description || '',
  ]);
  return queryOne('SELECT * FROM brand_master WHERE id = ?', [info.insertId]);
}

export async function createDesign({ code, name, category_id, collection_name, artisan_style }) {
  const dup = await queryOne('SELECT id FROM design_master WHERE LOWER(code) = LOWER(?)', [code]);
  if (dup) return { conflict: true };
  const info = await execute(
    'INSERT INTO design_master (code, name, category_id, collection_name, artisan_style) VALUES (?, ?, ?, ?, ?)',
    [String(code).toUpperCase(), String(name).trim(), category_id ? Number(category_id) : null, collection_name || '', artisan_style || '']
  );
  return queryOne('SELECT * FROM design_master WHERE id = ?', [info.insertId]);
}

export async function createUnit({ code, name, symbol, description, conversion_factor }) {
  const dup = await queryOne('SELECT id FROM unit_master WHERE LOWER(code) = LOWER(?)', [code]);
  if (dup) return { conflict: true };
  const info = await execute('INSERT INTO unit_master (code, name, symbol, description, conversion_factor) VALUES (?, ?, ?, ?, ?)', [
    String(code).toUpperCase(),
    String(name).trim(),
    String(symbol).trim(),
    description || '',
    Number(conversion_factor || 1),
  ]);
  return queryOne('SELECT * FROM unit_master WHERE id = ?', [info.insertId]);
}

export async function createHsn({ hsn_code, description, default_cgst_rate, default_sgst_rate, default_igst_rate }) {
  const dup = await queryOne('SELECT id FROM hsn_master WHERE hsn_code = ?', [String(hsn_code).trim()]);
  if (dup) return { conflict: true };
  const info = await execute(
    'INSERT INTO hsn_master (hsn_code, description, default_cgst_rate, default_sgst_rate, default_igst_rate) VALUES (?, ?, ?, ?, ?)',
    [String(hsn_code).trim(), String(description).trim(), Number(default_cgst_rate || 1.5), Number(default_sgst_rate || 1.5), Number(default_igst_rate || 3.0)]
  );
  return queryOne('SELECT * FROM hsn_master WHERE id = ?', [info.insertId]);
}

export async function createWarehouseLocation({ warehouse_id, code, name, rack_no, tray_no, security_zone }) {
  const dup = await queryOne('SELECT id FROM warehouse_locations WHERE LOWER(code) = LOWER(?)', [code]);
  if (dup) return { conflict: true };
  const info = await execute(
    'INSERT INTO warehouse_locations (warehouse_id, code, name, rack_no, tray_no, security_zone) VALUES (?, ?, ?, ?, ?, ?)',
    [Number(warehouse_id), String(code).toUpperCase(), String(name).trim(), rack_no || '', tray_no || '', security_zone || 'Vault-A']
  );
  return queryOne('SELECT * FROM warehouse_locations WHERE id = ?', [info.insertId]);
}

export async function updateNumberingSequence(id, { prefix, next_number, padding }) {
  const existing = await queryOne('SELECT * FROM numbering_sequences WHERE id = ?', [id]);
  if (!existing) return null;
  const cleanPrefix = typeof prefix === 'string' && prefix.trim() ? prefix.trim() : null;
  const cleanNext =
    next_number !== undefined && next_number !== null && Number.isFinite(Number(next_number))
      ? Math.max(1, Math.floor(Number(next_number)))
      : null;
  const cleanPadding =
    padding !== undefined && padding !== null && Number.isFinite(Number(padding))
      ? Math.max(1, Math.min(8, Math.floor(Number(padding))))
      : null;

  await withTransaction(async (conn) => {
    await execute(
      'UPDATE numbering_sequences SET prefix = COALESCE(?, prefix), next_number = COALESCE(?, next_number), padding = COALESCE(?, padding), updated_at = NOW() WHERE id = ?',
      [cleanPrefix, cleanNext, cleanPadding, id],
      conn
    );
    if (existing.module_code === 'SALES_INVOICE') {
      const updated = await queryOne('SELECT prefix, next_number, padding FROM numbering_sequences WHERE id = ?', [id], conn);
      if (updated) {
        for (const [k, v] of [
          ['invoice_prefix', updated.prefix],
          ['invoice_next_number', String(updated.next_number)],
          ['invoice_padding', String(updated.padding)],
        ]) {
          await execute(
            `INSERT INTO system_settings (setting_key, setting_group, setting_value, updated_by, updated_at)
             VALUES (?, 'Invoice', ?, 'Admin', NOW())
             ON DUPLICATE KEY UPDATE
               setting_value = VALUES(setting_value),
               updated_by = VALUES(updated_by),
               updated_at = NOW()`,
            [k, v],
            conn
          );
          await execute(
            `INSERT INTO settings (setting_key, setting_group, setting_value, updated_by, updated_at)
             VALUES (?, 'Invoice', ?, 'Admin', NOW())
             ON DUPLICATE KEY UPDATE
               setting_value = VALUES(setting_value),
               updated_by = VALUES(updated_by),
               updated_at = NOW()`,
            [k, v],
            conn
          );
        }
      }
    }
  });
  return queryOne('SELECT * FROM numbering_sequences WHERE id = ?', [id]);
}

const ALLOWED_TOGGLE_TABLES = new Set([
  'branches',
  'categories',
  'stones',
  'tax_configs',
  'users',
  'brand_master',
  'design_master',
  'unit_master',
  'hsn_master',
  'warehouse_locations',
  'hallmark_centres',
]);

export async function toggleGenericMaster(table, id) {
  if (!ALLOWED_TOGGLE_TABLES.has(table)) return { invalid: true };
  const row = await queryOne(`SELECT id, is_active FROM ${table} WHERE id = ?`, [id]);
  if (!row) return null;
  const nextVal = row.is_active ? 0 : 1;
  await execute(`UPDATE ${table} SET is_active = ? WHERE id = ?`, [nextVal, row.id]);
  return { id: row.id, is_active: nextVal };
}

export async function updateBranch(id, { name, city, state, phone }) {
  const existing = await queryOne('SELECT * FROM branches WHERE id = ?', [id]);
  if (!existing) return null;
  await execute(
    'UPDATE branches SET name = COALESCE(?, name), city = COALESCE(?, city), state = COALESCE(?, state), phone = COALESCE(?, phone) WHERE id = ?',
    [name || null, city ?? null, state ?? null, phone ?? null, id]
  );
  return queryOne('SELECT * FROM branches WHERE id = ?', [id]);
}

export async function createStaffUser({ fullName, username, email, phone, branchId, roleId, passwordHash }) {
  const dup = await queryOne('SELECT id FROM users WHERE LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?)', [username, email]);
  if (dup) return { conflict: true };
  return withTransaction(async (conn) => {
    let comp = await queryOne('SELECT id FROM companies LIMIT 1', [], conn);
    if (!comp) {
      await ensureBootstrapReferenceData(conn);
      comp = await queryOne('SELECT id FROM companies LIMIT 1', [], conn);
    }
    if (!comp?.id) {
      throw new Error('Company master record is not initialized yet');
    }
    const info = await execute(
      `INSERT INTO users (company_id, branch_id, role_id, username, email, full_name, password_hash, phone, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [comp.id, Number(branchId), Number(roleId), username, email, fullName, passwordHash, phone || ''],
      conn
    );
    const userId = Number(info.insertId);
    await execute('INSERT IGNORE INTO user_roles (user_id, role_id, is_primary) VALUES (?, ?, 1)', [userId, Number(roleId)], conn);
    await execute('INSERT IGNORE INTO user_branches (user_id, branch_id, is_default) VALUES (?, ?, 1)', [userId, Number(branchId)], conn);
    return queryOne('SELECT id, username, email, full_name, phone, branch_id, role_id, is_active FROM users WHERE id = ?', [userId], conn);
  });
}

export async function updateStaffUser(id, { fullName, phone, branchId, roleId, isActive, newPasswordHash }) {
  const existing = await queryOne('SELECT id, username FROM users WHERE id = ?', [id]);
  if (!existing) return null;
  await withTransaction(async (conn) => {
    await execute(
      `UPDATE users
       SET full_name = COALESCE(?, full_name),
           phone = COALESCE(?, phone),
           branch_id = COALESCE(?, branch_id),
           role_id = COALESCE(?, role_id),
           is_active = COALESCE(?, is_active)
       WHERE id = ?`,
      [
        fullName || null,
        phone ?? null,
        branchId ? Number(branchId) : null,
        roleId ? Number(roleId) : null,
        isActive !== undefined ? (isActive ? 1 : 0) : null,
        id,
      ],
      conn
    );
    if (roleId) {
      await execute('DELETE FROM user_roles WHERE user_id = ?', [id], conn);
      await execute('INSERT IGNORE INTO user_roles (user_id, role_id, is_primary) VALUES (?, ?, 1)', [id, Number(roleId)], conn);
    }
    if (branchId) {
      await execute('UPDATE user_branches SET is_default = 0 WHERE user_id = ?', [id], conn);
      await execute('INSERT IGNORE INTO user_branches (user_id, branch_id, is_default) VALUES (?, ?, 1)', [id, Number(branchId)], conn);
      await execute('UPDATE user_branches SET is_default = 1 WHERE user_id = ? AND branch_id = ?', [id, Number(branchId)], conn);
    }
    if (newPasswordHash) {
      await execute('UPDATE users SET password_hash = ? WHERE id = ?', [newPasswordHash, id], conn);
    }
  });
  return queryOne('SELECT id, username, email, full_name, phone, branch_id, role_id, is_active FROM users WHERE id = ?', [id]);
}

export async function updateRolePermissions(id, permissions) {
  const existing = await queryOne('SELECT id, code, permissions_json FROM roles WHERE id = ?', [id]);
  if (!existing) return null;
  await withTransaction(async (conn) => {
    await execute('UPDATE roles SET permissions_json = ? WHERE id = ?', [JSON.stringify(permissions), id], conn);
    await execute('DELETE FROM role_permissions WHERE role_id = ?', [id], conn);
    const permRows = await query('SELECT id, code FROM permissions', [], conn);
    const permMap = new Map(permRows.map((p) => [p.code, p.id]));
    for (const pcode of permissions) {
      const pid = permMap.get(String(pcode));
      if (pid) await execute('INSERT IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)', [id, pid], conn);
    }
  });
  return {
    existing,
    updated: await queryOne('SELECT * FROM roles WHERE id = ?', [id]),
  };
}

export async function getSettings() {
  const [company, rows] = await Promise.all([
    queryOne('SELECT * FROM companies LIMIT 1'),
    query('SELECT * FROM system_settings ORDER BY setting_group, setting_key'),
  ]);
  const settings = Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value]));
  return { company, settings, rows };
}

export async function saveSettings({ company, settings, actor, userId, ipAddress }) {
  await withTransaction(async (conn) => {
    if (company) {
      const firstComp = await queryOne('SELECT id FROM companies ORDER BY id ASC LIMIT 1', [], conn);
      if (firstComp) {
        await execute(
          `UPDATE companies
           SET name = COALESCE(?, name),
               legal_name = COALESCE(?, legal_name),
               gstin = COALESCE(?, gstin),
               pan = COALESCE(?, pan),
               hm_license_no = COALESCE(?, hm_license_no),
               phone = COALESCE(?, phone),
               email = COALESCE(?, email),
               address = COALESCE(?, address)
           WHERE id = ?`,
          [
            company.name || null,
            company.legal_name || null,
            company.gstin ?? null,
            company.pan ?? null,
            company.hm_license_no ?? null,
            company.phone ?? null,
            company.email ?? null,
            company.address ?? null,
            firstComp.id,
          ],
          conn
        );
      }
    }

    if (settings && typeof settings === 'object') {
      for (const [key, val] of Object.entries(settings)) {
        const group = key.startsWith('invoice')
          ? 'Invoice'
          : key.includes('gst')
          ? 'GST'
          : key.includes('backup')
          ? 'Backup'
          : 'General';
        const strVal = String(val ?? '');
        await execute(
          `INSERT INTO system_settings (setting_key, setting_group, setting_value, updated_by, updated_at)
           VALUES (?, ?, ?, ?, NOW())
           ON DUPLICATE KEY UPDATE
             setting_value = VALUES(setting_value),
             updated_by = VALUES(updated_by),
             updated_at = NOW()`,
          [key, group, strVal, actor],
          conn
        );
        await execute(
          `INSERT INTO settings (setting_key, setting_group, setting_value, updated_by, updated_at)
           VALUES (?, ?, ?, ?, NOW())
           ON DUPLICATE KEY UPDATE
             setting_value = VALUES(setting_value),
             updated_by = VALUES(updated_by),
             updated_at = NOW()`,
          [key, group, strVal, actor],
          conn
        );
      }

      const rawInvPrefix = settings.invoice_prefix !== undefined ? String(settings.invoice_prefix).trim() : null;
      const rawInvNext = settings.invoice_next_number !== undefined ? Number(settings.invoice_next_number) : null;
      const rawInvPad = settings.invoice_padding !== undefined ? Number(settings.invoice_padding) : null;
      const cleanInvPrefix = rawInvPrefix && rawInvPrefix.length > 0 ? rawInvPrefix : null;
      const cleanInvNext = rawInvNext !== null && Number.isFinite(rawInvNext) && rawInvNext >= 1 ? Math.floor(rawInvNext) : null;
      const cleanInvPad = rawInvPad !== null && Number.isFinite(rawInvPad) ? Math.max(1, Math.min(8, Math.floor(rawInvPad))) : null;
      if (cleanInvPrefix !== null || cleanInvNext !== null || cleanInvPad !== null) {
        await execute(
          `UPDATE numbering_sequences
           SET prefix = COALESCE(?, prefix),
               next_number = COALESCE(?, next_number),
               padding = COALESCE(?, padding),
               updated_at = NOW()
           WHERE module_code = 'SALES_INVOICE'`,
          [cleanInvPrefix, cleanInvNext, cleanInvPad],
          conn
        );
      }
    }

    await logAudit(
      {
        userId,
        userName: actor,
        module: 'Settings',
        action: 'UPDATE_SYSTEM_SETTINGS',
        referenceType: 'SystemSettings',
        referenceId: 'GLOBAL',
        newValue: { companyUpdated: Boolean(company), keys: settings ? Object.keys(settings) : [] },
        ipAddress,
      },
      conn
    );
  });

  const [updatedCompany, rows] = await Promise.all([
    queryOne('SELECT * FROM companies LIMIT 1'),
    query('SELECT setting_key, setting_value FROM system_settings'),
  ]);
  return {
    company: updatedCompany,
    settings: Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value])),
  };
}

export async function exportBackupSnapshot(exportedBy) {
  const [company, branches, categories, system_settings, ornCount, invCount, custCount, accounts, journal_entries] = await Promise.all([
    query('SELECT * FROM companies'),
    query('SELECT * FROM branches'),
    query('SELECT * FROM categories'),
    query('SELECT * FROM system_settings'),
    queryOne('SELECT COUNT(*) AS c FROM ornaments'),
    queryOne('SELECT COUNT(*) AS c FROM sales_invoices'),
    queryOne('SELECT COUNT(*) AS c FROM customers'),
    query('SELECT * FROM accounts'),
    query('SELECT * FROM journal_entries ORDER BY id DESC LIMIT 200'),
  ]);
  return {
    exportedAt: new Date().toISOString(),
    exportedBy,
    company,
    branches,
    categories,
    system_settings,
    ornamentsCount: ornCount?.c || 0,
    invoicesCount: invCount?.c || 0,
    customersCount: custCount?.c || 0,
    accounts,
    journal_entries,
  };
}

function parseMetaJson(raw) {
  try {
    const parsed = JSON.parse(String(raw || '{}'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

async function safeCountQuery(sql, params = [], executor = undefined) {
  try {
    const row = executor ? await queryOne(sql, params, executor) : await queryOne(sql, params);
    return Number(row?.cnt || 0);
  } catch {
    return 0;
  }
}

async function safeSelectAll(sql, params = []) {
  try {
    return await query(sql, params);
  } catch {
    return [];
  }
}

export async function updateCategory(id, payload = {}) {
  const existing = await queryOne('SELECT * FROM categories WHERE id = ?', [id]);
  if (!existing) return null;

  const { code, name, hsn_code, default_making_type, default_making_value, is_active } = payload;
  const nextCode = code ? String(code).trim().toUpperCase() : String(existing.code);
  const nextName = name ? String(name).trim() : String(existing.name);
  const nextHsn = hsn_code !== undefined ? String(hsn_code).trim() : String(existing.hsn_code || '7113');
  const nextType = default_making_type || existing.default_making_type || 'per_gram';
  const nextVal =
    default_making_value !== undefined ? Number(default_making_value) : Number(existing.default_making_value || 650);
  const nextActive = is_active !== undefined ? (is_active ? 1 : 0) : Number(existing.is_active ?? 1);

  const dup = await queryOne(
    'SELECT id FROM categories WHERE (LOWER(code) = LOWER(?) OR LOWER(name) = LOWER(?)) AND id != ?',
    [nextCode, nextName, id]
  );
  if (dup) return { conflict: true };

  await withTransaction(async (conn) => {
    await execute(
      `UPDATE categories
       SET code = ?, name = ?, hsn_code = ?, default_making_type = ?, default_making_value = ?, is_active = ?
       WHERE id = ?`,
      [nextCode, nextName, nextHsn, nextType, nextVal, nextActive, id],
      conn
    );
    await execute(
      `UPDATE category_master
       SET code = ?, name = ?, hsn_code = ?, default_making_type = ?, default_making_value = ?, is_active = ?
       WHERE id = ?`,
      [nextCode, nextName, nextHsn, nextType, nextVal, nextActive, id],
      conn
    ).catch(() => {});
    await execute(
      `UPDATE master_dropdown_options
       SET code = ?, label = ?, is_active = ?, meta_json = ?, updated_at = NOW()
       WHERE group_key = 'category' AND (label = ? OR CAST(JSON_UNQUOTE(JSON_EXTRACT(meta_json, '$.category_id')) AS UNSIGNED) = ?)`,
      [
        nextCode,
        nextName,
        nextActive,
        JSON.stringify({ category_id: id, hsn_code: nextHsn, default_making_value: nextVal }),
        existing.name,
        id,
      ],
      conn
    ).catch(() => {});
  });

  return queryOne('SELECT * FROM categories WHERE id = ?', [id]);
}

export async function listDropdownOptions({ groupKey = null, includeInactive = true } = {}) {
  const conds = ['1=1'];
  const params = [];
  if (groupKey) {
    conds.push('group_key = ?');
    params.push(String(groupKey).trim());
  }
  if (!includeInactive) {
    conds.push('is_active = 1');
  }
  const rows = await query(
    `SELECT * FROM master_dropdown_options
     WHERE ${conds.join(' AND ')}
     ORDER BY group_key ASC, display_order ASC, id ASC`,
    params
  );
  return rows.map((r) => ({ ...r, meta: parseMetaJson(r.meta_json) }));
}

async function getDropdownOptionUsageCount(row) {
  const meta = parseMetaJson(row.meta_json);
  const label = String(row.label || '').trim();
  const code = String(row.code || '').trim();
  let count = 0;

  if (row.group_key === 'category') {
    const catId = Number(meta.category_id || 0);
    if (catId > 0) count += await safeCountQuery('SELECT COUNT(*) AS cnt FROM ornaments WHERE category_id = ?', [catId]);
    count += await safeCountQuery("SELECT COUNT(*) AS cnt FROM sales_invoice_items WHERE LOWER(COALESCE(category_name, '')) = LOWER(?)", [label]);
    count += await safeCountQuery("SELECT COUNT(*) AS cnt FROM non_stock_orders WHERE LOWER(COALESCE(category_name, '')) = LOWER(?)", [label]);
    count += await safeCountQuery("SELECT COUNT(*) AS cnt FROM customer_jewellery_orders WHERE LOWER(COALESCE(category_name, '')) = LOWER(?)", [label]);
  } else if (row.group_key === 'ornament_type') {
    count += await safeCountQuery("SELECT COUNT(*) AS cnt FROM ornaments WHERE LOWER(COALESCE(ornament_type, '')) = LOWER(?)", [label]);
  } else if (row.group_key === 'metal_type') {
    const metId = Number(meta.metal_id || 0);
    if (metId > 0) count += await safeCountQuery('SELECT COUNT(*) AS cnt FROM ornaments WHERE metal_id = ?', [metId]);
    count += await safeCountQuery("SELECT COUNT(*) AS cnt FROM sales_invoice_items WHERE LOWER(COALESCE(metal_name, '')) = LOWER(?)", [label]);
    count += await safeCountQuery("SELECT COUNT(*) AS cnt FROM non_stock_orders WHERE LOWER(COALESCE(metal_name, '')) = LOWER(?)", [label]);
  } else if (row.group_key === 'purity') {
    const purId = Number(meta.purity_id || 0);
    if (purId > 0) count += await safeCountQuery('SELECT COUNT(*) AS cnt FROM ornaments WHERE purity_id = ?', [purId]);
    count += await safeCountQuery("SELECT COUNT(*) AS cnt FROM sales_invoice_items WHERE LOWER(COALESCE(purity_name, '')) = LOWER(?)", [label]);
    count += await safeCountQuery("SELECT COUNT(*) AS cnt FROM non_stock_orders WHERE LOWER(COALESCE(purity_name, '')) = LOWER(?)", [label]);
  } else if (row.group_key === 'item_type') {
    count += await safeCountQuery("SELECT COUNT(*) AS cnt FROM ornaments WHERE LOWER(COALESCE(ornament_type, '')) = LOWER(?)", [label]);
    count += await safeCountQuery("SELECT COUNT(*) AS cnt FROM sales_invoice_items WHERE LOWER(COALESCE(category_name, '')) = LOWER(?)", [label]);
    count += await safeCountQuery("SELECT COUNT(*) AS cnt FROM non_stock_orders WHERE LOWER(COALESCE(category_name, '')) = LOWER(?)", [label]);
    count += await safeCountQuery("SELECT COUNT(*) AS cnt FROM customer_jewellery_orders WHERE LOWER(COALESCE(item_type, '')) = LOWER(?)", [label]);
  } else if (row.group_key === 'size') {
    count += await safeCountQuery("SELECT COUNT(*) AS cnt FROM ornaments WHERE LOWER(COALESCE(size, '')) = LOWER(?)", [label]);
    count += await safeCountQuery("SELECT COUNT(*) AS cnt FROM sales_invoice_items WHERE LOWER(COALESCE(size, '')) = LOWER(?)", [label]);
    count += await safeCountQuery("SELECT COUNT(*) AS cnt FROM non_stock_orders WHERE LOWER(COALESCE(size, '')) = LOWER(?)", [label]);
    count += await safeCountQuery("SELECT COUNT(*) AS cnt FROM customer_jewellery_orders WHERE LOWER(COALESCE(size, '')) = LOWER(?)", [label]);
  } else if (row.group_key === 'hsn_code') {
    const hsnVal = String(meta.hsn_code || code || label.split('—')[0]).trim();
    if (hsnVal) {
      count += await safeCountQuery('SELECT COUNT(*) AS cnt FROM categories WHERE hsn_code = ?', [hsnVal]);
      count += await safeCountQuery('SELECT COUNT(*) AS cnt FROM sales_invoice_items WHERE hsn_code = ?', [hsnVal]);
      count += await safeCountQuery('SELECT COUNT(*) AS cnt FROM non_stock_orders WHERE hsn_code = ?', [hsnVal]);
    }
  } else if (row.group_key === 'ornament_status') {
    count += await safeCountQuery('SELECT COUNT(*) AS cnt FROM ornaments WHERE LOWER(status) = LOWER(?)', [label]);
  }
  return count;
}

export async function createDropdownOption({ groupKey, code, label, meta }, user = {}) {
  const cleanGroup = String(groupKey || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
  const cleanLabel = String(label || '').trim();
  const cleanCode = String(code || cleanLabel.slice(0, 8).replace(/[^a-zA-Z0-9]/g, '')).trim().toUpperCase();
  if (!cleanGroup || !cleanLabel) return { validationError: 'Dropdown group and option label are required.' };

  const dup = await queryOne(
    'SELECT id FROM master_dropdown_options WHERE group_key = ? AND LOWER(label) = LOWER(?)',
    [cleanGroup, cleanLabel]
  );
  if (dup) return { conflict: `Option "${cleanLabel}" already exists in ${cleanGroup}.` };

  const metaObj = meta && typeof meta === 'object' ? { ...meta } : {};
  const ordRow = await queryOne(
    'SELECT COALESCE(MAX(display_order), 0) + 1 AS nxt FROM master_dropdown_options WHERE group_key = ?',
    [cleanGroup]
  );
  const nextOrder = Number(ordRow?.nxt || 1);

  const created = await withTransaction(async (conn) => {
    if (cleanGroup === 'category') {
      const catCode = cleanCode || cleanLabel.slice(0, 4).toUpperCase();
      const existingCat = await queryOne(
        'SELECT id FROM categories WHERE LOWER(name) = LOWER(?) OR LOWER(code) = LOWER(?)',
        [cleanLabel, catCode],
        conn
      );
      if (existingCat) {
        metaObj.category_id = existingCat.id;
      } else {
        const hsn = String(metaObj.hsn_code || '7113');
        const mkVal = Number(metaObj.default_making_value || 650);
        const catInfo = await execute(
          `INSERT INTO categories (code, name, hsn_code, default_making_type, default_making_value)
           VALUES (?, ?, ?, 'per_gram', ?)`,
          [catCode, cleanLabel, hsn, mkVal],
          conn
        );
        await execute(
          `INSERT IGNORE INTO category_master (id, code, name, hsn_code, default_making_type, default_making_value)
           VALUES (?, ?, ?, ?, 'per_gram', ?)`,
          [catInfo.insertId, catCode, cleanLabel, hsn, mkVal],
          conn
        ).catch(() => {});
        metaObj.category_id = Number(catInfo.insertId);
        metaObj.hsn_code = hsn;
        metaObj.default_making_value = mkVal;
      }
    } else if (cleanGroup === 'metal_type' && cleanLabel.toLowerCase() !== 'other') {
      const mCode = cleanCode || cleanLabel.slice(0, 3).toUpperCase();
      const existingMet = await queryOne(
        'SELECT id FROM metals WHERE LOWER(name) = LOWER(?) OR LOWER(code) = LOWER(?)',
        [cleanLabel, mCode],
        conn
      );
      if (existingMet) {
        metaObj.metal_id = existingMet.id;
      } else {
        const metInfo = await execute(
          `INSERT INTO metals (code, name, unit, is_active) VALUES (?, ?, 'gm', 1)`,
          [mCode, cleanLabel],
          conn
        );
        await execute(
          `INSERT IGNORE INTO metal_master (id, code, name, unit, is_active) VALUES (?, ?, ?, 'gm', 1)`,
          [metInfo.insertId, mCode, cleanLabel],
          conn
        ).catch(() => {});
        metaObj.metal_id = Number(metInfo.insertId);
      }
    } else if (cleanGroup === 'purity') {
      const pCode = (cleanCode || cleanLabel).toUpperCase();
      const existingPur = await queryOne(
        'SELECT id, metal_id, fineness FROM purities WHERE UPPER(code) = UPPER(?)',
        [pCode],
        conn
      );
      if (existingPur) {
        metaObj.purity_id = existingPur.id;
        metaObj.metal_id = existingPur.metal_id;
        metaObj.fineness = existingPur.fineness;
      } else {
        const firstMetal = await queryOne('SELECT id FROM metals ORDER BY id ASC LIMIT 1', [], conn);
        const metalId = Number(metaObj.metal_id || firstMetal?.id || 1);
        const fineness = Math.min(1, Math.max(0.01, Number(metaObj.fineness || 0.916)));
        const displayName = String(metaObj.display_name || cleanLabel);
        const purInfo = await execute(
          `INSERT INTO purities (metal_id, code, name, fineness, is_active) VALUES (?, ?, ?, ?, 1)`,
          [metalId, pCode, displayName, fineness],
          conn
        );
        await execute(
          `INSERT IGNORE INTO purity_master (id, metal_id, code, name, fineness, karat_label, is_active)
           VALUES (?, ?, ?, ?, ?, ?, 1)`,
          [purInfo.insertId, metalId, pCode, displayName, fineness, pCode],
          conn
        ).catch(() => {});
        metaObj.purity_id = Number(purInfo.insertId);
        metaObj.metal_id = metalId;
        metaObj.fineness = fineness;
      }
    } else if (cleanGroup === 'hsn_code') {
      const hsnCode = String(metaObj.hsn_code || cleanCode || cleanLabel.split(/[\s—-]/)[0]).trim();
      const gst = Number(metaObj.gst_rate ?? 3);
      if (hsnCode) {
        const existingHsn = await queryOne('SELECT id FROM hsn_master WHERE hsn_code = ?', [hsnCode], conn);
        if (!existingHsn) {
          const half = Number((gst / 2).toFixed(2));
          const hInfo = await execute(
            `INSERT INTO hsn_master (hsn_code, description, default_cgst_rate, default_sgst_rate, default_igst_rate, is_active)
             VALUES (?, ?, ?, ?, ?, 1)`,
            [hsnCode, cleanLabel, half, half, gst],
            conn
          );
          metaObj.hsn_id = Number(hInfo.insertId);
        } else {
          metaObj.hsn_id = existingHsn.id;
        }
        metaObj.hsn_code = hsnCode;
        metaObj.gst_rate = gst;
      }
    }

    const ins = await execute(
      `INSERT INTO master_dropdown_options (group_key, code, label, meta_json, display_order, is_active, is_system)
       VALUES (?, ?, ?, ?, ?, 1, 0)`,
      [cleanGroup, cleanCode, cleanLabel, JSON.stringify(metaObj), nextOrder],
      conn
    );

    await logAudit(
      {
        userId: user.id,
        userName: user.fullName || 'Staff',
        module: 'Masters',
        action: 'CREATE_DROPDOWN_OPTION',
        referenceType: 'DropdownOption',
        referenceId: String(ins.insertId),
        newValue: { groupKey: cleanGroup, code: cleanCode, label: cleanLabel },
      },
      conn
    );

    return queryOne('SELECT * FROM master_dropdown_options WHERE id = ?', [ins.insertId], conn);
  });

  return { ...created, meta: parseMetaJson(created?.meta_json) };
}

export async function reorderDropdownOptions(groupKey, orderedIds) {
  await withTransaction(async (conn) => {
    for (let idx = 0; idx < orderedIds.length; idx += 1) {
      await execute(
        'UPDATE master_dropdown_options SET display_order = ?, updated_at = NOW() WHERE id = ? AND group_key = ?',
        [idx + 1, Number(orderedIds[idx]), String(groupKey)],
        conn
      );
    }
  });
  return listDropdownOptions({ groupKey, includeInactive: true });
}

export async function toggleDropdownOption(id) {
  const row = await queryOne('SELECT * FROM master_dropdown_options WHERE id = ?', [id]);
  if (!row) return null;

  const nextActive = row.is_active ? 0 : 1;
  const meta = parseMetaJson(row.meta_json);

  await withTransaction(async (conn) => {
    await execute(
      'UPDATE master_dropdown_options SET is_active = ?, updated_at = NOW() WHERE id = ?',
      [nextActive, id],
      conn
    );
    if (row.group_key === 'category' && meta.category_id) {
      await execute('UPDATE categories SET is_active = ? WHERE id = ?', [nextActive, Number(meta.category_id)], conn);
      await execute('UPDATE category_master SET is_active = ? WHERE id = ?', [nextActive, Number(meta.category_id)], conn).catch(() => {});
    } else if (row.group_key === 'metal_type' && meta.metal_id) {
      await execute('UPDATE metals SET is_active = ? WHERE id = ?', [nextActive, Number(meta.metal_id)], conn);
      await execute('UPDATE metal_master SET is_active = ? WHERE id = ?', [nextActive, Number(meta.metal_id)], conn).catch(() => {});
    } else if (row.group_key === 'purity' && meta.purity_id) {
      await execute('UPDATE purities SET is_active = ? WHERE id = ?', [nextActive, Number(meta.purity_id)], conn);
      await execute('UPDATE purity_master SET is_active = ? WHERE id = ?', [nextActive, Number(meta.purity_id)], conn).catch(() => {});
    } else if (row.group_key === 'hsn_code' && meta.hsn_id) {
      await execute('UPDATE hsn_master SET is_active = ? WHERE id = ?', [nextActive, Number(meta.hsn_id)], conn);
    }
  });

  const updated = await queryOne('SELECT * FROM master_dropdown_options WHERE id = ?', [id]);
  return { ...updated, meta: parseMetaJson(updated?.meta_json) };
}

export async function updateDropdownOption(id, payload = {}, user = {}) {
  const existing = await queryOne('SELECT * FROM master_dropdown_options WHERE id = ?', [id]);
  if (!existing) return null;

  const { code, label, meta, displayOrder, isActive } = payload;
  const nextLabel = label !== undefined ? String(label).trim() : String(existing.label);
  const nextCode = code !== undefined ? String(code).trim().toUpperCase() : String(existing.code || '');
  if (!nextLabel) return { validationError: 'Option label cannot be empty.' };

  const dup = await queryOne(
    'SELECT id FROM master_dropdown_options WHERE group_key = ? AND LOWER(label) = LOWER(?) AND id != ?',
    [existing.group_key, nextLabel, id]
  );
  if (dup) return { conflict: `Another option in ${existing.group_key} already uses "${nextLabel}".` };

  const prevMeta = parseMetaJson(existing.meta_json);
  const nextMeta = meta && typeof meta === 'object' ? { ...prevMeta, ...meta } : prevMeta;
  const nextOrder =
    displayOrder !== undefined && Number.isFinite(Number(displayOrder))
      ? Number(displayOrder)
      : Number(existing.display_order || 1);
  const nextActive = isActive !== undefined ? (isActive ? 1 : 0) : Number(existing.is_active ?? 1);

  await withTransaction(async (conn) => {
    await execute(
      `UPDATE master_dropdown_options
       SET code = ?, label = ?, meta_json = ?, display_order = ?, is_active = ?, updated_at = NOW()
       WHERE id = ?`,
      [nextCode, nextLabel, JSON.stringify(nextMeta), nextOrder, nextActive, id],
      conn
    );
    if (existing.group_key === 'category' && prevMeta.category_id) {
      await execute('UPDATE categories SET code = ?, name = ?, is_active = ? WHERE id = ?', [nextCode || existing.code, nextLabel, nextActive, Number(prevMeta.category_id)], conn);
      await execute('UPDATE category_master SET code = ?, name = ?, is_active = ? WHERE id = ?', [nextCode || existing.code, nextLabel, nextActive, Number(prevMeta.category_id)], conn).catch(() => {});
    } else if (existing.group_key === 'metal_type' && prevMeta.metal_id) {
      await execute('UPDATE metals SET code = ?, name = ?, is_active = ? WHERE id = ?', [nextCode || existing.code, nextLabel, nextActive, Number(prevMeta.metal_id)], conn);
      await execute('UPDATE metal_master SET code = ?, name = ?, is_active = ? WHERE id = ?', [nextCode || existing.code, nextLabel, nextActive, Number(prevMeta.metal_id)], conn).catch(() => {});
    } else if (existing.group_key === 'purity' && prevMeta.purity_id) {
      await execute('UPDATE purities SET code = ?, is_active = ? WHERE id = ?', [nextCode || nextLabel, nextActive, Number(prevMeta.purity_id)], conn);
      await execute('UPDATE purity_master SET code = ?, is_active = ? WHERE id = ?', [nextCode || nextLabel, nextActive, Number(prevMeta.purity_id)], conn).catch(() => {});
    }

    await logAudit(
      {
        userId: user.id,
        userName: user.fullName || 'Staff',
        module: 'Masters',
        action: 'UPDATE_DROPDOWN_OPTION',
        referenceType: 'DropdownOption',
        referenceId: String(id),
        oldValue: { label: existing.label, code: existing.code, is_active: existing.is_active },
        newValue: { label: nextLabel, code: nextCode, is_active: nextActive },
      },
      conn
    );
  });

  const updated = await queryOne('SELECT * FROM master_dropdown_options WHERE id = ?', [id]);
  return { ...updated, meta: parseMetaJson(updated?.meta_json) };
}

export async function deleteDropdownOption(id, user = {}) {
  const row = await queryOne('SELECT * FROM master_dropdown_options WHERE id = ?', [id]);
  if (!row) return null;

  const usageCount = await getDropdownOptionUsageCount(row);
  if (usageCount > 0) {
    return {
      conflict: `Cannot delete "${row.label}" because it is referenced in ${usageCount} historical record(s). Use Deactivate instead so existing invoices and ornaments remain accurate.`,
      usageCount,
    };
  }

  const meta = parseMetaJson(row.meta_json);
  await withTransaction(async (conn) => {
    await execute('DELETE FROM master_dropdown_options WHERE id = ?', [id], conn);
    if (row.group_key === 'category' && meta.category_id) {
      await execute('DELETE FROM category_master WHERE id = ?', [Number(meta.category_id)], conn).catch(() => {});
      await execute('DELETE FROM categories WHERE id = ?', [Number(meta.category_id)], conn);
    } else if (row.group_key === 'metal_type' && meta.metal_id) {
      await execute('DELETE FROM metal_master WHERE id = ?', [Number(meta.metal_id)], conn).catch(() => {});
      await execute('DELETE FROM metals WHERE id = ?', [Number(meta.metal_id)], conn);
    } else if (row.group_key === 'purity' && meta.purity_id) {
      await execute('DELETE FROM purity_master WHERE id = ?', [Number(meta.purity_id)], conn).catch(() => {});
      await execute('DELETE FROM purities WHERE id = ?', [Number(meta.purity_id)], conn);
    } else if (row.group_key === 'hsn_code' && meta.hsn_id) {
      await execute('DELETE FROM hsn_master WHERE id = ?', [Number(meta.hsn_id)], conn);
    }
    await logAudit(
      {
        userId: user.id,
        userName: user.fullName || 'Staff',
        module: 'Masters',
        action: 'DELETE_DROPDOWN_OPTION',
        referenceType: 'DropdownOption',
        referenceId: String(id),
        oldValue: { groupKey: row.group_key, label: row.label },
      },
      conn
    );
  });

  return { ok: true, deletedId: id };
}

const DEMO_ORNAMENT_PROTECTED_PREDICATE = `
  EXISTS (SELECT 1 FROM sales_invoice_items sii WHERE sii.ornament_id = o.id OR sii.linked_ornament_id = o.id)
  OR EXISTS (SELECT 1 FROM customer_jewellery cj WHERE cj.ornament_id = o.id)
  OR EXISTS (SELECT 1 FROM non_stock_orders nso WHERE nso.ornament_id = o.id OR nso.linked_ornament_id = o.id)
  OR EXISTS (SELECT 1 FROM purchase_items pi WHERE pi.ornament_id = o.id)
  OR EXISTS (SELECT 1 FROM purchase_invoice_items pii WHERE pii.ornament_id = o.id)
  OR EXISTS (SELECT 1 FROM quotation_items qi WHERE qi.ornament_id = o.id)
  OR EXISTS (SELECT 1 FROM stock_transfer_items sti WHERE sti.ornament_id = o.id)
  OR EXISTS (SELECT 1 FROM sales_order_items soi WHERE soi.ornament_id = o.id)
  OR EXISTS (SELECT 1 FROM sales_return_items sri WHERE sri.ornament_id = o.id)
  OR EXISTS (SELECT 1 FROM karigar_jobs kj WHERE kj.ornament_id = o.id)
  OR EXISTS (SELECT 1 FROM stock_count_items sci WHERE sci.ornament_id = o.id)
  OR EXISTS (SELECT 1 FROM digital_certificates dc WHERE dc.ornament_id = o.id)
`;

const DEMO_CUSTOMER_PROTECTED_PREDICATE = `
  EXISTS (SELECT 1 FROM sales_invoices si WHERE si.customer_id = c.id)
  OR EXISTS (SELECT 1 FROM quotations q WHERE q.customer_id = c.id)
  OR EXISTS (SELECT 1 FROM customer_saving_accounts csa WHERE csa.customer_id = c.id)
  OR EXISTS (SELECT 1 FROM customer_saving_transactions cst WHERE cst.customer_id = c.id)
  OR EXISTS (SELECT 1 FROM invoice_saving_adjustments isa WHERE isa.customer_id = c.id)
  OR EXISTS (SELECT 1 FROM customer_jewellery_orders cjo WHERE cjo.customer_id = c.id)
  OR EXISTS (SELECT 1 FROM customer_jewellery cj WHERE cj.customer_id = c.id)
  OR EXISTS (SELECT 1 FROM repair_orders ro WHERE ro.customer_id = c.id)
  OR EXISTS (SELECT 1 FROM repairs r WHERE r.customer_id = c.id)
  OR EXISTS (SELECT 1 FROM receipts rc WHERE rc.customer_id = c.id)
  OR EXISTS (SELECT 1 FROM customer_advances ca WHERE ca.customer_id = c.id)
  OR EXISTS (SELECT 1 FROM old_gold_exchanges og WHERE og.customer_id = c.id)
  OR EXISTS (SELECT 1 FROM old_gold_transactions ogt WHERE ogt.customer_id = c.id)
  OR EXISTS (SELECT 1 FROM exchange_transactions et WHERE et.customer_id = c.id)
  OR EXISTS (SELECT 1 FROM customer_schemes cs WHERE cs.customer_id = c.id)
  OR EXISTS (SELECT 1 FROM sales_orders so WHERE so.customer_id = c.id)
  OR EXISTS (SELECT 1 FROM sales_returns sr WHERE sr.customer_id = c.id)
  OR EXISTS (SELECT 1 FROM non_stock_orders nso WHERE nso.customer_id = c.id)
  OR EXISTS (SELECT 1 FROM digital_certificates dc WHERE dc.customer_id = c.id)
`;

export async function getDemoDataStatus() {
  const [
    demoOrnamentsTotal,
    demoOrnamentsProtected,
    demoCustomersTotal,
    demoCustomersProtected,
    crmLeadsCount,
    crmAppointmentsCount,
    feedbackCount,
    customerNotifsCount,
    demoOpeningBalancesCount,
    ornamentItems,
    customerItems,
    leadItems,
    appointmentItems,
    accountItems,
  ] = await Promise.all([
    safeCountQuery('SELECT COUNT(*) AS cnt FROM ornaments WHERE is_demo = 1'),
    safeCountQuery(`SELECT COUNT(*) AS cnt FROM ornaments o WHERE o.is_demo = 1 AND (${DEMO_ORNAMENT_PROTECTED_PREDICATE})`),
    safeCountQuery('SELECT COUNT(*) AS cnt FROM customers WHERE is_demo = 1'),
    safeCountQuery(`SELECT COUNT(*) AS cnt FROM customers c WHERE c.is_demo = 1 AND (${DEMO_CUSTOMER_PROTECTED_PREDICATE})`),
    safeCountQuery("SELECT COUNT(*) AS cnt FROM crm_leads WHERE lead_no LIKE 'LD-2026-%' OR full_name IN ('Ananya Singhania', 'Rohan Malhotra')"),
    safeCountQuery("SELECT COUNT(*) AS cnt FROM crm_appointments WHERE appointment_no LIKE 'APT-2026-%'"),
    safeCountQuery("SELECT COUNT(*) AS cnt FROM customer_feedback WHERE comments LIKE '%anniversary choker%' OR comments LIKE '%JewelFlow%'"),
    safeCountQuery("SELECT COUNT(*) AS cnt FROM customer_notifications WHERE title LIKE '%CERT-JF-2026-001%' OR title LIKE '%REP-2026-001%' OR title LIKE '%Swarna Samriddhi%' OR message LIKE '%ENR-2026-001%'"),
    safeCountQuery(`
      SELECT COUNT(*) AS cnt FROM accounts a
      WHERE a.opening_balance > 0
        AND ((a.code = '1001' AND a.opening_balance = 485000)
          OR (a.code = '1002' AND a.opening_balance = 3450000)
          OR (a.code = '1003' AND a.opening_balance = 6800000)
          OR (a.code = '1004' AND a.opening_balance = 420000)
          OR (a.code = '1005' AND a.opening_balance = 2150000)
          OR (a.code = '1007' AND a.opening_balance = 38500)
          OR (a.code = '2002' AND a.opening_balance = 220000)
          OR (a.code = '3001' AND a.opening_balance = 13123500))
        AND NOT EXISTS (SELECT 1 FROM journal_entry_items jei WHERE jei.account_id = a.id)
    `),
    safeSelectAll(`
      SELECT o.id, o.ornament_code, o.name, o.barcode,
             CASE WHEN (${DEMO_ORNAMENT_PROTECTED_PREDICATE}) THEN 1 ELSE 0 END AS is_protected
      FROM ornaments o WHERE o.is_demo = 1 ORDER BY o.id ASC
    `),
    safeSelectAll(`
      SELECT c.id, c.customer_code, c.full_name, c.mobile,
             CASE WHEN (${DEMO_CUSTOMER_PROTECTED_PREDICATE}) THEN 1 ELSE 0 END AS is_protected
      FROM customers c WHERE c.is_demo = 1 ORDER BY c.id ASC
    `),
    safeSelectAll("SELECT id, lead_no, full_name, mobile FROM crm_leads WHERE lead_no LIKE 'LD-2026-%' OR full_name IN ('Ananya Singhania', 'Rohan Malhotra') ORDER BY id ASC"),
    safeSelectAll("SELECT id, appointment_no, visitor_name, appointment_date FROM crm_appointments WHERE appointment_no LIKE 'APT-2026-%' ORDER BY id ASC"),
    safeSelectAll(`
      SELECT a.id, a.code, a.name, a.opening_balance
      FROM accounts a
      WHERE a.opening_balance > 0
        AND ((a.code = '1001' AND a.opening_balance = 485000)
          OR (a.code = '1002' AND a.opening_balance = 3450000)
          OR (a.code = '1003' AND a.opening_balance = 6800000)
          OR (a.code = '1004' AND a.opening_balance = 420000)
          OR (a.code = '1005' AND a.opening_balance = 2150000)
          OR (a.code = '1007' AND a.opening_balance = 38500)
          OR (a.code = '2002' AND a.opening_balance = 220000)
          OR (a.code = '3001' AND a.opening_balance = 13123500))
        AND NOT EXISTS (SELECT 1 FROM journal_entry_items jei WHERE jei.account_id = a.id)
      ORDER BY a.code ASC
    `),
  ]);

  const demoRatesCount = 0;
  return {
    demoOrnamentsTotal,
    demoOrnamentsProtected,
    demoOrnamentsRemovable: Math.max(0, demoOrnamentsTotal - demoOrnamentsProtected),
    demoCustomersTotal,
    demoCustomersProtected,
    demoCustomersRemovable: Math.max(0, demoCustomersTotal - demoCustomersProtected),
    crmLeadsCount,
    crmAppointmentsCount,
    feedbackCount,
    customerNotifsCount,
    demoRatesCount,
    demoOpeningBalancesCount,
    totalRemovableCount:
      Math.max(0, demoOrnamentsTotal - demoOrnamentsProtected) +
      Math.max(0, demoCustomersTotal - demoCustomersProtected) +
      crmLeadsCount +
      crmAppointmentsCount +
      feedbackCount +
      customerNotifsCount +
      demoRatesCount +
      demoOpeningBalancesCount,
    items: {
      ornaments: ornamentItems,
      customers: customerItems,
      crmLeads: leadItems,
      crmAppointments: appointmentItems,
      seededAccounts: accountItems,
      demoRatesCount,
    },
  };
}

export async function clearSafeDemoData({ resetSeededOpeningBalances = true } = {}, user = {}) {
  return withTransaction(async (conn) => {
    const delCrmLeads = (await execute("DELETE FROM crm_leads WHERE lead_no LIKE 'LD-2026-%' OR full_name IN ('Ananya Singhania', 'Rohan Malhotra')", [], conn)).affectedRows || 0;
    const delLeadsMirror = (await execute("DELETE FROM leads WHERE lead_no LIKE 'LD-2026-%' OR full_name IN ('Ananya Singhania', 'Rohan Malhotra')", [], conn).catch(() => ({ affectedRows: 0 }))).affectedRows || 0;
    const delAppts = (await execute("DELETE FROM crm_appointments WHERE appointment_no LIKE 'APT-2026-%'", [], conn)).affectedRows || 0;
    const delApptsMirror = (await execute("DELETE FROM appointments WHERE appointment_no LIKE 'APT-2026-%'", [], conn).catch(() => ({ affectedRows: 0 }))).affectedRows || 0;
    const delFeedback = (await execute("DELETE FROM customer_feedback WHERE comments LIKE '%anniversary choker%' OR comments LIKE '%JewelFlow%'", [], conn)).affectedRows || 0;
    const delCustNotifs = (await execute("DELETE FROM customer_notifications WHERE title LIKE '%CERT-JF-2026-001%' OR title LIKE '%REP-2026-001%' OR title LIKE '%Swarna Samriddhi%' OR message LIKE '%ENR-2026-001%'", [], conn)).affectedRows || 0;

    let resetBalances = 0;
    if (resetSeededOpeningBalances) {
      resetBalances =
        (
          await execute(
            `UPDATE accounts
             SET opening_balance = 0
             WHERE opening_balance > 0
               AND ((code = '1001' AND opening_balance = 485000)
                 OR (code = '1002' AND opening_balance = 3450000)
                 OR (code = '1003' AND opening_balance = 6800000)
                 OR (code = '1004' AND opening_balance = 420000)
                 OR (code = '1005' AND opening_balance = 2150000)
                 OR (code = '1007' AND opening_balance = 38500)
                 OR (code = '2002' AND opening_balance = 220000)
                 OR (code = '3001' AND opening_balance = 13123500))
               AND NOT EXISTS (SELECT 1 FROM journal_entry_items jei WHERE jei.account_id = accounts.id)`,
            [],
            conn
          )
        ).affectedRows || 0;
      if (resetBalances > 0) {
        await execute(
          'UPDATE chart_of_accounts SET opening_balance = 0 WHERE account_id IN (SELECT id FROM accounts WHERE opening_balance = 0)',
          [],
          conn
        ).catch(() => {});
      }
    }

    const removableOrns = await query(
      `SELECT id FROM ornaments o WHERE o.is_demo = 1 AND NOT (${DEMO_ORNAMENT_PROTECTED_PREDICATE})`,
      [],
      conn
    );
    for (const o of removableOrns) {
      for (const tbl of [
        'ornament_barcodes',
        'ornament_components',
        'ornament_images',
        'ornament_documents',
        'ornament_timeline',
        'ornament_status_history',
        'ornament_location_history',
        'huid_records',
        'hallmark_request_items',
        'hallmark_items',
        'customer_wishlist',
        'customer_wishlist_items',
      ]) {
        await execute(`DELETE FROM \`${tbl}\` WHERE ornament_id = ?`, [o.id], conn).catch(() => {});
      }
      await execute('UPDATE customer_vault_items SET source_ornament_id = NULL WHERE source_ornament_id = ?', [o.id], conn).catch(() => {});
      await execute('DELETE FROM ornaments WHERE id = ?', [o.id], conn);
    }

    const removableCusts = await query(
      `SELECT id FROM customers c WHERE c.is_demo = 1 AND NOT (${DEMO_CUSTOMER_PROTECTED_PREDICATE})`,
      [],
      conn
    );
    for (const c of removableCusts) {
      await execute('UPDATE crm_leads SET converted_customer_id = NULL WHERE converted_customer_id = ?', [c.id], conn).catch(() => {});
      for (const tbl of [
        'crm_appointments',
        'appointments',
        'customer_feedback',
        'customer_addresses',
        'customer_login',
        'customer_sessions',
        'customer_wishlists',
        'customer_wishlist',
        'customer_interactions',
        'customer_notifications',
        'customer_vault_transactions',
        'customer_vault_items',
      ]) {
        await execute(`DELETE FROM \`${tbl}\` WHERE customer_id = ?`, [c.id], conn).catch(() => {});
      }
      await execute('DELETE FROM customers WHERE id = ?', [c.id], conn);
    }

    const protectedOrnaments = await safeCountQuery('SELECT COUNT(*) AS cnt FROM ornaments WHERE is_demo = 1', [], conn);
    const protectedCustomers = await safeCountQuery('SELECT COUNT(*) AS cnt FROM customers WHERE is_demo = 1', [], conn);

    await logAudit(
      {
        userId: user.id,
        userName: user.fullName || 'Owner',
        module: 'Settings',
        action: 'CLEAR_SAFE_DEMO_DATA',
        referenceType: 'Database',
        referenceId: 'DEMO_CLEANUP',
        newValue: {
          deletedOrnaments: removableOrns.length,
          deletedCustomers: removableCusts.length,
          deletedCrmLeads: delCrmLeads,
          deletedCrmAppointments: delAppts,
          resetSeededOpeningBalances: resetBalances,
          protectedOrnaments,
          protectedCustomers,
        },
      },
      conn
    );

    return {
      ok: true,
      backupFile: null,
      deleted: {
        ornaments: removableOrns.length,
        customers: removableCusts.length,
        crmLeads: delCrmLeads + delLeadsMirror,
        crmAppointments: delAppts + delApptsMirror,
        customerFeedback: delFeedback,
        customerNotifications: delCustNotifs,
        seededRates: 0,
        resetOpeningBalances: resetBalances,
      },
      preservedProtected: {
        ornamentsLinkedToTransactions: protectedOrnaments,
        customersLinkedToTransactions: protectedCustomers,
      },
      message:
        'Unreferenced sample demo records removed cleanly from MySQL. All historical invoices, ledgers, savings, and referenced records were preserved.',
    };
  });
}
