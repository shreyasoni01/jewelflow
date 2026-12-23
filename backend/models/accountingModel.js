import { execute, query, queryOne, withTransaction } from '../config/database.js';
import { logAudit, postJournalEntry } from '../services/accountingService.js';
import { round2 } from '../utils/math.js';

export async function getAccountsWithBalances() {
  const rows = await query(
    `SELECT a.*,
       COALESCE((SELECT SUM(jei.debit) FROM journal_entry_items jei WHERE jei.account_id = a.id), 0) AS total_debit,
       COALESCE((SELECT SUM(jei.credit) FROM journal_entry_items jei WHERE jei.account_id = a.id), 0) AS total_credit
     FROM accounts a
     ORDER BY a.code ASC`
  );

  return rows.map((a) => {
    const isDebitNormal = a.account_group === 'Assets' || a.account_group === 'Expenses';
    const netBalance = isDebitNormal
      ? round2(Number(a.opening_balance) + Number(a.total_debit) - Number(a.total_credit))
      : round2(Number(a.opening_balance) + Number(a.total_credit) - Number(a.total_debit));
    return { ...a, net_balance: netBalance };
  });
}

export async function getAccountLedger({ code, branchId, dateFrom, dateTo }) {
  const account = await queryOne('SELECT * FROM accounts WHERE code = ?', [code]);
  if (!account) return null;

  const conds = ['jei.account_id = ?'];
  const params = [account.id];
  if (branchId) {
    conds.push('je.branch_id = ?');
    params.push(branchId);
  }
  if (dateFrom) {
    conds.push('je.entry_date >= ?');
    params.push(dateFrom);
  }
  if (dateTo) {
    conds.push('je.entry_date <= ?');
    params.push(dateTo);
  }

  const rawRows = await query(
    `SELECT jei.id, jei.debit, jei.credit, jei.party_type, jei.party_id,
            je.voucher_no, je.voucher_type, je.entry_date, je.narration, je.reference_type, je.reference_id,
            b.name AS branch_name
     FROM journal_entry_items jei
     JOIN journal_entries je ON je.id = jei.entry_id
     LEFT JOIN branches b ON b.id = je.branch_id
     WHERE ${conds.join(' AND ')}
     ORDER BY je.entry_date ASC, je.id ASC, jei.id ASC`,
    params
  );

  const isDebitNormal = account.account_group === 'Assets' || account.account_group === 'Expenses';
  let running = branchId || dateFrom ? 0 : Number(account.opening_balance);
  const entries = rawRows.map((r) => {
    running = isDebitNormal
      ? round2(running + Number(r.debit) - Number(r.credit))
      : round2(running + Number(r.credit) - Number(r.debit));
    return { ...r, runningBalance: running };
  });

  return {
    account,
    openingBalance: branchId || dateFrom ? 0 : Number(account.opening_balance),
    closingBalance: running,
    totalDebit: round2(rawRows.reduce((s, r) => s + Number(r.debit), 0)),
    totalCredit: round2(rawRows.reduce((s, r) => s + Number(r.credit), 0)),
    entries,
  };
}

export async function listJournals({ voucherType, branchId, dateFrom, dateTo }) {
  const conds = ['1=1'];
  const params = [];
  if (voucherType) {
    conds.push('je.voucher_type = ?');
    params.push(String(voucherType));
  }
  if (branchId) {
    conds.push('je.branch_id = ?');
    params.push(Number(branchId));
  }
  if (dateFrom) {
    conds.push('je.entry_date >= ?');
    params.push(String(dateFrom));
  }
  if (dateTo) {
    conds.push('je.entry_date <= ?');
    params.push(String(dateTo));
  }

  const entries = await query(
    `SELECT je.*, b.name AS branch_name
     FROM journal_entries je
     LEFT JOIN branches b ON b.id = je.branch_id
     WHERE ${conds.join(' AND ')}
     ORDER BY je.id DESC
     LIMIT 150`,
    params
  );

  return Promise.all(
    entries.map(async (e) => ({
      ...e,
      items: await query('SELECT * FROM journal_entry_items WHERE entry_id = ?', [e.id]),
    }))
  );
}

export async function createManualJournal({ voucherType = 'Journal', branchId, entryDate, narration, lines }, user) {
  const entryId = await withTransaction(async (conn) => {
    const seqRow = await queryOne('SELECT COALESCE(MAX(id), 0) + 1 AS nxt FROM journal_entries', [], conn);
    const vNo = `JV-MAN-${String(Number(seqRow?.nxt || 1)).padStart(4, '0')}`;
    return postJournalEntry(
      {
        voucherNo: vNo,
        voucherType,
        branchId: branchId ? Number(branchId) : user?.branchId || 1,
        entryDate: entryDate || new Date().toISOString().slice(0, 10),
        narration,
        referenceType: 'ManualJournal',
        createdBy: user?.fullName || 'Accountant',
        lines,
      },
      conn
    );
  });

  return queryOne('SELECT * FROM journal_entries WHERE id = ?', [entryId]);
}

export async function getFinancialStatements() {
  const accounts = await query(
    `SELECT a.*,
       COALESCE((SELECT SUM(jei.debit) FROM journal_entry_items jei WHERE jei.account_id = a.id), 0) AS period_debit,
       COALESCE((SELECT SUM(jei.credit) FROM journal_entry_items jei WHERE jei.account_id = a.id), 0) AS period_credit
     FROM accounts a
     ORDER BY a.code ASC`
  );

  const trialBalance = accounts.map((a) => {
    const isDebitNormal = a.account_group === 'Assets' || a.account_group === 'Expenses';
    const openDr = isDebitNormal ? Number(a.opening_balance) : 0;
    const openCr = !isDebitNormal ? Number(a.opening_balance) : 0;
    const rawNet = openDr + Number(a.period_debit) - (openCr + Number(a.period_credit));
    return {
      code: a.code,
      name: a.name,
      group: a.account_group,
      debitBalance: rawNet > 0 ? round2(rawNet) : 0,
      creditBalance: rawNet < 0 ? round2(Math.abs(rawNet)) : 0,
    };
  });

  const incomeItems = trialBalance.filter((x) => x.group === 'Income').map((x) => ({ ...x, amount: x.creditBalance }));
  const expenseItems = trialBalance.filter((x) => x.group === 'Expenses').map((x) => ({ ...x, amount: x.debitBalance }));
  const totalIncome = round2(incomeItems.reduce((s, x) => s + x.amount, 0));
  const totalExpenses = round2(expenseItems.reduce((s, x) => s + x.amount, 0));
  const netProfit = round2(totalIncome - totalExpenses);

  const assetItems = trialBalance.filter((x) => x.group === 'Assets').map((x) => ({ ...x, amount: x.debitBalance }));
  const liabilityItems = trialBalance.filter((x) => x.group === 'Liabilities' || x.group === 'Equity').map((x) => ({ ...x, amount: x.creditBalance }));

  return {
    trialBalance,
    totals: {
      totalDebit: round2(trialBalance.reduce((s, x) => s + x.debitBalance, 0)),
      totalCredit: round2(trialBalance.reduce((s, x) => s + x.creditBalance, 0)),
    },
    profitAndLoss: {
      incomeItems,
      expenseItems,
      totalIncome,
      totalExpenses,
      netProfit,
    },
    balanceSheet: {
      assets: assetItems,
      liabilitiesAndEquity: liabilityItems,
      totalAssets: round2(assetItems.reduce((s, x) => s + x.amount, 0)),
      totalLiabilitiesAndEquity: round2(liabilityItems.reduce((s, x) => s + x.amount, 0) + netProfit),
    },
  };
}

export async function getGstSummary({ branchId, dateFrom, dateTo }) {
  const sConds = ["si.status != 'Cancelled'"];
  const sParams = [];
  if (branchId) {
    sConds.push('si.branch_id = ?');
    sParams.push(branchId);
  }
  if (dateFrom) {
    sConds.push('si.invoice_date >= ?');
    sParams.push(dateFrom);
  }
  if (dateTo) {
    sConds.push('si.invoice_date <= ?');
    sParams.push(dateTo);
  }

  const pConds = ["p.status != 'Returned'"];
  const pParams = [];
  if (branchId) {
    pConds.push('p.branch_id = ?');
    pParams.push(branchId);
  }
  if (dateFrom) {
    pConds.push('p.purchase_date >= ?');
    pParams.push(dateFrom);
  }
  if (dateTo) {
    pConds.push('p.purchase_date <= ?');
    pParams.push(dateTo);
  }

  const [salesRegister, purchaseRegister, hsnSummary] = await Promise.all([
    query(
      `SELECT si.id, si.invoice_no, si.invoice_date, c.full_name AS customer_name, c.gstin AS customer_gstin,
              si.taxable_amount, si.cgst_amount, si.sgst_amount, si.igst_amount, si.gst_amount, si.total_amount
       FROM sales_invoices si
       JOIN customers c ON c.id = si.customer_id
       WHERE ${sConds.join(' AND ')}
       ORDER BY si.id DESC`,
      sParams
    ),
    query(
      `SELECT p.id, p.purchase_no, p.purchase_date, s.name AS supplier_name, s.gstin AS supplier_gstin,
              p.subtotal AS taxable_amount, ROUND(p.gst_amount / 2, 2) AS cgst_amount, ROUND(p.gst_amount / 2, 2) AS sgst_amount,
              p.gst_amount, p.total_amount
       FROM purchases p
       JOIN suppliers s ON s.id = p.supplier_id
       WHERE ${pConds.join(' AND ')}
       ORDER BY p.id DESC`,
      pParams
    ),
    query(
      `SELECT sii.hsn_code, COUNT(*) AS qty, COALESCE(SUM(sii.net_weight), 0) AS total_weight,
              COALESCE(SUM(sii.taxable_value), 0) AS taxable_value, COALESCE(SUM(sii.gst_amount), 0) AS gst_amount
       FROM sales_invoice_items sii
       JOIN sales_invoices si ON si.id = sii.invoice_id
       WHERE ${sConds.join(' AND ')}
       GROUP BY sii.hsn_code`,
      sParams
    ),
  ]);

  const outputTax = round2(salesRegister.reduce((s, x) => s + Number(x.gst_amount), 0));
  const inputTax = round2(purchaseRegister.reduce((s, x) => s + Number(x.gst_amount), 0));

  return {
    summary: {
      outputTax,
      outputCgst: round2(salesRegister.reduce((s, x) => s + Number(x.cgst_amount), 0)),
      outputSgst: round2(salesRegister.reduce((s, x) => s + Number(x.sgst_amount), 0)),
      outputIgst: round2(salesRegister.reduce((s, x) => s + Number(x.igst_amount), 0)),
      inputTax,
      netGstPayable: round2(Math.max(0, outputTax - inputTax)),
    },
    salesRegister,
    purchaseRegister,
    hsnSummary,
  };
}

export async function getAnalyticsReports({ branchId, dateFrom, dateTo }) {
  const sConds = ["si.status != 'Cancelled'"];
  const sParams = [];
  if (branchId) {
    sConds.push('si.branch_id = ?');
    sParams.push(branchId);
  }
  if (dateFrom) {
    sConds.push('si.invoice_date >= ?');
    sParams.push(dateFrom);
  }
  if (dateTo) {
    sConds.push('si.invoice_date <= ?');
    sParams.push(dateTo);
  }
  const sWhere = sConds.join(' AND ');

  const expParams = [...(branchId ? [branchId] : []), ...(dateFrom ? [dateFrom] : []), ...(dateTo ? [dateTo] : [])];

  const [
    byOrnament,
    byCategory,
    bySalesperson,
    customerProfitability,
    purchaseBySupplier,
    expensesByCategory,
    repairSummary,
    karigarSummary,
  ] = await Promise.all([
    query(
      `SELECT sii.ornament_id, sii.ornament_code, sii.ornament_name, sii.metal_name, sii.purity_name,
              sii.cost_price, sii.taxable_value AS selling_price, sii.gross_profit,
              si.invoice_no, si.invoice_date, si.id AS invoice_id
       FROM sales_invoice_items sii
       JOIN sales_invoices si ON si.id = sii.invoice_id
       WHERE ${sWhere}
       ORDER BY si.id DESC`,
      sParams
    ),
    query(
      `SELECT COALESCE(c.name, sii.category_name, 'Custom / Made to Order') AS category_name, COUNT(*) AS pieces_sold,
              COALESCE(SUM(sii.taxable_value), 0) AS revenue,
              COALESCE(SUM(sii.cost_price), 0) AS total_cost,
              COALESCE(SUM(sii.gross_profit), 0) AS gross_profit
       FROM sales_invoice_items sii
       JOIN sales_invoices si ON si.id = sii.invoice_id
       LEFT JOIN ornaments o ON o.id = sii.ornament_id
       LEFT JOIN categories c ON c.id = o.category_id
       WHERE ${sWhere}
       GROUP BY COALESCE(c.name, sii.category_name, 'Custom / Made to Order')`,
      sParams
    ),
    query(
      `SELECT COALESCE(u.full_name, 'Direct Counter') AS employee_name,
              COUNT(si.id) AS bills,
              COALESCE(SUM(si.total_amount), 0) AS sales_total,
              COALESCE(ROUND(AVG(si.total_amount), 2), 0) AS avg_bill
       FROM sales_invoices si
       LEFT JOIN users u ON u.id = si.salesperson_id
       WHERE ${sWhere}
       GROUP BY si.salesperson_id, u.full_name`,
      sParams
    ),
    query(
      `SELECT c.id, c.full_name, c.mobile, c.outstanding_balance, c.advance_balance,
              COUNT(DISTINCT si.id) AS bills,
              COALESCE(SUM(si.total_amount), 0) AS total_purchases,
              COALESCE(SUM(si.discount_amount), 0) AS discounts,
              COALESCE((SELECT SUM(sii.gross_profit)
                        FROM sales_invoice_items sii
                        JOIN sales_invoices si2 ON si2.id = sii.invoice_id
                        WHERE si2.customer_id = c.id AND si2.status != 'Cancelled'), 0) AS gross_profit
       FROM customers c
       LEFT JOIN sales_invoices si ON si.customer_id = c.id AND si.status != 'Cancelled'
       GROUP BY c.id, c.full_name, c.mobile, c.outstanding_balance, c.advance_balance
       ORDER BY total_purchases DESC`
    ),
    query(
      `SELECT s.name AS supplier_name, COUNT(p.id) AS orders,
              COALESCE(SUM(p.subtotal), 0) AS taxable_total,
              COALESCE(SUM(p.gst_amount), 0) AS gst_total,
              COALESCE(SUM(p.total_amount), 0) AS total_amount,
              s.payable_balance
       FROM suppliers s
       LEFT JOIN purchases p ON p.supplier_id = s.id ${branchId ? 'AND p.branch_id = ?' : ''}
       GROUP BY s.id, s.name, s.payable_balance
       ORDER BY total_amount DESC`,
      branchId ? [branchId] : []
    ),
    query(
      `SELECT category_name, COUNT(*) AS entries, COALESCE(SUM(base_amount), 0) AS base_total,
              COALESCE(SUM(gst_amount), 0) AS gst_total, COALESCE(SUM(total_amount), 0) AS total_amount
       FROM expenses
       WHERE 1=1 ${branchId ? 'AND branch_id = ?' : ''} ${dateFrom ? 'AND expense_date >= ?' : ''} ${dateTo ? 'AND expense_date <= ?' : ''}
       GROUP BY category_name
       ORDER BY total_amount DESC`,
      expParams
    ),
    query(
      `SELECT status, COUNT(*) AS count, COALESCE(SUM(estimated_cost), 0) AS estimated_total,
              COALESCE(SUM(final_charges), 0) AS billed_total
       FROM repairs
       WHERE 1=1 ${branchId ? 'AND branch_id = ?' : ''}
       GROUP BY status`,
      branchId ? [branchId] : []
    ),
    query(
      `SELECT k.karigar_code, k.name, k.metal_outstanding_gm, k.cash_outstanding,
              COUNT(kj.id) AS total_jobs,
              COALESCE(SUM(kj.excess_loss_weight), 0) AS total_excess_loss_gm
       FROM karigars k
       LEFT JOIN karigar_jobs kj ON kj.karigar_id = k.id
       GROUP BY k.id, k.karigar_code, k.name, k.metal_outstanding_gm, k.cash_outstanding`
    ),
  ]);

  return {
    byOrnament,
    byCategory,
    bySalesperson,
    customerProfitability,
    purchaseBySupplier,
    expensesByCategory,
    repairSummary,
    karigarSummary,
  };
}

export async function getSchemesAndNonStockReport({ branchId, customerId, dateFrom, dateTo, month, year }) {
  const tConds = ['1=1'];
  const tParams = [];
  if (branchId) {
    tConds.push('t.branch_id = ?');
    tParams.push(branchId);
  }
  if (customerId) {
    tConds.push('t.customer_id = ?');
    tParams.push(customerId);
  }
  if (dateFrom) {
    tConds.push('t.txn_date >= ?');
    tParams.push(dateFrom);
  }
  if (dateTo) {
    tConds.push('t.txn_date <= ?');
    tParams.push(dateTo);
  }
  if (month) {
    tConds.push('t.deposit_month = ?');
    tParams.push(month);
  }
  if (year) {
    tConds.push('t.deposit_year = ?');
    tParams.push(year);
  }
  const tWhere = tConds.join(' AND ');

  const accConds = ['1=1'];
  const accParams = [];
  if (branchId) {
    accConds.push('a.branch_id = ?');
    accParams.push(branchId);
  }
  if (customerId) {
    accConds.push('a.customer_id = ?');
    accParams.push(customerId);
  }

  const nsConds = ['sii.is_non_stock = 1', "si.status != 'Cancelled'"];
  const nsParams = [];
  if (branchId) {
    nsConds.push('si.branch_id = ?');
    nsParams.push(branchId);
  }
  if (customerId) {
    nsConds.push('si.customer_id = ?');
    nsParams.push(customerId);
  }
  if (dateFrom) {
    nsConds.push('si.invoice_date >= ?');
    nsParams.push(dateFrom);
  }
  if (dateTo) {
    nsConds.push('si.invoice_date <= ?');
    nsParams.push(dateTo);
  }
  if (month && year) {
    const ym = `${year}-${String(month).padStart(2, '0')}`;
    nsConds.push("DATE_FORMAT(si.invoice_date, '%Y-%m') = ?");
    nsParams.push(ym);
  } else if (year) {
    nsConds.push('YEAR(si.invoice_date) = ?');
    nsParams.push(Number(year));
  }

  const mtoConds = ['1=1'];
  const mtoParams = [];
  if (branchId) {
    mtoConds.push('nso.branch_id = ?');
    mtoParams.push(branchId);
  }
  if (customerId) {
    mtoConds.push('nso.customer_id = ?');
    mtoParams.push(customerId);
  }
  if (dateFrom) {
    mtoConds.push('si.invoice_date >= ?');
    mtoParams.push(dateFrom);
  }
  if (dateTo) {
    mtoConds.push('si.invoice_date <= ?');
    mtoParams.push(dateTo);
  }

  const [monthlyCustomerDeposits, customerWiseSavingBalances, nonStockItemSales, madeToOrderByStatus] = await Promise.all([
    query(
      `SELECT t.deposit_year, t.deposit_month,
              COUNT(CASE WHEN t.txn_type = 'Deposit' THEN 1 END) AS deposit_count,
              COALESCE(SUM(CASE WHEN t.txn_type = 'Deposit' THEN t.amount ELSE 0 END), 0) AS collected_amount,
              COALESCE(SUM(CASE WHEN t.txn_type = 'Adjustment' THEN t.amount ELSE 0 END), 0) AS adjusted_amount,
              COALESCE(SUM(CASE WHEN t.txn_type = 'Reversal' AND t.invoice_id IS NOT NULL THEN t.amount ELSE 0 END), 0) AS invoice_reversed_amount,
              COALESCE(SUM(CASE WHEN t.txn_type = 'Reversal' AND t.invoice_id IS NULL THEN t.amount ELSE 0 END), 0) AS manual_reversed_amount
       FROM customer_saving_transactions t
       WHERE ${tWhere}
       GROUP BY t.deposit_year, t.deposit_month
       ORDER BY t.deposit_year DESC, t.deposit_month DESC`,
      tParams
    ),
    query(
      `SELECT c.id AS customer_id, c.customer_code, c.full_name AS customer_name, c.mobile AS customer_mobile,
              COUNT(a.id) AS account_count,
              COALESCE(SUM(a.total_deposited), 0) AS total_deposited,
              COALESCE(SUM(a.total_adjusted), 0) AS total_adjusted,
              COALESCE(SUM(a.total_reversed), 0) AS total_reversed,
              COALESCE(SUM(a.available_balance), 0) AS available_balance
       FROM customer_saving_accounts a
       JOIN customers c ON c.id = a.customer_id
       WHERE ${accConds.join(' AND ')}
       GROUP BY c.id, c.customer_code, c.full_name, c.mobile
       ORDER BY available_balance DESC, total_deposited DESC`,
      accParams
    ),
    query(
      `SELECT sii.id, sii.invoice_id, si.invoice_no, si.invoice_date, si.status AS invoice_status,
              c.full_name AS customer_name, b.name AS branch_name,
              sii.ornament_name AS item_name, COALESCE(sii.category_name, 'Custom') AS category_name,
              sii.hsn_code, sii.metal_name, sii.purity_name, sii.size,
              sii.gross_weight, sii.stone_weight, sii.net_weight, sii.quantity,
              sii.locked_rate_per_gm, sii.metal_value,
              COALESCE(NULLIF(nso.metal_amount, 0), sii.metal_value, 0) AS metal_amount,
              sii.making_per_gm, sii.making_charge, sii.hallmark_charge, sii.stone_value, sii.other_charges,
              sii.discount_amount, sii.taxable_value, sii.gst_rate, sii.gst_amount, sii.line_total,
              sii.order_status, sii.remarks, sii.stock_deducted
       FROM sales_invoice_items sii
       JOIN sales_invoices si ON si.id = sii.invoice_id
       JOIN customers c ON c.id = si.customer_id
       JOIN branches b ON b.id = si.branch_id
       LEFT JOIN non_stock_orders nso ON nso.invoice_item_id = sii.id
       WHERE ${nsConds.join(' AND ')}
       ORDER BY si.id DESC, sii.id DESC`,
      nsParams
    ),
    query(
      `SELECT nso.status, COUNT(*) AS order_count, COALESCE(SUM(nso.final_amount), 0) AS total_amount
       FROM non_stock_orders nso
       JOIN sales_invoices si ON si.id = nso.invoice_id
       WHERE ${mtoConds.join(' AND ')}
       GROUP BY nso.status`,
      mtoParams
    ),
  ]);

  const totalCollected = round2(customerWiseSavingBalances.reduce((s, r) => s + Number(r.total_deposited || 0), 0));
  const totalAdjusted = round2(customerWiseSavingBalances.reduce((s, r) => s + Number(r.total_adjusted || 0), 0));
  const totalReversed = round2(customerWiseSavingBalances.reduce((s, r) => s + Number(r.total_reversed || 0), 0));
  const outstandingSavingBalances = round2(customerWiseSavingBalances.reduce((s, r) => s + Number(r.available_balance || 0), 0));

  return {
    summary: {
      totalCollected,
      totalAdjusted,
      totalReversed,
      outstandingSavingBalances,
      nonStockSalesTotal: round2(nonStockItemSales.reduce((s, r) => s + Number(r.line_total || 0), 0)),
      nonStockItemsCount: nonStockItemSales.length,
    },
    monthlyCustomerDeposits,
    customerWiseSavingBalances,
    nonStockItemSales,
    madeToOrderByStatus,
  };
}

export async function listApprovals() {
  return query(
    `SELECT ar.*, b.name AS branch_name
     FROM approval_requests ar
     LEFT JOIN branches b ON b.id = ar.branch_id
     ORDER BY CASE WHEN ar.status = 'Pending' THEN 0 ELSE 1 END, ar.id DESC`
  );
}

export async function decideApproval(id, { decision, reason }, user) {
  const reqRow = await queryOne('SELECT * FROM approval_requests WHERE id = ?', [id]);
  if (!reqRow) return null;

  await withTransaction(async (conn) => {
    await execute(
      `UPDATE approval_requests SET status = ?, approved_by = ?, decision_reason = ?, decided_at = NOW() WHERE id = ?`,
      [decision, user?.fullName || 'Manager', reason || '', id],
      conn
    );

    if (reqRow.reference_type === 'StockAudit') {
      await execute(
        `UPDATE stock_audits SET status = ?, approved_by = ? WHERE id = ?`,
        [decision === 'Approved' ? 'Approved' : 'Rejected', user?.fullName || 'Manager', reqRow.reference_id],
        conn
      );
    }

    await logAudit(
      {
        userId: user?.id,
        userName: user?.fullName || 'Manager',
        module: 'Approvals',
        action: `APPROVAL_${decision.toUpperCase()}`,
        referenceType: reqRow.reference_type,
        referenceId: reqRow.reference_id,
        newValue: { decision, reason },
      },
      conn
    );
  });

  return queryOne('SELECT * FROM approval_requests WHERE id = ?', [id]);
}

export async function listAuditLogs(moduleFilter) {
  return query(
    `SELECT * FROM audit_logs
     ${moduleFilter ? 'WHERE module = ?' : ''}
     ORDER BY id DESC
     LIMIT 120`,
    moduleFilter ? [moduleFilter] : []
  );
}

export async function listNotifications() {
  const [notifications, unreadRow] = await Promise.all([
    query('SELECT * FROM notifications ORDER BY is_read ASC, id DESC LIMIT 50'),
    queryOne('SELECT COUNT(*) AS cnt FROM notifications WHERE is_read = 0'),
  ]);
  return { notifications, unreadCount: Number(unreadRow?.cnt || 0) };
}

export async function markNotificationRead(id) {
  await execute('UPDATE notifications SET is_read = 1 WHERE id = ?', [id]);
}

export async function markAllNotificationsRead() {
  await execute('UPDATE notifications SET is_read = 1');
}

export async function smartSearch(raw) {
  const lower = raw.toLowerCase();
  const underMatch = lower.match(/under\s*(?:₹|rs\.?)?\s*(\d+(?:\.\d+)?)\s*(lakh|k)?/);
  const aboveMatch = lower.match(/above\s*(?:₹|rs\.?)?\s*(\d+(?:\.\d+)?)\s*(lakh|k)?/);
  const parsePrice = (m) => {
    if (!m) return null;
    const base = Number(m[1]);
    if (m[2] === 'lakh') return base * 100000;
    if (m[2] === 'k') return base * 1000;
    return base;
  };
  const maxPrice = parsePrice(underMatch);
  const minPrice = parsePrice(aboveMatch);
  const purityMatch = lower.match(/\b(24k|22k|18k|14k|925|999)\b/);
  const wantsUnsold = lower.includes('unsold') || lower.includes('available');
  const wantsOverdue = lower.includes('overdue') || lower.includes('owes');

  const ornConds = ['1=1'];
  const ornParams = [];
  if (maxPrice !== null) {
    ornConds.push('o.selling_price <= ?');
    ornParams.push(maxPrice);
  }
  if (minPrice !== null) {
    ornConds.push('o.selling_price >= ?');
    ornParams.push(minPrice);
  }
  if (purityMatch) {
    ornConds.push('LOWER(p.code) LIKE ?');
    ornParams.push(`%${purityMatch[1]}%`);
  }
  if (wantsUnsold) {
    ornConds.push("o.status = 'Available'");
  }
  if (maxPrice === null && minPrice === null && !purityMatch && !wantsUnsold) {
    const like = `%${raw}%`;
    ornConds.push('(o.name LIKE ? OR o.ornament_code LIKE ? OR o.barcode LIKE ? OR o.huid LIKE ? OR o.sku LIKE ? OR c.name LIKE ?)');
    ornParams.push(like, like, like, like, like, like);
  } else {
    for (const kw of ['ring', 'necklace', 'choker', 'bangle', 'kada', 'earring', 'jhumka', 'bridal', 'gold', 'silver', 'diamond']) {
      if (lower.includes(kw)) {
        ornConds.push('(LOWER(o.name) LIKE ? OR LOWER(c.name) LIKE ? OR LOWER(m.name) LIKE ? OR LOWER(o.occasion) LIKE ?)');
        ornParams.push(`%${kw}%`, `%${kw}%`, `%${kw}%`, `%${kw}%`);
        break;
      }
    }
  }

  const like = `%${raw}%`;
  const [ornaments, customers, invoices, repairs] = await Promise.all([
    query(
      `SELECT o.id, o.ornament_code, o.name, o.huid, o.net_weight, o.selling_price, o.status,
              p.code AS purity_code, m.name AS metal_name, c.name AS category_name
       FROM ornaments o
       JOIN purities p ON p.id = o.purity_id
       JOIN metals m ON m.id = o.metal_id
       JOIN categories c ON c.id = o.category_id
       WHERE ${ornConds.join(' AND ')}
       LIMIT 10`,
      ornParams
    ),
    wantsOverdue
      ? query('SELECT id, customer_code, full_name, mobile, outstanding_balance FROM customers WHERE outstanding_balance > 0 ORDER BY outstanding_balance DESC LIMIT 8')
      : query('SELECT id, customer_code, full_name, mobile, outstanding_balance FROM customers WHERE full_name LIKE ? OR mobile LIKE ? OR customer_code LIKE ? LIMIT 8', [like, like, like]),
    query(
      `SELECT si.id, si.invoice_no, si.invoice_date, si.total_amount, si.balance_amount, c.full_name AS customer_name
       FROM sales_invoices si
       JOIN customers c ON c.id = si.customer_id
       WHERE si.invoice_no LIKE ? OR c.full_name LIKE ?
       LIMIT 8`,
      [like, like]
    ),
    query(
      `SELECT r.id, r.repair_no, r.ornament_name, r.status, c.full_name AS customer_name
       FROM repairs r
       JOIN customers c ON c.id = r.customer_id
       WHERE r.repair_no LIKE ? OR r.ornament_name LIKE ?
       LIMIT 6`,
      [like, like]
    ),
  ]);

  return {
    parsedIntent: { maxPrice, minPrice, purity: purityMatch?.[1] || null, wantsUnsold, wantsOverdue },
    ornaments,
    customers,
    invoices,
    repairs,
  };
}

export async function getAiSnapshotData() {
  const [salesTotal, profitTotal, topCategories, receivables, branchPerf, rates] = await Promise.all([
    queryOne(`SELECT COALESCE(SUM(total_amount), 0) AS total, COUNT(*) AS bills FROM sales_invoices WHERE status != 'Cancelled'`),
    queryOne(`SELECT COALESCE(SUM(sii.gross_profit), 0) AS profit FROM sales_invoice_items sii JOIN sales_invoices si ON si.id = sii.invoice_id WHERE si.status != 'Cancelled'`),
    query(
      `SELECT COALESCE(c.name, sii.category_name, 'Custom / Made to Order') AS name, COALESCE(SUM(sii.line_total), 0) AS revenue
       FROM sales_invoice_items sii
       LEFT JOIN ornaments o ON o.id = sii.ornament_id
       LEFT JOIN categories c ON c.id = o.category_id
       GROUP BY COALESCE(c.name, sii.category_name, 'Custom / Made to Order')
       ORDER BY revenue DESC LIMIT 5`
    ),
    query(`SELECT full_name, outstanding_balance FROM customers WHERE outstanding_balance > 0 ORDER BY outstanding_balance DESC LIMIT 5`),
    query(
      `SELECT b.name, COALESCE(SUM(si.total_amount), 0) AS sales
       FROM branches b
       LEFT JOIN sales_invoices si ON si.branch_id = b.id AND si.status != 'Cancelled'
       GROUP BY b.id, b.name`
    ),
  ]);

  return { salesTotal, profitTotal, topCategories, receivables, branchPerf };
}
