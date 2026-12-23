import { query, queryOne } from '../config/database.js';
import {
  buildCertificatePdfBytes,
  buildInvoicePdfBytes,
  buildOrderPaymentReceiptPdfBytes,
  buildSavingReceiptPdfBytes,
  buildSavingStatementPdfBytes,
} from '../utils/pdfGenerator.js';

function canStaffPrint(user) {
  if (!user || user.accountType !== 'staff') return false;
  if (user.roleCode === 'OWNER') return true;
  const perms = Array.isArray(user.permissions) ? user.permissions : [];
  return perms.includes('print') || perms.includes('export') || perms.includes('view');
}

function sendPdf(res, bytes, filename) {
  const safeName = String(filename || 'document.pdf').replace(/[^A-Za-z0-9._-]/g, '_');
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(Buffer.from(bytes));
}

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

export async function exportInvoicePdf(req, res) {
  const id = Number(req.params.id);
  const invoice = await queryOne(
    `SELECT si.*, c.customer_code AS customer_code, c.full_name AS customer_name, c.mobile AS customer_mobile, c.email AS customer_email,
            c.address AS customer_address, c.city AS customer_city, c.state AS customer_state, c.pan AS customer_pan, c.gstin AS customer_gstin,
            b.name AS branch_name, b.city AS branch_city, b.state AS branch_state, b.phone AS branch_phone,
            u.full_name AS salesperson_name
     FROM sales_invoices si
     JOIN customers c ON c.id = si.customer_id
     JOIN branches b ON b.id = si.branch_id
     LEFT JOIN users u ON u.id = si.salesperson_id
     WHERE si.id = ?`,
    [id]
  );

  if (!invoice) {
    res.status(404).json({ error: 'Invoice not found' });
    return;
  }

  if (req.user?.accountType === 'customer') {
    if (Number(invoice.customer_id) !== Number(req.user.id)) {
      res.status(403).json({ error: 'Access denied to another customer invoice' });
      return;
    }
  } else if (!canStaffPrint(req.user)) {
    res.status(403).json({ error: 'Missing print permission' });
    return;
  }

  const company = await queryOne('SELECT * FROM companies LIMIT 1');
  const items = await query(
    `SELECT sii.*,
            COALESCE(NULLIF(TRIM(sii.category_name), ''), cat.name) AS category_name,
            COALESCE(NULLIF(TRIM(sii.huid), ''), o.huid) AS huid,
            COALESCE(NULLIF(TRIM(sii.hsn_code), ''), cat.hsn_code, CASE WHEN LOWER(COALESCE(sii.metal_name, '')) = 'silver' THEN '7114' ELSE '7113' END) AS hsn_code
     FROM sales_invoice_items sii
     LEFT JOIN ornaments o ON o.id = sii.ornament_id
     LEFT JOIN categories cat ON cat.id = o.category_id
     WHERE sii.invoice_id = ?`,
    [id]
  );
  const payments = await query(
    `SELECT * FROM payments WHERE reference_type = 'SalesInvoice' AND reference_id = ? ORDER BY id ASC`,
    [id]
  );
  const oldGoldExchanges = await query('SELECT * FROM old_gold_exchanges WHERE invoice_id = ?', [id]);
  const savingAdjustments = await query(
    `SELECT isa.*, csa.account_no, csa.scheme_name
     FROM invoice_saving_adjustments isa
     JOIN customer_saving_accounts csa ON csa.id = isa.saving_account_id
     WHERE isa.invoice_id = ?`,
    [id]
  );

  const includePan = req.user?.accountType === 'staff' && req.query.includePan === '1';
  const bytes = buildInvoicePdfBytes({
    company,
    invoice: { ...invoice, include_pan_on_invoice: includePan },
    items,
    payments,
    oldGoldExchanges,
    savingAdjustments,
  });
  sendPdf(res, bytes, `${invoice.invoice_no || `INV_${id}`}.pdf`);
}

export async function exportSavingReceiptPdf(req, res) {
  const receiptNo = String(req.params.receiptNo || '').trim();
  const txn = await queryOne(
    `SELECT t.*, a.account_no, a.scheme_name, a.target_monthly_amount, a.start_date,
            a.total_deposited, a.total_adjusted, a.total_reversed, a.available_balance,
            c.full_name AS customer_name, c.customer_code, c.mobile AS customer_mobile,
            c.email AS customer_email, c.address AS customer_address, c.city AS customer_city
     FROM customer_saving_transactions t
     JOIN customer_saving_accounts a ON a.id = t.account_id
     JOIN customers c ON c.id = t.customer_id
     WHERE t.receipt_no = ? OR t.txn_no = ?`,
    [receiptNo, receiptNo]
  );

  if (!txn) {
    res.status(404).json({ error: 'Saving receipt not found' });
    return;
  }

  if (req.user?.accountType === 'customer') {
    if (Number(txn.customer_id) !== Number(req.user.id)) {
      res.status(403).json({ error: 'Access denied to another customer receipt' });
      return;
    }
  } else if (!canStaffPrint(req.user)) {
    res.status(403).json({ error: 'Missing print permission' });
    return;
  }

  const company = await queryOne('SELECT * FROM companies LIMIT 1');
  const bytes = buildSavingReceiptPdfBytes({
    company,
    transaction: txn,
    account: txn,
    customer: {
      id: txn.customer_id,
      customer_code: txn.customer_code,
      full_name: txn.customer_name,
      mobile: txn.customer_mobile,
    },
  });
  sendPdf(res, bytes, `${txn.receipt_no || txn.txn_no}.pdf`);
}

export async function exportSavingStatementPdf(req, res) {
  const customerId = Number(req.params.customerId);
  if (req.user?.accountType === 'customer') {
    if (customerId !== Number(req.user.id)) {
      res.status(403).json({ error: 'Access denied to another customer statement' });
      return;
    }
  } else if (!canStaffPrint(req.user)) {
    res.status(403).json({ error: 'Missing print permission' });
    return;
  }

  const customer = await queryOne(
    'SELECT id, customer_code, full_name, mobile, email, address, city, state, pan, gstin, advance_balance, outstanding_balance FROM customers WHERE id = ?',
    [customerId]
  );
  if (!customer) {
    res.status(404).json({ error: 'Customer not found' });
    return;
  }

  const company = await queryOne('SELECT * FROM companies LIMIT 1');
  const accounts = await query('SELECT * FROM customer_saving_accounts WHERE customer_id = ? ORDER BY id ASC', [customerId]);
  const txns = await query(
    `SELECT t.*, a.account_no, a.scheme_name
     FROM customer_saving_transactions t
     JOIN customer_saving_accounts a ON a.id = t.account_id
     WHERE t.customer_id = ?
     ORDER BY t.txn_date ASC, t.id ASC`,
    [customerId]
  );

  let deposited = 0;
  let adjusted = 0;
  let running = 0;
  const rows = txns.map((t) => {
    const isCredit = t.txn_type === 'Deposit' || (t.txn_type === 'Reversal' && Boolean(t.invoice_id));
    const signed = isCredit ? Number(t.amount || 0) : -Number(t.amount || 0);
    running = round2(running + signed);
    if (t.txn_type === 'Deposit') deposited = round2(deposited + Number(t.amount || 0));
    if (t.txn_type === 'Adjustment') adjusted = round2(adjusted + Number(t.amount || 0));
    return { ...t, signed_amount: signed, statement_running_balance: running };
  });

  const bytes = buildSavingStatementPdfBytes({
    company,
    customer,
    openingBalance: 0,
    closingBalance: running,
    periodSummary: { deposited, adjusted, reversed: 0 },
    overallSummary: {
      totalDeposited: round2(accounts.reduce((s, a) => s + Number(a.total_deposited || 0), 0)),
      totalAdjusted: round2(accounts.reduce((s, a) => s + Number(a.total_adjusted || 0), 0)),
      totalReversed: round2(accounts.reduce((s, a) => s + Number(a.total_reversed || 0), 0)),
      currentAvailableBalance: round2(accounts.reduce((s, a) => s + Number(a.available_balance || 0), 0)),
    },
    transactions: rows,
  });

  sendPdf(res, bytes, `Saving_Statement_${customer.customer_code || customerId}.pdf`);
}

export async function exportCertificatePdf(req, res) {
  const certNo = String(req.params.certNo || '').trim();
  const cert = await queryOne(
    `SELECT dc.*, o.ornament_code, o.name AS ornament_name, o.gross_weight, o.net_weight, o.huid,
            m.name AS metal_name, p.code AS purity_code
     FROM digital_certificates dc
     JOIN ornaments o ON o.id = dc.ornament_id
     JOIN metals m ON m.id = o.metal_id
     JOIN purities p ON p.id = o.purity_id
     WHERE dc.certificate_no = ?`,
    [certNo]
  );

  if (!cert) {
    res.status(404).json({ error: 'Certificate not found' });
    return;
  }

  if (req.user?.accountType === 'customer') {
    if (Number(cert.customer_id) !== Number(req.user.id)) {
      res.status(403).json({ error: 'Access denied to another customer certificate' });
      return;
    }
  } else if (!canStaffPrint(req.user)) {
    res.status(403).json({ error: 'Missing print permission' });
    return;
  }

  const company = await queryOne('SELECT * FROM companies LIMIT 1');
  const bytes = buildCertificatePdfBytes({ company, certificate: cert });
  sendPdf(res, bytes, `${cert.certificate_no}.pdf`);
}

export async function exportOrderPaymentReceiptPdf(req, res) {
  const id = Number(req.params.id);
  const row = await queryOne(
    `SELECT p.*, sa.account_no AS saving_account_no, sa.scheme_name AS saving_scheme_name,
            o.order_no, o.item_name, o.metal_name, o.purity_name, o.gross_weight, o.net_weight,
            o.total_amount, o.old_gold_adjusted, o.saving_adjusted, o.advance_paid, o.remaining_balance, o.status,
            c.customer_code, c.full_name AS customer_name, c.mobile AS customer_mobile, c.email AS customer_email
     FROM customer_order_payments p
     JOIN customer_jewellery_orders o ON o.id = p.order_id
     JOIN customers c ON c.id = p.customer_id
     LEFT JOIN customer_saving_accounts sa ON sa.id = p.saving_account_id
     WHERE p.id = ?`,
    [id]
  );

  if (!row) {
    res.status(404).json({ error: 'Order payment receipt not found' });
    return;
  }

  if (req.user?.accountType === 'customer') {
    if (Number(row.customer_id) !== Number(req.user.id)) {
      res.status(403).json({ error: 'Access denied to another customer order payment receipt' });
      return;
    }
  } else if (!canStaffPrint(req.user)) {
    res.status(403).json({ error: 'Missing print permission' });
    return;
  }

  const company = await queryOne('SELECT * FROM companies LIMIT 1');
  const bytes = buildOrderPaymentReceiptPdfBytes({
    company,
    payment: row,
    order: row,
    customer: {
      customer_code: row.customer_code,
      full_name: row.customer_name,
      mobile: row.customer_mobile,
      email: row.customer_email,
    },
  });
  sendPdf(res, bytes, `${row.voucher_no || `ORD_PAY_${id}`}.pdf`);
}
