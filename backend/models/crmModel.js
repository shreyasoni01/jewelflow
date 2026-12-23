import bcrypt from 'bcryptjs';
import {
  ensureSchemaReadyIfPending,
  ensureVaultTablesReady,
  execute,
  query,
  queryOne,
  withTransaction,
} from '../config/database.js';
import { logAudit } from '../services/accountingService.js';

async function withVaultSchemaRecovery(fn) {
  await ensureSchemaReadyIfPending().catch(() => {});
  try {
    return await fn();
  } catch (err) {
    if (err?.code === 'ER_NO_SUCH_TABLE' || err?.code === 'ER_BAD_FIELD_ERROR') {
      await ensureSchemaReadyIfPending().catch(() => {});
      await ensureVaultTablesReady();
      return await fn();
    }
    throw err;
  }
}
import {
  AadhaarValidationError,
  PanValidationError,
  canRevealCustomerPan,
  normalizeAadhaar,
  normalizePan,
  sanitizeCustomerRow,
  stripAadhaarFormatting,
  stripPanFormatting,
} from '../utils/customerPrivacy.js';
import { round2, round3 } from '../utils/math.js';

export async function listCustomers({ search, city, balanceType, page, limit, offset }) {
  const conds = ['1=1'];
  const params = [];

  if (search) {
    const rawSearch = String(search).trim();
    const q = `%${rawSearch}%`;
    const strippedSearch = stripAadhaarFormatting(rawSearch);
    const strippedLike = `%${strippedSearch}%`;
    const cleanPanSearch = stripPanFormatting(rawSearch);
    conds.push(
      "(c.full_name LIKE ? OR c.mobile LIKE ? OR c.customer_code LIKE ? OR c.city LIKE ? OR (CHAR_LENGTH(?) > 0 AND REPLACE(REPLACE(COALESCE(c.aadhaar, ''), ' ', ''), '-', '') LIKE ?) OR (CHAR_LENGTH(?) >= 4 AND UPPER(COALESCE(c.pan, '')) = ?))"
    );
    params.push(q, q, q, q, strippedSearch, strippedLike, cleanPanSearch, cleanPanSearch);
  }
  if (city) {
    conds.push('c.city = ?');
    params.push(String(city));
  }
  if (balanceType === 'receivable') {
    conds.push('c.outstanding_balance > 0');
  } else if (balanceType === 'advance') {
    conds.push('c.advance_balance > 0');
  }

  const whereSql = conds.join(' AND ');
  const countRow = await queryOne(`SELECT COUNT(*) AS cnt FROM customers c WHERE ${whereSql}`, params);
  const total = Number(countRow?.cnt || 0);

  const safeLimit = Math.max(1, Math.min(500, Number.parseInt(limit, 10) || 20));
  const safeOffset = Math.max(0, Number.parseInt(offset, 10) || 0);

  const rows = await query(
    `SELECT c.*,
      COALESCE((SELECT COUNT(*) FROM sales_invoices si WHERE si.customer_id = c.id AND si.status != 'Cancelled'), 0) AS invoice_count,
      COALESCE((SELECT SUM(total_amount) FROM sales_invoices si WHERE si.customer_id = c.id AND si.status != 'Cancelled'), 0) AS total_purchases
     FROM customers c
     WHERE ${whereSql}
     ORDER BY c.id DESC
     LIMIT ${safeLimit} OFFSET ${safeOffset}`,
    params
  );

  return {
    customers: rows.map((row) => sanitizeCustomerRow(row)),
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
}

export async function createCustomer(payload, user) {
  const { fullName, mobile, email, address, city, state, pan, gstin, aadhaar, dob, anniversary, notes } = payload;

  let cleanAadhaar = null;
  let cleanPan = null;
  try {
    cleanAadhaar = normalizeAadhaar(aadhaar);
    cleanPan = normalizePan(pan);
  } catch (err) {
    if (err instanceof AadhaarValidationError || err instanceof PanValidationError) return { invalidValidation: err.message };
    throw err;
  }

  const dup = await queryOne('SELECT id FROM customers WHERE mobile = ?', [String(mobile).trim()]);
  if (dup) return { duplicate: true };
  if (cleanAadhaar) {
    const dupAadhaar = await queryOne('SELECT id FROM customers WHERE aadhaar = ?', [cleanAadhaar]);
    if (dupAadhaar) return { duplicateAadhaar: true };
  }
  if (cleanPan) {
    const dupPan = await queryOne('SELECT id FROM customers WHERE UPPER(pan) = UPPER(?)', [cleanPan]);
    if (dupPan) return { duplicatePan: true };
  }

  const seqRow = await queryOne('SELECT COALESCE(MAX(id), 0) + 1 AS nxt FROM customers');
  const code = `CUS-${1000 + Number(seqRow?.nxt || 1)}`;
  const defaultHash = await bcrypt.hash('Customer@2026', 10);

  const info = await execute(
    `INSERT INTO customers (customer_code, full_name, mobile, email, password_hash, address, city, state, pan, gstin, aadhaar, dob, anniversary, notes, is_demo)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
    [
      code,
      String(fullName).trim(),
      String(mobile).trim(),
      email || null,
      defaultHash,
      address ? String(address).trim() : '',
      city ? String(city).trim() : '',
      state ? String(state).trim() : 'Gujarat',
      cleanPan,
      gstin ? String(gstin).trim().toUpperCase() : null,
      cleanAadhaar,
      dob || null,
      anniversary || null,
      notes || '',
    ]
  );

  await logAudit({
    userId: user?.id,
    userName: user?.fullName || 'Staff',
    module: 'CRM',
    action: 'CREATE_CUSTOMER',
    referenceType: 'Customer',
    referenceId: code,
    newValue: { fullName, mobile, city, hasAadhaar: Boolean(cleanAadhaar), hasPan: Boolean(cleanPan) },
  });

  const created = await queryOne('SELECT * FROM customers WHERE id = ?', [Number(info.insertId)]);
  return { customer: sanitizeCustomerRow(created) };
}

export async function updateCustomer(id, payload, user) {
  const existing = await queryOne('SELECT * FROM customers WHERE id = ?', [id]);
  if (!existing) return { notFound: true };

  const { fullName, mobile, email, address, city, state, pan, gstin, aadhaar, dob, anniversary, notes } = payload;
  if (mobile && String(mobile).trim() !== existing.mobile) {
    const dup = await queryOne('SELECT id FROM customers WHERE mobile = ? AND id != ?', [String(mobile).trim(), id]);
    if (dup) return { duplicate: true };
  }

  let nextAadhaar = existing.aadhaar ?? null;
  let nextPan = existing.pan ?? null;
  try {
    if (aadhaar !== undefined) nextAadhaar = normalizeAadhaar(aadhaar);
    if (pan !== undefined) nextPan = normalizePan(pan);
  } catch (err) {
    if (err instanceof AadhaarValidationError || err instanceof PanValidationError) return { invalidValidation: err.message };
    throw err;
  }
  if (nextAadhaar && aadhaar !== undefined) {
    const dupAadhaar = await queryOne('SELECT id FROM customers WHERE aadhaar = ? AND id != ?', [nextAadhaar, id]);
    if (dupAadhaar) return { duplicateAadhaar: true };
  }
  if (nextPan && pan !== undefined) {
    const dupPan = await queryOne('SELECT id FROM customers WHERE UPPER(pan) = UPPER(?) AND id != ?', [nextPan, id]);
    if (dupPan) return { duplicatePan: true };
  }

  await execute(
    `UPDATE customers
     SET full_name = COALESCE(?, full_name),
         mobile = COALESCE(?, mobile),
         email = ?,
         address = COALESCE(?, address),
         city = COALESCE(?, city),
         state = COALESCE(?, state),
         pan = ?,
         gstin = ?,
         aadhaar = ?,
         dob = ?,
         anniversary = ?,
         notes = COALESCE(?, notes)
     WHERE id = ?`,
    [
      fullName ? String(fullName).trim() : null,
      mobile ? String(mobile).trim() : null,
      email !== undefined ? email || null : existing.email,
      address !== undefined ? String(address).trim() : null,
      city !== undefined ? String(city).trim() : null,
      state !== undefined ? String(state).trim() : null,
      nextPan,
      gstin !== undefined ? (gstin ? String(gstin).trim().toUpperCase() : null) : existing.gstin,
      nextAadhaar,
      dob !== undefined ? dob || null : existing.dob,
      anniversary !== undefined ? anniversary || null : existing.anniversary,
      notes !== undefined ? notes : null,
      id,
    ]
  );

  await logAudit({
    userId: user?.id,
    userName: user?.fullName || 'Staff',
    module: 'CRM',
    action: 'UPDATE_CUSTOMER',
    referenceType: 'Customer',
    referenceId: String(existing.customer_code),
    oldValue: { full_name: existing.full_name, mobile: existing.mobile, city: existing.city },
    newValue: { fullName, mobile, city, hasPan: Boolean(nextPan) },
  });

  const updated = await queryOne('SELECT * FROM customers WHERE id = ?', [id]);
  return { customer: sanitizeCustomerRow(updated, { revealPan: canRevealCustomerPan(user) }) };
}

export async function getCustomer360(id, user) {
  return withVaultSchemaRecovery(async () => {
    const rawCustomer = await queryOne(
      `SELECT id, customer_code, full_name, mobile, email, address, city, state, pan, gstin, aadhaar, dob, anniversary,
              loyalty_points, advance_balance, outstanding_balance, metal_balance_gm, notes, created_at
       FROM customers WHERE id = ?`,
      [id]
    );
    if (!rawCustomer) return null;
  const canRevealPan = canRevealCustomerPan(user);
  const customer = {
    ...sanitizeCustomerRow(rawCustomer, { revealPan: canRevealPan }),
    canViewFullPan: canRevealPan,
  };

  const [
    invoices,
    goldSilverStats,
    payments,
    oldGold,
    schemes,
    repairs,
    quotations,
    interactions,
    wishlist,
    metalLedger,
    documents,
    feedback,
    savingAccounts,
    jewelleryOrders,
    vaultItems,
  ] = await Promise.all([
    query(
      `SELECT si.*, b.name AS branch_name
       FROM sales_invoices si
       JOIN branches b ON b.id = si.branch_id
       WHERE si.customer_id = ?
       ORDER BY si.id DESC`,
      [id]
    ),
    query(
      `SELECT sii.metal_name, COALESCE(SUM(sii.net_weight), 0) AS total_weight, COALESCE(SUM(sii.line_total), 0) AS total_value
       FROM sales_invoice_items sii
       JOIN sales_invoices si ON si.id = sii.invoice_id
       WHERE si.customer_id = ? AND si.status != 'Cancelled'
       GROUP BY sii.metal_name`,
      [id]
    ),
    query(`SELECT * FROM payments WHERE party_type = 'Customer' AND party_id = ? ORDER BY id DESC`, [id]),
    query(`SELECT * FROM old_gold_exchanges WHERE customer_id = ? ORDER BY id DESC`, [id]),
    query(
      `SELECT cs.*, s.name AS scheme_name, s.duration_months
       FROM customer_schemes cs
       JOIN schemes s ON s.id = cs.scheme_id
       WHERE cs.customer_id = ?`,
      [id]
    ),
    query(`SELECT * FROM repairs WHERE customer_id = ? ORDER BY id DESC`, [id]),
    query(`SELECT * FROM quotations WHERE customer_id = ? ORDER BY id DESC`, [id]),
    query(`SELECT * FROM customer_interactions WHERE customer_id = ? ORDER BY id DESC`, [id]),
    query(
      `SELECT cw.*, o.ornament_code, o.name AS ornament_name, o.selling_price, o.net_weight,
              (SELECT file_path FROM ornament_images oi WHERE oi.ornament_id = o.id ORDER BY oi.is_primary DESC LIMIT 1) AS image_url
       FROM customer_wishlist cw
       JOIN ornaments o ON o.id = cw.ornament_id
       WHERE cw.customer_id = ?`,
      [id]
    ),
    query(
      `SELECT ml.*, m.name AS metal_name, p.code AS purity_code
       FROM metal_ledger ml
       JOIN metals m ON m.id = ml.metal_id
       LEFT JOIN purities p ON p.id = ml.purity_id
       WHERE ml.entity_type = 'Customer' AND ml.entity_id = ?
       ORDER BY ml.id DESC`,
      [id]
    ),
    query(`SELECT * FROM customer_documents WHERE customer_id = ? ORDER BY id DESC`, [id]),
    query(`SELECT * FROM customer_feedback WHERE customer_id = ? ORDER BY id DESC`, [id]),
    query(`SELECT * FROM customer_saving_accounts WHERE customer_id = ? ORDER BY id DESC`, [id]),
    query(
      `SELECT o.*, si.invoice_no AS final_invoice_no
       FROM customer_jewellery_orders o
       LEFT JOIN sales_invoices si ON si.id = o.final_invoice_id
       WHERE o.customer_id = ?
       ORDER BY o.id DESC`,
      [id]
    ),
    query(
      `SELECT cvi.*,
              (SELECT COUNT(*) FROM customer_vault_transactions cvt WHERE cvt.vault_item_id = cvi.id) AS transaction_count
       FROM customer_vault_items cvi
       WHERE cvi.customer_id = ?
       ORDER BY cvi.id DESC`,
      [id]
    ),
  ]);

  const rawTxns = [];
  for (const inv of invoices) {
    if (inv.status === 'Cancelled') continue;
    rawTxns.push({
      date: String(inv.invoice_date),
      particular: `Sales Invoice ${inv.invoice_no}`,
      ref: inv.invoice_no,
      debit: Number(inv.total_amount),
      credit: 0,
    });
  }
  for (const og of oldGold) {
    rawTxns.push({
      date: String(og.created_at).slice(0, 10),
      particular: `Old Gold Exchange (${og.exchange_no})`,
      ref: og.exchange_no,
      debit: 0,
      credit: Number(og.final_value),
    });
  }
  for (const pay of payments) {
    rawTxns.push({
      date: String(pay.payment_date),
      particular: `Receipt ${pay.voucher_no} (${pay.payment_mode})`,
      ref: pay.voucher_no,
      debit: 0,
      credit: Number(pay.amount),
    });
  }
  rawTxns.sort((a, b) => a.date.localeCompare(b.date));

  let running = 0;
  const ledger = rawTxns.map((t) => {
    running = round2(running + t.debit - t.credit);
    return { ...t, balance: running };
  });

  return {
    customer,
    stats: {
      goldPurchasedGm: goldSilverStats.find((x) => x.metal_name === 'Gold')?.total_weight || 0,
      silverPurchasedGm: goldSilverStats.find((x) => x.metal_name === 'Silver')?.total_weight || 0,
      totalSpent: invoices.filter((i) => i.status !== 'Cancelled').reduce((s, i) => s + Number(i.total_amount), 0),
    },
    invoices,
    payments,
    oldGold,
    schemes,
    savingAccounts,
    jewelleryOrders,
    vaultItems,
    repairs,
    quotations,
    interactions,
    wishlist,
    documents,
    feedback,
      metalLedger,
      ledger,
    };
  });
}

export async function addCustomerDocument({ customerId, docType, docNumber, status, filePath, user }) {
  const cust = await queryOne('SELECT id, customer_code FROM customers WHERE id = ?', [customerId]);
  if (!cust) return { notFound: true };

  const info = await execute(
    `INSERT INTO customer_documents (customer_id, doc_type, doc_number, file_path, status)
     VALUES (?, ?, ?, ?, ?)`,
    [customerId, docType, docNumber, filePath, status]
  );

  await logAudit({
    userId: user?.id,
    userName: user?.fullName || 'Staff',
    module: 'CRM',
    action: 'UPLOAD_CUSTOMER_DOC',
    referenceType: 'Customer',
    referenceId: cust.customer_code,
    newValue: { docType, docNumber, status },
  });

  return { document: await queryOne('SELECT * FROM customer_documents WHERE id = ?', [Number(info.insertId)]) };
}

export async function addCustomerInteraction({ customerId, interactionType, subject, notes, followUpDate, followUpTime, user }) {
  const cust = await queryOne('SELECT id FROM customers WHERE id = ?', [customerId]);
  if (!cust) return null;
  const info = await execute(
    `INSERT INTO customer_interactions (customer_id, interaction_type, subject, notes, follow_up_date, follow_up_time, is_private, created_by)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
    [
      customerId,
      String(interactionType || 'Call').trim(),
      String(subject).trim(),
      notes ? String(notes).trim() : '',
      followUpDate ? String(followUpDate).slice(0, 10) : null,
      followUpTime ? String(followUpTime).trim().slice(0, 20) : null,
      user?.fullName || 'Staff',
    ]
  );
  return queryOne('SELECT * FROM customer_interactions WHERE id = ?', [Number(info.insertId)]);
}

export async function updateCustomerInteraction({ customerId, interactionId, interactionType, subject, notes, followUpDate, followUpTime, user }) {
  const existing = await queryOne('SELECT * FROM customer_interactions WHERE id = ? AND customer_id = ?', [interactionId, customerId]);
  if (!existing) return { notFound: true };
  const nextSubject = subject !== undefined ? String(subject).trim() : existing.subject;
  if (!nextSubject) return { invalid: 'Interaction subject cannot be empty' };
  const actor = user?.fullName || 'Staff';
  await execute(
    `UPDATE customer_interactions
     SET interaction_type = COALESCE(?, interaction_type),
         subject = ?,
         notes = ?,
         follow_up_date = ?,
         follow_up_time = ?,
         is_private = 1,
         updated_by = ?,
         updated_at = NOW()
     WHERE id = ? AND customer_id = ?`,
    [
      interactionType ? String(interactionType).trim() : null,
      nextSubject,
      notes !== undefined ? String(notes).trim() : existing.notes,
      followUpDate !== undefined ? (followUpDate ? String(followUpDate).slice(0, 10) : null) : existing.follow_up_date,
      followUpTime !== undefined ? (followUpTime ? String(followUpTime).trim().slice(0, 20) : null) : existing.follow_up_time,
      actor,
      interactionId,
      customerId,
    ]
  );
  await logAudit({
    userId: user?.id,
    userName: actor,
    module: 'CRM',
    action: 'UPDATE_CUSTOMER_INTERACTION',
    referenceType: 'CustomerInteraction',
    referenceId: String(interactionId),
    oldValue: { subject: existing.subject, notes: existing.notes, followUpDate: existing.follow_up_date, followUpTime: existing.follow_up_time },
    newValue: { subject: nextSubject, notes, followUpDate, followUpTime },
  });
  return { interaction: await queryOne('SELECT * FROM customer_interactions WHERE id = ?', [interactionId]) };
}

export async function listSuppliers() {
  return query('SELECT * FROM suppliers ORDER BY id DESC');
}

export async function createSupplier(payload, user) {
  const { name, contactPerson, mobile, email, gstin, pan, address, city, state } = payload;
  const seqRow = await queryOne('SELECT COALESCE(MAX(id), 0) + 1 AS nxt FROM suppliers');
  const code = `SUP-${String(Number(seqRow?.nxt || 1)).padStart(3, '0')}`;
  const info = await execute(
    `INSERT INTO suppliers (supplier_code, name, contact_person, mobile, email, gstin, pan, address, city, state)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [code, name, contactPerson || '', mobile, email || '', gstin || '', pan || '', address || '', city || '', state || '']
  );

  await logAudit({
    userId: user?.id,
    userName: user?.fullName || 'Staff',
    module: 'CRM',
    action: 'CREATE_SUPPLIER',
    referenceType: 'Supplier',
    referenceId: code,
    newValue: { name, mobile, city },
  });

  return queryOne('SELECT * FROM suppliers WHERE id = ?', [Number(info.insertId)]);
}

export async function updateSupplier(id, payload, user) {
  const existing = await queryOne('SELECT * FROM suppliers WHERE id = ?', [id]);
  if (!existing) return null;

  const { name, contactPerson, mobile, email, gstin, pan, address, city, state, isActive } = payload;
  await execute(
    `UPDATE suppliers
     SET name = COALESCE(?, name),
         contact_person = COALESCE(?, contact_person),
         mobile = COALESCE(?, mobile),
         email = COALESCE(?, email),
         gstin = COALESCE(?, gstin),
         pan = COALESCE(?, pan),
         address = COALESCE(?, address),
         city = COALESCE(?, city),
         state = COALESCE(?, state),
         is_active = COALESCE(?, is_active)
     WHERE id = ?`,
    [
      name ?? null,
      contactPerson ?? null,
      mobile ?? null,
      email ?? null,
      gstin ?? null,
      pan ?? null,
      address ?? null,
      city ?? null,
      state ?? null,
      isActive !== undefined ? (isActive ? 1 : 0) : null,
      id,
    ]
  );

  await logAudit({
    userId: user?.id,
    userName: user?.fullName || 'Staff',
    module: 'CRM',
    action: 'UPDATE_SUPPLIER',
    referenceType: 'Supplier',
    referenceId: String(existing.supplier_code),
    newValue: { name, mobile, city },
  });

  return queryOne('SELECT * FROM suppliers WHERE id = ?', [id]);
}

export async function getSupplierLedger(id) {
  const supplier = await queryOne('SELECT * FROM suppliers WHERE id = ?', [id]);
  if (!supplier) return null;

  const [purchases, payments] = await Promise.all([
    query('SELECT * FROM purchases WHERE supplier_id = ? ORDER BY id DESC', [id]),
    query(`SELECT * FROM payments WHERE party_type = 'Supplier' AND party_id = ? ORDER BY id DESC`, [id]),
  ]);

  const rawTxns = [];
  for (const p of purchases) {
    rawTxns.push({
      date: String(p.purchase_date),
      particular: `Purchase ${p.purchase_no} (${p.status})`,
      ref: p.purchase_no,
      credit: Number(p.total_amount),
      debit: 0,
    });
    if (Number(p.paid_amount) > 0) {
      rawTxns.push({
        date: String(p.purchase_date),
        particular: `Initial Payment on ${p.purchase_no}`,
        ref: p.purchase_no,
        credit: 0,
        debit: Number(p.paid_amount),
      });
    }
    if (p.status === 'Returned') {
      const unpaid = round2(Math.max(0, Number(p.total_amount) - Number(p.paid_amount)));
      if (unpaid > 0) {
        rawTxns.push({
          date: String(p.purchase_date),
          particular: `Purchase Return ${p.purchase_no}`,
          ref: p.purchase_no,
          credit: 0,
          debit: unpaid,
        });
      }
    }
  }
  for (const pay of payments) {
    rawTxns.push({
      date: String(pay.payment_date),
      particular: `Payment ${pay.voucher_no} (${pay.payment_mode})`,
      ref: pay.voucher_no,
      credit: 0,
      debit: Number(pay.amount),
    });
  }
  rawTxns.sort((a, b) => a.date.localeCompare(b.date));

  let running = 0;
  const ledger = rawTxns.map((t) => {
    running = round2(running + t.credit - t.debit);
    return { ...t, balance: running };
  });

  return { supplier, purchases, payments, ledger };
}

export async function getMetalLedger(entityType) {
  return query(
    `SELECT ml.*, m.name AS metal_name, p.code AS purity_code, b.name AS branch_name
     FROM metal_ledger ml
     JOIN metals m ON m.id = ml.metal_id
     LEFT JOIN purities p ON p.id = ml.purity_id
     LEFT JOIN branches b ON b.id = ml.branch_id
     ${entityType ? 'WHERE ml.entity_type = ?' : ''}
     ORDER BY ml.id DESC`,
    entityType ? [entityType] : []
  );
}

export async function listLeads(status) {
  return query(
    `SELECT l.*, b.name AS branch_name, c.customer_code AS converted_customer_code
     FROM crm_leads l
     JOIN branches b ON b.id = l.branch_id
     LEFT JOIN customers c ON c.id = l.converted_customer_id
     ${status ? 'WHERE l.status = ?' : ''}
     ORDER BY l.id DESC`,
    status ? [status] : []
  );
}

export async function createLead(payload, user) {
  const {
    fullName,
    mobile,
    email,
    branchId,
    source = 'Walk-in',
    interestCategory = 'Bridal Gold',
    estimatedBudget = 0,
    assignedTo,
    followUpDate,
    notes,
  } = payload;
  const seqRow = await queryOne('SELECT COALESCE(MAX(id), 0) + 1 AS nxt FROM crm_leads');
  const leadNo = `LD-2026-${String(Number(seqRow?.nxt || 1)).padStart(3, '0')}`;
  const bId = Number(branchId || user?.branchId || 1);

  const info = await execute(
    `INSERT INTO crm_leads (lead_no, branch_id, full_name, mobile, email, source, interest_category, estimated_budget, status, assigned_to, follow_up_date, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'New', ?, ?, ?)`,
    [
      leadNo,
      bId,
      String(fullName).trim(),
      String(mobile).trim(),
      email || null,
      source,
      interestCategory,
      round2(Number(estimatedBudget || 0)),
      assignedTo || user?.fullName || 'Staff',
      followUpDate || null,
      notes || '',
    ]
  );

  return queryOne('SELECT * FROM crm_leads WHERE id = ?', [Number(info.insertId)]);
}

export async function updateLead(id, { status, followUpDate, assignedTo, notes }) {
  const existing = await queryOne('SELECT * FROM crm_leads WHERE id = ?', [id]);
  if (!existing) return null;

  await execute(
    `UPDATE crm_leads
     SET status = COALESCE(?, status),
         follow_up_date = COALESCE(?, follow_up_date),
         assigned_to = COALESCE(?, assigned_to),
         notes = COALESCE(?, notes)
     WHERE id = ?`,
    [status ?? null, followUpDate ?? null, assignedTo ?? null, notes ?? null, id]
  );
  return queryOne('SELECT * FROM crm_leads WHERE id = ?', [id]);
}

export async function convertLead(id, user) {
  const lead = await queryOne('SELECT * FROM crm_leads WHERE id = ?', [id]);
  if (!lead) return null;

  if (lead.converted_customer_id) {
    const customer = await queryOne('SELECT * FROM customers WHERE id = ?', [lead.converted_customer_id]);
    return { lead, customer: sanitizeCustomerRow(customer) };
  }

  return withTransaction(async (conn) => {
    let customer = await queryOne('SELECT * FROM customers WHERE mobile = ?', [lead.mobile], conn);
    if (!customer) {
      const seqRow = await queryOne('SELECT COALESCE(MAX(id), 0) + 1 AS nxt FROM customers', [], conn);
      const code = `CUS-${1000 + Number(seqRow?.nxt || 1)}`;
      const defaultHash = await bcrypt.hash('Customer@2026', 10);
      const info = await execute(
        `INSERT INTO customers (customer_code, full_name, mobile, email, password_hash, city, state, notes)
         VALUES (?, ?, ?, ?, ?, 'Jamnagar', 'Gujarat', ?)`,
        [
          code,
          lead.full_name,
          lead.mobile,
          lead.email,
          defaultHash,
          `Converted from ${lead.lead_no}${lead.notes ? `: ${lead.notes}` : ''}`,
        ],
        conn
      );
      customer = await queryOne('SELECT * FROM customers WHERE id = ?', [Number(info.insertId)], conn);
    }

    await execute(`UPDATE crm_leads SET status = 'Converted', converted_customer_id = ? WHERE id = ?`, [customer.id, lead.id], conn);
    await logAudit(
      {
        userId: user?.id,
        userName: user?.fullName || 'Staff',
        module: 'CRM',
        action: 'CONVERT_LEAD',
        referenceType: 'Lead',
        referenceId: lead.lead_no,
        newValue: { customerCode: customer.customer_code },
      },
      conn
    );

    return {
      lead: await queryOne('SELECT * FROM crm_leads WHERE id = ?', [lead.id], conn),
      customer: sanitizeCustomerRow(customer),
    };
  });
}

export async function listAppointments() {
  return query(
    `SELECT a.*, b.name AS branch_name, c.customer_code
     FROM crm_appointments a
     JOIN branches b ON b.id = a.branch_id
     LEFT JOIN customers c ON c.id = a.customer_id
     ORDER BY a.appointment_date DESC, a.id DESC`
  );
}

export async function createAppointment(payload, user) {
  const {
    branchId,
    customerId,
    visitorName,
    visitorMobile,
    appointmentDate,
    timeSlot = '11:30 AM',
    purpose = 'Bridal Jewellery Consultation',
    stylistName,
    notes,
  } = payload;
  let vName = visitorName;
  let vMobile = visitorMobile;
  if (customerId && (!vName || !vMobile)) {
    const cust = await queryOne('SELECT full_name, mobile FROM customers WHERE id = ?', [Number(customerId)]);
    if (cust) {
      vName = vName || cust.full_name;
      vMobile = vMobile || cust.mobile;
    }
  }
  if (!vName || !vMobile || !appointmentDate) {
    return { invalid: true };
  }

  const seqRow = await queryOne('SELECT COALESCE(MAX(id), 0) + 1 AS nxt FROM crm_appointments');
  const apptNo = `APT-2026-${String(Number(seqRow?.nxt || 1)).padStart(3, '0')}`;
  const info = await execute(
    `INSERT INTO crm_appointments (appointment_no, branch_id, customer_id, visitor_name, visitor_mobile, appointment_date, time_slot, purpose, stylist_name, status, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Scheduled', ?)`,
    [
      apptNo,
      Number(branchId || user?.branchId || 1),
      customerId ? Number(customerId) : null,
      vName,
      vMobile,
      appointmentDate,
      timeSlot,
      purpose,
      stylistName || user?.fullName || 'Stylist',
      notes || '',
    ]
  );

  return { appointment: await queryOne('SELECT * FROM crm_appointments WHERE id = ?', [Number(info.insertId)]) };
}

export async function updateAppointment(id, { status, notes }) {
  const existing = await queryOne('SELECT * FROM crm_appointments WHERE id = ?', [id]);
  if (!existing) return null;
  await execute(
    `UPDATE crm_appointments SET status = COALESCE(?, status), notes = COALESCE(?, notes) WHERE id = ?`,
    [status ?? null, notes ?? null, id]
  );
  return queryOne('SELECT * FROM crm_appointments WHERE id = ?', [id]);
}

export async function listFeedback() {
  return query(
    `SELECT f.*, c.full_name AS customer_name, c.mobile AS customer_mobile, b.name AS branch_name
     FROM customer_feedback f
     JOIN customers c ON c.id = f.customer_id
     LEFT JOIN branches b ON b.id = f.branch_id
     ORDER BY f.id DESC`
  );
}

export async function createFeedback({ customerId, branchId, rating = 5, category = 'Showroom Experience', comments }, user) {
  const info = await execute(
    `INSERT INTO customer_feedback (customer_id, branch_id, rating, category, comments, status)
     VALUES (?, ?, ?, ?, ?, 'Open')`,
    [Number(customerId), Number(branchId || user?.branchId || 1), Math.min(5, Math.max(1, Number(rating))), category, String(comments).trim()]
  );
  return queryOne('SELECT * FROM customer_feedback WHERE id = ?', [Number(info.insertId)]);
}

export async function updateFeedback(id, { status = 'Reviewed', staffReply }) {
  await execute(
    `UPDATE customer_feedback SET status = ?, staff_reply = COALESCE(?, staff_reply) WHERE id = ?`,
    [status, staffReply ?? null, id]
  );
  return queryOne('SELECT * FROM customer_feedback WHERE id = ?', [id]);
}

async function nextUniqueVaultCode(conn) {
  const row = await queryOne('SELECT COALESCE(MAX(id), 0) + 1 AS nxt FROM customer_vault_items', [], conn);
  let seq = Number(row?.nxt || 1);
  let code = `CV-2026-${String(seq).padStart(4, '0')}`;
  while (await queryOne('SELECT 1 AS found FROM customer_vault_items WHERE vault_code = ?', [code], conn)) {
    seq += 1;
    code = `CV-2026-${String(seq).padStart(4, '0')}`;
  }
  return code;
}

export async function listVaultItems({ customerId, ownershipStatus, metal, q }) {
  return withVaultSchemaRecovery(async () => {
    const conds = ['1=1'];
    const params = [];
    if (customerId) {
      conds.push('v.customer_id = ?');
      params.push(Number(customerId));
    }
    if (ownershipStatus) {
      conds.push('v.ownership_status = ?');
      params.push(String(ownershipStatus));
    }
    if (metal) {
      conds.push('v.metal_name = ?');
      params.push(String(metal));
    }
    if (q) {
      const like = `%${String(q).trim()}%`;
      conds.push(
        "(v.vault_code LIKE ? OR v.item_name LIKE ? OR COALESCE(v.huid, '') LIKE ? OR COALESCE(v.purchase_invoice_no, '') LIKE ? OR c.full_name LIKE ? OR c.mobile LIKE ?)"
      );
      params.push(like, like, like, like, like, like);
    }
    const items = await query(
      `SELECT v.*, c.full_name AS customer_name, c.customer_code, c.mobile AS customer_mobile,
              (SELECT COUNT(*) FROM customer_vault_transactions t WHERE t.vault_item_id = v.id) AS transaction_count
       FROM customer_vault_items v
       JOIN customers c ON c.id = v.customer_id
       WHERE ${conds.join(' AND ')}
       ORDER BY v.id DESC
       LIMIT 250`,
      params
    );
    const summary = {
      totalItems: items.length,
      inVaultCount: items.filter((i) => i.ownership_status === 'In Customer Vault').length,
      inRepairCount: items.filter((i) => i.ownership_status === 'In Showroom for Repair').length,
      exchangedCount: items.filter((i) => i.ownership_status === 'Exchanged').length,
      totalNetWeight: round3(items.reduce((s, i) => s + Number(i.net_weight || 0), 0)),
      totalPurchaseValue: round2(items.reduce((s, i) => s + Number(i.purchase_value || 0), 0)),
    };
    return { items, summary };
  });
}

export async function getVaultItemDetail(id) {
  return withVaultSchemaRecovery(async () => {
    const item = await queryOne(
      `SELECT v.*, c.full_name AS customer_name, c.customer_code, c.mobile AS customer_mobile
       FROM customer_vault_items v
       JOIN customers c ON c.id = v.customer_id
       WHERE v.id = ?`,
      [id]
    );
    if (!item) return null;
    const transactions = await query(
      `SELECT * FROM customer_vault_transactions WHERE vault_item_id = ? ORDER BY event_date DESC, id DESC`,
      [id]
    );
    return { item, transactions };
  });
}

export async function createVaultItem(body, user) {
  return withVaultSchemaRecovery(async () => {
    const customerId = Number(body.customerId || body.customer_id);
    const itemName = String(body.itemName || body.item_name || '').trim();
    const cust = await queryOne('SELECT id FROM customers WHERE id = ?', [customerId]);
    if (!cust) return { notFound: 'Customer not found' };

  const grossWeight = round3(Number(body.grossWeight ?? body.gross_weight ?? 0));
  const netWeight = round3(Number(body.netWeight ?? body.net_weight ?? grossWeight));
  const stoneWeight = round3(Number(body.stoneWeight ?? body.stone_weight ?? Math.max(0, grossWeight - netWeight)));
  const purchaseValue = round2(Number(body.purchaseValue ?? body.purchase_value ?? 0));
  if (grossWeight < 0 || netWeight < 0 || stoneWeight < 0 || purchaseValue < 0) {
    return { invalid: 'Weights and value must be non-negative numbers' };
  }

  const actor = user?.fullName || 'Staff';
  const purchaseDate = body.purchaseDate || body.purchase_date ? String(body.purchaseDate || body.purchase_date).slice(0, 10) : new Date().toISOString().slice(0, 10);
  const purchaseInvoiceNo = body.purchaseInvoiceNo || body.purchase_invoice_no ? String(body.purchaseInvoiceNo || body.purchase_invoice_no).trim() : null;
  const ownershipStatus = String(body.ownershipStatus || body.ownership_status || 'In Customer Vault').trim();
  const sourceType = String(body.sourceType || body.source_type || 'Customer Owned Deposit').trim();

  const itemId = await withTransaction(async (conn) => {
    const vaultCode = await nextUniqueVaultCode(conn);
    const info = await execute(
      `INSERT INTO customer_vault_items (
         vault_code, customer_id, item_name, category_name, metal_name, purity_name, huid, size,
         gross_weight, net_weight, stone_weight, photo_url, purchase_invoice_id, purchase_invoice_no,
         purchase_date, purchase_value, ownership_status, source_type, notes, is_demo, created_by
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      [
        vaultCode,
        customerId,
        itemName,
        body.categoryName || body.category_name || 'Ornament',
        body.metalName || body.metal_name || 'Gold',
        body.purityName || body.purity_name || '22K',
        body.huid ? String(body.huid).trim().toUpperCase() : null,
        body.size ? String(body.size).trim().slice(0, 60) : null,
        grossWeight,
        netWeight,
        stoneWeight,
        body.photoUrl || body.photo_url || null,
        body.purchaseInvoiceId ? Number(body.purchaseInvoiceId) : null,
        purchaseInvoiceNo,
        purchaseDate,
        purchaseValue,
        ownershipStatus,
        sourceType,
        body.notes ? String(body.notes).trim() : null,
        actor,
      ],
      conn
    );
    const id = Number(info.insertId);
    await execute(
      `INSERT INTO customer_vault_transactions (
         vault_item_id, customer_id, event_type, event_date, reference_no, amount, notes, created_by
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        customerId,
        sourceType === 'Showroom Purchase' ? 'Purchase' : 'Deposit',
        purchaseDate,
        purchaseInvoiceNo || vaultCode,
        purchaseValue,
        body.notes ? String(body.notes).trim() : `Added to customer vault (${sourceType})`,
        actor,
      ],
      conn
    );
    await logAudit(
      {
        userId: user?.id,
        userName: actor,
        module: 'CustomerVault',
        action: 'ADD_VAULT_ITEM',
        referenceType: 'CustomerVaultItem',
        referenceId: vaultCode,
        newValue: { customerId, itemName, netWeight, purchaseInvoiceNo, ownershipStatus },
      },
      conn
    );
    return id;
  });

    return getVaultItemDetail(itemId);
  });
}

export async function updateVaultItem(id, body) {
  return withVaultSchemaRecovery(async () => {
    const existing = await queryOne('SELECT * FROM customer_vault_items WHERE id = ?', [id]);
    if (!existing) return null;
    const nextGw = body.grossWeight !== undefined ? round3(Number(body.grossWeight)) : Number(existing.gross_weight || 0);
    const nextNw = body.netWeight !== undefined ? round3(Number(body.netWeight)) : Number(existing.net_weight || 0);
    const nextSw = body.stoneWeight !== undefined ? round3(Number(body.stoneWeight)) : Number(existing.stone_weight || 0);
    await execute(
      `UPDATE customer_vault_items
       SET item_name = COALESCE(?, item_name),
           category_name = COALESCE(?, category_name),
           metal_name = COALESCE(?, metal_name),
           purity_name = COALESCE(?, purity_name),
           huid = ?,
           size = ?,
           gross_weight = ?,
           net_weight = ?,
           stone_weight = ?,
           photo_url = COALESCE(?, photo_url),
           purchase_invoice_no = ?,
           purchase_date = ?,
           purchase_value = COALESCE(?, purchase_value),
           ownership_status = COALESCE(?, ownership_status),
           notes = COALESCE(?, notes),
           updated_at = NOW()
       WHERE id = ?`,
      [
        body.itemName ? String(body.itemName).trim() : null,
        body.categoryName !== undefined ? body.categoryName : null,
        body.metalName !== undefined ? body.metalName : null,
        body.purityName !== undefined ? body.purityName : null,
        body.huid !== undefined ? (body.huid ? String(body.huid).trim().toUpperCase() : null) : existing.huid,
        body.size !== undefined ? (body.size ? String(body.size).trim() : null) : existing.size,
        nextGw,
        nextNw,
        nextSw,
        body.photoUrl !== undefined ? body.photoUrl : null,
        body.purchaseInvoiceNo !== undefined ? body.purchaseInvoiceNo || null : existing.purchase_invoice_no,
        body.purchaseDate !== undefined ? (body.purchaseDate ? String(body.purchaseDate).slice(0, 10) : null) : existing.purchase_date,
        body.purchaseValue !== undefined ? round2(Number(body.purchaseValue)) : null,
        body.ownershipStatus !== undefined ? body.ownershipStatus : null,
        body.notes !== undefined ? body.notes : null,
        id,
      ]
    );
    return getVaultItemDetail(id);
  });
}

export async function updateVaultItemPhoto(id, photoUrl) {
  return withVaultSchemaRecovery(async () => {
    const existing = await queryOne('SELECT id FROM customer_vault_items WHERE id = ?', [id]);
    if (!existing) return null;
    await execute('UPDATE customer_vault_items SET photo_url = ?, updated_at = NOW() WHERE id = ?', [photoUrl, id]);
    return { ok: true, id, photoUrl };
  });
}

export async function addVaultTransaction(id, { eventType, eventDate, referenceNo, amount = 0, notes = '', ownershipStatus }, user) {
  return withVaultSchemaRecovery(async () => {
    const item = await queryOne('SELECT * FROM customer_vault_items WHERE id = ?', [id]);
    if (!item) return null;
    const actor = user?.fullName || 'Staff';
    const cleanDate = eventDate ? String(eventDate).slice(0, 10) : new Date().toISOString().slice(0, 10);
    const cleanAmt = round2(Number(amount || 0));
    const derivedStatus =
      ownershipStatus ||
      (eventType === 'Repair Intake'
        ? 'In Showroom for Repair'
        : eventType === 'Repair Completed'
        ? 'In Customer Vault'
        : eventType === 'Exchange'
        ? 'Exchanged'
        : eventType === 'Ownership Transfer'
        ? 'Transferred Ownership'
        : eventType === 'Release'
        ? 'Released'
        : item.ownership_status);

    await withTransaction(async (conn) => {
      await execute(
        `INSERT INTO customer_vault_transactions (vault_item_id, customer_id, event_type, event_date, reference_no, amount, notes, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, item.customer_id, String(eventType).trim(), cleanDate, referenceNo ? String(referenceNo).trim() : null, cleanAmt, String(notes || '').trim(), actor],
        conn
      );
      if (derivedStatus && derivedStatus !== item.ownership_status) {
        await execute('UPDATE customer_vault_items SET ownership_status = ?, updated_at = NOW() WHERE id = ?', [derivedStatus, id], conn);
      }
      await logAudit(
        {
          userId: user?.id,
          userName: actor,
          module: 'CustomerVault',
          action: 'LOG_VAULT_EVENT',
          referenceType: 'CustomerVaultItem',
          referenceId: String(item.vault_code),
          newValue: { eventType, referenceNo, amount: cleanAmt, ownershipStatus: derivedStatus },
        },
        conn
      );
    });
    return getVaultItemDetail(id);
  });
}

