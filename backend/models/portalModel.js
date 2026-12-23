import {
  ensureSchemaReadyIfPending,
  ensureVaultTablesReady,
  execute,
  query,
  queryOne,
} from '../config/database.js';
import { maskPan, normalizePan } from '../utils/customerPrivacy.js';
import { round2 } from '../utils/math.js';

async function withPortalVaultRecovery(fn) {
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

export async function verifyCertificateByCode(certNo) {
  const cert = await queryOne(
    `SELECT dc.certificate_no, dc.issued_date, dc.verification_hash, dc.status,
            o.ornament_code, o.name AS ornament_name, o.design_number, o.gross_weight, o.net_weight,
            o.stone_weight, o.huid, o.bis_center, o.hallmark_date,
            m.name AS metal_name, p.code AS purity_code, p.name AS purity_name,
            c.name AS category_name,
            si.invoice_no, si.invoice_date,
            (SELECT file_path FROM ornament_images oi WHERE oi.ornament_id = o.id ORDER BY oi.is_primary DESC LIMIT 1) AS image_url
     FROM digital_certificates dc
     JOIN ornaments o ON o.id = dc.ornament_id
     JOIN metals m ON m.id = o.metal_id
     JOIN purities p ON p.id = o.purity_id
     JOIN categories c ON c.id = o.category_id
     LEFT JOIN sales_invoices si ON si.id = dc.invoice_id
     WHERE dc.certificate_no = ? OR dc.verification_hash = ?`,
    [certNo, certNo]
  );
  if (!cert) return null;
  const company = await queryOne('SELECT name, legal_name, gstin, address, phone FROM companies LIMIT 1');
  return { company, cert };
}

export async function getCustomerVaultData(customerId) {
  return withPortalVaultRecovery(async () => {
    const profile = await queryOne(
      `SELECT id, customer_code, full_name, mobile, email, address, city, state, pan, dob, anniversary,
              loyalty_points, advance_balance, outstanding_balance, gstin
       FROM customers WHERE id = ?`,
      [customerId]
    );
    if (!profile) return null;

  const [
    jewellery,
    invoices,
    payments,
    schemes,
    repairs,
    certificatesRaw,
    wishlist,
    showroomCatalog,
    documents,
    company,
    quotations,
    oldGoldExchanges,
    metalLedger,
    notifications,
    appointments,
    feedback,
  ] = await Promise.all([
    query(
      `SELECT sii.id AS item_id,
              COALESCE(o.id, sii.id) AS id,
              COALESCE(o.ornament_code, sii.ornament_code) AS ornament_code,
              COALESCE(o.name, sii.ornament_name) AS name,
              o.design_number,
              COALESCE(sii.gross_weight, o.gross_weight, 0) AS gross_weight,
              COALESCE(sii.net_weight, o.net_weight, 0) AS net_weight,
              COALESCE(sii.stone_weight, o.stone_weight, 0) AS stone_weight,
              COALESCE(NULLIF(TRIM(sii.huid), ''), o.huid) AS huid,
              COALESCE(NULLIF(TRIM(sii.hsn_code), ''), c.hsn_code, CASE WHEN LOWER(COALESCE(sii.metal_name, m.name, '')) = 'silver' THEN '7114' ELSE '7113' END) AS hsn_code,
              o.certificate_no,
              COALESCE(m.name, sii.metal_name) AS metal_name,
              COALESCE(p.code, sii.purity_name) AS purity_code,
              COALESCE(NULLIF(TRIM(sii.category_name), ''), c.name, 'Jewellery') AS category_name,
              COALESCE(sii.is_non_stock, 0) AS is_non_stock,
              sii.order_status,
              si.invoice_no, si.invoice_date, sii.line_total AS purchase_value,
              (SELECT file_path FROM ornament_images oi WHERE oi.ornament_id = COALESCE(sii.ornament_id, sii.linked_ornament_id) ORDER BY oi.is_primary DESC LIMIT 1) AS image_url
       FROM sales_invoice_items sii
       JOIN sales_invoices si ON si.id = sii.invoice_id
       LEFT JOIN ornaments o ON o.id = COALESCE(sii.ornament_id, sii.linked_ornament_id)
       LEFT JOIN metals m ON m.id = o.metal_id
       LEFT JOIN purities p ON p.id = o.purity_id
       LEFT JOIN categories c ON c.id = o.category_id
       WHERE si.customer_id = ? AND si.status != 'Cancelled'
       ORDER BY si.id DESC, sii.id DESC`,
      [customerId]
    ),
    query(
      `SELECT si.*, b.name AS branch_name
       FROM sales_invoices si
       JOIN branches b ON b.id = si.branch_id
       WHERE si.customer_id = ?
       ORDER BY si.id DESC`,
      [customerId]
    ),
    query("SELECT * FROM payments WHERE party_type = 'Customer' AND party_id = ? ORDER BY id DESC", [customerId]),
    query(
      `SELECT cs.*, s.name AS scheme_name, s.duration_months, s.bonus_percent
       FROM customer_schemes cs
       JOIN schemes s ON s.id = cs.scheme_id
       WHERE cs.customer_id = ?`,
      [customerId]
    ),
    query(
      `SELECT r.*, k.name AS karigar_name, b.name AS branch_name
       FROM repairs r
       LEFT JOIN karigars k ON k.id = r.karigar_id
       JOIN branches b ON b.id = r.branch_id
       WHERE r.customer_id = ?
       ORDER BY r.id DESC`,
      [customerId]
    ),
    query(
      `SELECT dc.*, o.ornament_code, o.name AS ornament_name, o.design_number, o.gross_weight, o.net_weight, o.huid,
              m.name AS metal_name, p.code AS purity_code, si.invoice_no
       FROM digital_certificates dc
       JOIN ornaments o ON o.id = dc.ornament_id
       JOIN metals m ON m.id = o.metal_id
       JOIN purities p ON p.id = o.purity_id
       LEFT JOIN sales_invoices si ON si.id = dc.invoice_id
       WHERE dc.customer_id = ?
       ORDER BY dc.id DESC`,
      [customerId]
    ),
    query(
      `SELECT cw.*, o.ornament_code, o.name AS ornament_name, o.selling_price, o.net_weight, o.status,
              m.name AS metal_name, p.code AS purity_code,
              (SELECT file_path FROM ornament_images oi WHERE oi.ornament_id = o.id ORDER BY oi.is_primary DESC LIMIT 1) AS image_url
       FROM customer_wishlist cw
       JOIN ornaments o ON o.id = cw.ornament_id
       JOIN metals m ON m.id = o.metal_id
       JOIN purities p ON p.id = o.purity_id
       WHERE cw.customer_id = ?`,
      [customerId]
    ),
    query(
      `SELECT o.id, o.ornament_code, o.name, o.net_weight, o.selling_price, o.huid,
              m.name AS metal_name, p.code AS purity_code, c.name AS category_name,
              (SELECT file_path FROM ornament_images oi WHERE oi.ornament_id = o.id ORDER BY oi.is_primary DESC LIMIT 1) AS image_url
       FROM ornaments o
       JOIN metals m ON m.id = o.metal_id
       JOIN purities p ON p.id = o.purity_id
       JOIN categories c ON c.id = o.category_id
       WHERE o.status = 'Available'
       ORDER BY o.id DESC
       LIMIT 6`
    ),
    query('SELECT * FROM customer_documents WHERE customer_id = ? ORDER BY id DESC', [customerId]),
    queryOne('SELECT * FROM companies LIMIT 1'),
    query(
      `SELECT q.*, b.name AS branch_name
       FROM quotations q
       JOIN branches b ON b.id = q.branch_id
       WHERE q.customer_id = ?
       ORDER BY q.id DESC`,
      [customerId]
    ),
    query('SELECT * FROM old_gold_exchanges WHERE customer_id = ? ORDER BY id DESC', [customerId]),
    query(
      `SELECT ml.*, m.name AS metal_name, p.code AS purity_code
       FROM metal_ledger ml
       JOIN metals m ON m.id = ml.metal_id
       LEFT JOIN purities p ON p.id = ml.purity_id
       WHERE ml.entity_type = 'Customer' AND ml.entity_id = ?
       ORDER BY ml.id DESC`,
      [customerId]
    ),
    query('SELECT * FROM customer_notifications WHERE customer_id = ? ORDER BY is_read ASC, id DESC LIMIT 30', [customerId]),
    query(
      `SELECT a.*, b.name AS branch_name
       FROM crm_appointments a
       JOIN branches b ON b.id = a.branch_id
       WHERE a.customer_id = ?
       ORDER BY a.appointment_date DESC, a.id DESC`,
      [customerId]
    ),
    query('SELECT * FROM customer_feedback WHERE customer_id = ? ORDER BY id DESC', [customerId]),
  ]);

  const schemesWithInst = await Promise.all(
    schemes.map(async (s) => ({
      ...s,
      installments: await query('SELECT * FROM scheme_installments WHERE enrollment_id = ? ORDER BY installment_no ASC', [s.id]),
    }))
  );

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
  for (const og of oldGoldExchanges) {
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
  let runningBal = 0;
  const ledger = rawTxns.map((t) => {
    runningBal = round2(runningBal + t.debit - t.credit);
    return { ...t, balance: runningBal };
  });

  const [savingAccounts, rawOrders, rawVault] = await Promise.all([
    query(
      `SELECT id, account_no, scheme_name, target_monthly_amount, duration_months, start_date,
              total_deposited, total_adjusted, total_reversed, available_balance, status
       FROM customer_saving_accounts
       WHERE customer_id = ?
       ORDER BY id DESC`,
      [customerId]
    ).catch(() => []),
    query(
      `SELECT o.id, o.order_no, o.order_date, o.expected_delivery_date, o.item_name, o.category_name,
              o.metal_name, o.purity_name, o.size, o.quantity, o.gross_weight, o.net_weight, o.rate_per_gm,
              o.metal_amount, o.making_charge, o.wastage_percent, o.wastage_charge, o.hallmark_charge,
              o.stone_charge, o.extra_charge, o.discount_amount, o.taxable_amount, o.gst_amount,
              o.total_amount, o.old_gold_adjusted, o.saving_adjusted, o.advance_paid, o.remaining_balance,
              o.photo_url, o.status, o.final_invoice_id, si.invoice_no AS final_invoice_no,
              k.name AS karigar_name, kj.job_no AS karigar_job_no
       FROM customer_jewellery_orders o
       LEFT JOIN sales_invoices si ON si.id = o.final_invoice_id
       LEFT JOIN karigars k ON k.id = o.karigar_id
       LEFT JOIN karigar_jobs kj ON kj.id = o.karigar_job_id
       WHERE o.customer_id = ?
       ORDER BY o.id DESC`,
      [customerId]
    ).catch(() => []),
    query(`SELECT * FROM customer_vault_items WHERE customer_id = ? ORDER BY id DESC`, [customerId]).catch(() => []),
  ]);

  const jewelleryOrders = await Promise.all(
    rawOrders.map(async (ord) => ({
      ...ord,
      history: await query(
        `SELECT id, action_type, summary, changed_by, created_at
         FROM customer_order_history
         WHERE order_id = ?
         ORDER BY id DESC`,
        [ord.id]
      ).catch(() => []),
    }))
  );

  const vaultItems = await Promise.all(
    rawVault.map(async (v) => ({
      ...v,
      transactions: await query(
        `SELECT id, event_type, event_date, reference_no, amount, notes, created_by, created_at
         FROM customer_vault_transactions
         WHERE vault_item_id = ?
         ORDER BY event_date DESC, id DESC`,
        [v.id]
      ).catch(() => []),
    }))
  );

  return {
    company,
    profile: { ...profile, pan_masked: maskPan(profile.pan ? String(profile.pan) : null) },
    jewellery,
    vaultItems,
    invoices,
    payments,
    oldGoldExchanges,
    quotations,
    ledger,
    metalLedger,
    schemesWithInst,
    savingAccounts,
    jewelleryOrders,
    repairs,
    certificatesRaw,
    wishlist,
    showroomCatalog,
    documents,
    appointments,
    feedback,
    notifications,
  };
  });
}

export async function getCustomerInvoiceById(invId, customerId) {
  const invoice = await queryOne(
    `SELECT si.*, c.customer_code AS customer_code, c.full_name AS customer_name, c.mobile AS customer_mobile,
            c.email AS customer_email, c.address AS customer_address, c.city AS customer_city, c.state AS customer_state,
            c.pan AS customer_pan, c.gstin AS customer_gstin,
            b.name AS branch_name, b.city AS branch_city, b.state AS branch_state, b.phone AS branch_phone
     FROM sales_invoices si
     JOIN customers c ON c.id = si.customer_id
     JOIN branches b ON b.id = si.branch_id
     WHERE si.id = ? AND si.customer_id = ?`,
    [invId, customerId]
  );
  if (!invoice) return null;

  const [company, items, payments, oldGoldExchanges, savingAdjustments] = await Promise.all([
    queryOne('SELECT * FROM companies LIMIT 1'),
    query(
      `SELECT sii.*,
              COALESCE(NULLIF(TRIM(sii.category_name), ''), cat.name) AS category_name,
              COALESCE(NULLIF(TRIM(sii.huid), ''), o.huid) AS huid,
              COALESCE(NULLIF(TRIM(sii.hsn_code), ''), cat.hsn_code, CASE WHEN LOWER(COALESCE(sii.metal_name, '')) = 'silver' THEN '7114' ELSE '7113' END) AS hsn_code
       FROM sales_invoice_items sii
       LEFT JOIN ornaments o ON o.id = COALESCE(sii.ornament_id, sii.linked_ornament_id)
       LEFT JOIN categories cat ON cat.id = o.category_id
       WHERE sii.invoice_id = ?`,
      [invId]
    ),
    query("SELECT * FROM payments WHERE reference_type = 'SalesInvoice' AND reference_id = ? ORDER BY id ASC", [invId]),
    query('SELECT * FROM old_gold_exchanges WHERE invoice_id = ?', [invId]),
    query(
      `SELECT isa.*, csa.account_no, csa.scheme_name
       FROM invoice_saving_adjustments isa
       JOIN customer_saving_accounts csa ON csa.id = isa.saving_account_id
       WHERE isa.invoice_id = ?
       ORDER BY isa.id ASC`,
      [invId]
    ),
  ]);
  return { company, invoice, items, payments, oldGoldExchanges, savingAdjustments };
}

export async function updateCustomerProfile(customerId, body) {
  const { fullName, email, address, city, state, pan, dob, anniversary } = body;
  const existing = await queryOne('SELECT pan FROM customers WHERE id = ?', [customerId]);
  if (!existing) return null;

  let nextPan = existing.pan;
  if (pan !== undefined) {
    nextPan = normalizePan(pan);
  }

  await execute(
    `UPDATE customers
     SET full_name = COALESCE(?, full_name),
         email = COALESCE(?, email),
         address = COALESCE(?, address),
         city = COALESCE(?, city),
         state = COALESCE(?, state),
         pan = ?,
         dob = COALESCE(?, dob),
         anniversary = COALESCE(?, anniversary)
     WHERE id = ?`,
    [fullName || null, email ?? null, address ?? null, city ?? null, state ?? null, nextPan, dob || null, anniversary || null, customerId]
  );
  const updated = await queryOne(
    'SELECT id, customer_code, full_name, mobile, email, address, city, state, pan, dob, anniversary, loyalty_points, advance_balance, outstanding_balance FROM customers WHERE id = ?',
    [customerId]
  );
  return updated ? { ...updated, pan_masked: maskPan(updated.pan || null) } : null;
}

export async function markCustomerNotificationRead(notifId, customerId) {
  await execute('UPDATE customer_notifications SET is_read = 1 WHERE id = ? AND customer_id = ?', [notifId, customerId]);
}

export async function markAllCustomerNotificationsRead(customerId) {
  await execute('UPDATE customer_notifications SET is_read = 1 WHERE customer_id = ?', [customerId]);
}

export async function toggleWishlistItem(customerId, ornamentId, notes) {
  const existing = await queryOne('SELECT id FROM customer_wishlist WHERE customer_id = ? AND ornament_id = ?', [customerId, ornamentId]);
  if (existing) {
    await execute('DELETE FROM customer_wishlist WHERE id = ?', [existing.id]);
    return { saved: false };
  }
  await execute('INSERT INTO customer_wishlist (customer_id, ornament_id, notes) VALUES (?, ?, ?)', [
    customerId,
    ornamentId,
    notes || 'Saved from Vault',
  ]);
  return { saved: true };
}

export async function addCustomerDocument(customerId, { docType, docNumber, filePath }) {
  const info = await execute(
    "INSERT INTO customer_documents (customer_id, doc_type, doc_number, file_path, status) VALUES (?, ?, ?, ?, 'Submitted')",
    [customerId, docType, docNumber, filePath]
  );
  return queryOne('SELECT * FROM customer_documents WHERE id = ?', [info.insertId]);
}

export async function getFirstCustomerId() {
  const row = await queryOne('SELECT id FROM customers ORDER BY id ASC LIMIT 1');
  return Number(row?.id || 0);
}

export async function getPrimaryCompany() {
  return queryOne('SELECT * FROM companies LIMIT 1');
}

export async function submitCustomerFeedback(customerId, { rating, category, comments }) {
  const branch = await queryOne('SELECT id FROM branches ORDER BY is_main DESC, id ASC LIMIT 1');
  const info = await execute(
    `INSERT INTO customer_feedback (customer_id, branch_id, rating, category, comments, status)
     VALUES (?, ?, ?, ?, ?, 'Open')`,
    [customerId, branch?.id || 1, Math.min(5, Math.max(1, Number(rating))), category, comments]
  );
  return queryOne('SELECT * FROM customer_feedback WHERE id = ?', [info.insertId]);
}
