import crypto from 'crypto';
import {
  ensureSchemaReadyIfPending,
  ensureVaultTablesReady,
  execute,
  query,
  queryOne,
  withTransaction,
} from '../config/database.js';
import { logAudit, postJournalEntry } from '../services/accountingService.js';

async function withOrderSchemaRecovery(fn) {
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
import { maskPan } from '../utils/customerPrivacy.js';
import { round2 } from '../utils/math.js';

export const VALID_PAYMENT_MODES = ['Cash', 'UPI', 'Card', 'Bank Transfer', 'Bank', 'NEFT', 'RTGS', 'Cheque', 'Other'];

const buildAccountNo = (seq) => `SAV-2026-${String(seq).padStart(4, '0')}`;
const buildTxnNo = (seq) => `STX-2026-${String(seq).padStart(5, '0')}`;
const buildReceiptNo = (seq) => `RCP-SAV-${String(seq).padStart(4, '0')}`;

export async function getReceiptPayload(receiptNo) {
  const txn = await queryOne(
    `SELECT t.*, a.account_no, a.scheme_name, a.target_monthly_amount, a.start_date,
            a.total_deposited, a.total_adjusted, a.total_reversed, a.available_balance,
            c.full_name AS customer_name, c.customer_code, c.mobile AS customer_mobile,
            c.email AS customer_email, c.address AS customer_address, c.city AS customer_city,
            b.name AS branch_name, b.city AS branch_city, b.phone AS branch_phone
     FROM customer_saving_transactions t
     JOIN customer_saving_accounts a ON a.id = t.account_id
     JOIN customers c ON c.id = t.customer_id
     JOIN branches b ON b.id = t.branch_id
     WHERE t.receipt_no = ? OR t.txn_no = ?`,
    [receiptNo, receiptNo]
  );
  if (!txn) return null;
  const company = await queryOne('SELECT * FROM companies LIMIT 1');
  return {
    company,
    transaction: txn,
    account: {
      id: txn.account_id,
      account_no: txn.account_no,
      scheme_name: txn.scheme_name,
      target_monthly_amount: txn.target_monthly_amount,
      start_date: txn.start_date,
      total_deposited: txn.total_deposited,
      total_adjusted: txn.total_adjusted,
      total_reversed: txn.total_reversed,
      available_balance: txn.available_balance,
    },
    customer: {
      id: txn.customer_id,
      customer_code: txn.customer_code,
      full_name: txn.customer_name,
      mobile: txn.customer_mobile,
      email: txn.customer_email,
      address: txn.customer_address,
      city: txn.customer_city,
    },
  };
}

export async function listAccounts(filters = {}) {
  const conds = ['1=1'];
  const params = [];
  if (filters.customerId) {
    conds.push('a.customer_id = ?');
    params.push(Number(filters.customerId));
  }
  if (filters.branchId) {
    conds.push('a.branch_id = ?');
    params.push(Number(filters.branchId));
  }
  if (filters.status) {
    conds.push('a.status = ?');
    params.push(String(filters.status));
  }
  if (filters.search) {
    const q = `%${String(filters.search).trim()}%`;
    conds.push('(a.account_no LIKE ? OR a.scheme_name LIKE ? OR c.full_name LIKE ? OR c.mobile LIKE ?)');
    params.push(q, q, q, q);
  }
  return query(
    `SELECT a.*, c.full_name AS customer_name, c.customer_code, c.mobile AS customer_mobile, c.city AS customer_city,
            b.name AS branch_name,
            (SELECT COUNT(*) FROM customer_saving_transactions t WHERE t.account_id = a.id AND t.txn_type = 'Deposit') AS deposit_count,
            (SELECT MAX(t.txn_date) FROM customer_saving_transactions t WHERE t.account_id = a.id AND t.txn_type = 'Deposit') AS last_deposit_date
     FROM customer_saving_accounts a
     JOIN customers c ON c.id = a.customer_id
     JOIN branches b ON b.id = a.branch_id
     WHERE ${conds.join(' AND ')}
     ORDER BY a.id DESC`,
    params
  );
}

export async function createSavingAccount(payload, user, ipAddress) {
  const {
    customerId,
    newCustomer,
    branchId,
    schemeName = 'Monthly Jewellery Saving Plan',
    targetMonthlyAmount = 0,
    durationMonths = 11,
    startDate,
    notes,
  } = payload;

  const targetAmt = round2(Number(targetMonthlyAmount || 0));
  const durMonths = Math.max(1, Math.min(120, Number(durationMonths || 11)));

  const newAccId = await withTransaction(async (conn) => {
    const bId = Number(branchId || user?.branchId || 1);
    let resolvedCustId = customerId ? Number(customerId) : 0;

    if (!resolvedCustId && newCustomer) {
      const cleanMobile = String(newCustomer.mobile).trim();
      const dup = await queryOne('SELECT id FROM customers WHERE mobile = ?', [cleanMobile], conn);
      if (dup) {
        resolvedCustId = Number(dup.id);
      } else {
        const seqRow = await queryOne('SELECT COALESCE(MAX(id), 0) + 1 AS nxt FROM customers', [], conn);
        const custCode = `CUST-${String(Number(seqRow?.nxt || 1)).padStart(4, '0')}`;
        const cInfo = await execute(
          `INSERT INTO customers (customer_code, full_name, mobile, email, address, city, state, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            custCode,
            String(newCustomer.fullName).trim(),
            cleanMobile,
            newCustomer.email ? String(newCustomer.email).trim() : null,
            newCustomer.address ? String(newCustomer.address).trim() : null,
            newCustomer.city ? String(newCustomer.city).trim() : 'Jamnagar',
            newCustomer.state ? String(newCustomer.state).trim() : 'Gujarat',
            'Created via Saving Scheme Desk',
          ],
          conn
        );
        resolvedCustId = Number(cInfo.insertId);
      }
    }

    const cust = await queryOne('SELECT id, full_name FROM customers WHERE id = ?', [resolvedCustId], conn);
    if (!cust) throw new Error('Customer not found');

    const accSeqRow = await queryOne('SELECT COALESCE(MAX(id), 0) + 1 AS nxt FROM customer_saving_accounts', [], conn);
    let accSeq = Number(accSeqRow?.nxt || 1);
    let accountNo = buildAccountNo(accSeq);
    while (await queryOne('SELECT 1 AS found FROM customer_saving_accounts WHERE account_no = ?', [accountNo], conn)) {
      accSeq += 1;
      accountNo = buildAccountNo(accSeq);
    }

    const today = startDate ? String(startDate).slice(0, 10) : new Date().toISOString().slice(0, 10);
    const actor = user?.fullName || 'Staff';

    const info = await execute(
      `INSERT INTO customer_saving_accounts (
         account_no, customer_id, branch_id, scheme_name, target_monthly_amount, duration_months,
         start_date, total_deposited, total_adjusted, total_reversed, available_balance, status, notes, created_by
       ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 0, 'Active', ?, ?)`,
      [accountNo, cust.id, bId, String(schemeName).trim(), targetAmt, durMonths, today, notes ? String(notes).trim() : null, actor],
      conn
    );

    await logAudit(
      {
        userId: user?.id,
        userName: actor,
        module: 'CustomerSavings',
        action: 'CREATE_SAVING_ACCOUNT',
        referenceType: 'CustomerSavingAccount',
        referenceId: accountNo,
        newValue: { accountNo, customerId: cust.id, schemeName, targetMonthlyAmount: targetAmt },
        ipAddress,
      },
      conn
    );

    return Number(info.insertId);
  });

  return queryOne(
    `SELECT a.*, c.full_name AS customer_name, c.customer_code, c.mobile AS customer_mobile, b.name AS branch_name
     FROM customer_saving_accounts a
     JOIN customers c ON c.id = a.customer_id
     JOIN branches b ON b.id = a.branch_id
     WHERE a.id = ?`,
    [newAccId]
  );
}

export async function getSavingAccountDetail(id) {
  const account = await queryOne(
    `SELECT a.*, c.full_name AS customer_name, c.customer_code, c.mobile AS customer_mobile,
            c.email AS customer_email, c.address AS customer_address, c.city AS customer_city,
            b.name AS branch_name, b.phone AS branch_phone
     FROM customer_saving_accounts a
     JOIN customers c ON c.id = a.customer_id
     JOIN branches b ON b.id = a.branch_id
     WHERE a.id = ?`,
    [id]
  );
  if (!account) return null;

  const [company, transactions, monthSummary] = await Promise.all([
    queryOne('SELECT * FROM companies LIMIT 1'),
    query(
      `SELECT t.*, si.invoice_no,
              EXISTS(SELECT 1 FROM customer_saving_transactions r WHERE r.reversed_txn_id = t.id) AS is_reversed
       FROM customer_saving_transactions t
       LEFT JOIN sales_invoices si ON si.id = t.invoice_id
       WHERE t.account_id = ?
       ORDER BY t.id ASC`,
      [id]
    ),
    query(
      `SELECT deposit_year, deposit_month,
              COUNT(*) AS payment_count,
              COALESCE(SUM(CASE WHEN txn_type = 'Deposit' THEN amount ELSE 0 END), 0) AS deposited_amount,
              COALESCE(SUM(CASE WHEN txn_type = 'Adjustment' THEN amount ELSE 0 END), 0) AS adjusted_amount,
              COALESCE(SUM(CASE WHEN txn_type = 'Reversal' THEN amount ELSE 0 END), 0) AS reversed_amount
       FROM customer_saving_transactions
       WHERE account_id = ?
       GROUP BY deposit_year, deposit_month
       ORDER BY deposit_year ASC, deposit_month ASC`,
      [id]
    ),
  ]);

  return { company, account, transactions, monthSummary };
}

export async function findTxnByIdempotencyKey(key) {
  return queryOne('SELECT receipt_no, account_id FROM customer_saving_transactions WHERE idempotency_key = ?', [String(key)]);
}

export async function recordDeposit(accountId, payload, user, ipAddress) {
  const {
    amount,
    paymentMode = 'Cash',
    paymentDate,
    paymentTime,
    depositMonth,
    depositYear,
    referenceNo,
    remarks,
    idempotencyKey,
  } = payload;

  const cleanAmt = round2(Number(amount));
  const mode = String(paymentMode || 'Cash').trim();
  const now = new Date();
  const txnDate = paymentDate ? String(paymentDate).slice(0, 10) : now.toISOString().slice(0, 10);
  const txnTime = paymentTime ? String(paymentTime).slice(0, 12) : now.toTimeString().slice(0, 8);
  const parsedDate = new Date(`${txnDate}T00:00:00`);
  const resolvedMonth = depositMonth ? Math.min(12, Math.max(1, Number(depositMonth))) : (Number.isNaN(parsedDate.getTime()) ? now.getMonth() + 1 : parsedDate.getMonth() + 1);
  const resolvedYear = depositYear ? Math.max(2000, Number(depositYear)) : (Number.isNaN(parsedDate.getTime()) ? now.getFullYear() : parsedDate.getFullYear());

  const result = await withTransaction(async (conn) => {
    const account = await queryOne(
      `SELECT a.*, c.full_name AS customer_name
       FROM customer_saving_accounts a
       JOIN customers c ON c.id = a.customer_id
       WHERE a.id = ? FOR UPDATE`,
      [accountId],
      conn
    );
    if (!account) throw new Error('Saving account not found');
    if (account.status === 'Closed') throw new Error('Saving account is closed and cannot accept deposits');

    const balBefore = round2(Number(account.available_balance || 0));
    const balAfter = round2(balBefore + cleanAmt);

    const seqRow = await queryOne('SELECT COALESCE(MAX(id), 0) + 1 AS nxt FROM customer_saving_transactions', [], conn);
    let seq = Number(seqRow?.nxt || 1);
    let txnNo = buildTxnNo(seq);
    let receiptNo = buildReceiptNo(seq);
    while (await queryOne('SELECT 1 AS found FROM customer_saving_transactions WHERE txn_no = ? OR receipt_no = ?', [txnNo, receiptNo], conn)) {
      seq += 1;
      txnNo = buildTxnNo(seq);
      receiptNo = buildReceiptNo(seq);
    }

    const actor = user?.fullName || 'Staff';
    const cleanIdem = idempotencyKey ? String(idempotencyKey).trim() : crypto.randomUUID();

    const tInfo = await execute(
      `INSERT INTO customer_saving_transactions (
         txn_no, receipt_no, account_id, customer_id, branch_id, txn_type, txn_date, txn_time,
         deposit_month, deposit_year, amount, balance_before, balance_after, payment_mode,
         reference_no, idempotency_key, remarks, created_by
       ) VALUES (?, ?, ?, ?, ?, 'Deposit', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        txnNo,
        receiptNo,
        account.id,
        account.customer_id,
        account.branch_id,
        txnDate,
        txnTime,
        resolvedMonth,
        resolvedYear,
        cleanAmt,
        balBefore,
        balAfter,
        mode,
        referenceNo ? String(referenceNo).trim() : '',
        cleanIdem,
        remarks ? String(remarks).trim() : `Monthly saving deposit (${resolvedMonth}/${resolvedYear})`,
        actor,
      ],
      conn
    );
    const txnId = Number(tInfo.insertId);

    await execute(
      `UPDATE customer_saving_accounts
       SET total_deposited = ROUND(total_deposited + ?, 2),
           available_balance = ROUND(available_balance + ?, 2),
           updated_at = NOW()
       WHERE id = ?`,
      [cleanAmt, cleanAmt, account.id],
      conn
    );

    const debitCode = mode === 'Cash' ? '1001' : '1002';
    await postJournalEntry(
      {
        voucherNo: `JV-SAV-${txnId}`,
        voucherType: 'Receipt',
        branchId: account.branch_id,
        entryDate: txnDate,
        narration: `Customer Saving Deposit ${receiptNo} (${account.account_no}) — ${account.customer_name}`,
        referenceType: 'CustomerSavingTransaction',
        referenceId: String(txnId),
        createdBy: actor,
        lines: [
          { accountCode: debitCode, debit: cleanAmt },
          { accountCode: '2002', credit: cleanAmt, partyType: 'Customer', partyId: account.customer_id },
        ],
      },
      conn
    );

    await logAudit(
      {
        userId: user?.id,
        userName: actor,
        module: 'CustomerSavings',
        action: 'RECORD_DEPOSIT',
        referenceType: 'CustomerSavingTransaction',
        referenceId: receiptNo,
        newValue: { accountNo: account.account_no, amount: cleanAmt, mode, balanceAfter: balAfter },
        ipAddress,
      },
      conn
    );

    return { receiptNo };
  });

  const receipt = await getReceiptPayload(result.receiptNo);
  const account = await queryOne('SELECT * FROM customer_saving_accounts WHERE id = ?', [accountId]);
  return { account, transaction: receipt?.transaction, receipt };
}

export async function reverseDepositTransaction(txnId, reason, user, ipAddress) {
  const result = await withTransaction(async (conn) => {
    const orig = await queryOne(
      `SELECT t.*, a.available_balance, a.account_no, c.full_name AS customer_name
       FROM customer_saving_transactions t
       JOIN customer_saving_accounts a ON a.id = t.account_id
       JOIN customers c ON c.id = t.customer_id
       WHERE t.id = ? FOR UPDATE`,
      [txnId],
      conn
    );
    if (!orig) throw new Error('Saving transaction not found');
    if (orig.txn_type !== 'Deposit') {
      throw new Error(`Only Deposit transactions can be reversed manually (found ${orig.txn_type})`);
    }
    const alreadyReversed = await queryOne('SELECT id FROM customer_saving_transactions WHERE reversed_txn_id = ?', [orig.id], conn);
    if (alreadyReversed) {
      throw new Error(`Transaction ${orig.txn_no} has already been reversed`);
    }

    const amt = round2(Number(orig.amount));
    const balBefore = round2(Number(orig.available_balance));
    if (balBefore + 0.001 < amt) {
      throw new Error(`Cannot reverse ₹${amt}; only ₹${balBefore} available (funds already adjusted on an invoice)`);
    }

    const balAfter = round2(balBefore - amt);
    const seqRow = await queryOne('SELECT COALESCE(MAX(id), 0) + 1 AS nxt FROM customer_saving_transactions', [], conn);
    let seq = Number(seqRow?.nxt || 1);
    let revTxnNo = buildTxnNo(seq);
    while (await queryOne('SELECT 1 AS found FROM customer_saving_transactions WHERE txn_no = ?', [revTxnNo], conn)) {
      seq += 1;
      revTxnNo = buildTxnNo(seq);
    }

    const now = new Date();
    const txnDate = now.toISOString().slice(0, 10);
    const txnTime = now.toTimeString().slice(0, 8);
    const actor = user?.fullName || 'Manager';

    const info = await execute(
      `INSERT INTO customer_saving_transactions (
         txn_no, receipt_no, account_id, customer_id, branch_id, txn_type, txn_date, txn_time,
         deposit_month, deposit_year, amount, balance_before, balance_after, payment_mode,
         reversed_txn_id, remarks, created_by
       ) VALUES (?, ?, ?, ?, ?, 'Reversal', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        revTxnNo,
        `REV-${orig.receipt_no || orig.txn_no}`,
        orig.account_id,
        orig.customer_id,
        orig.branch_id,
        txnDate,
        txnTime,
        now.getMonth() + 1,
        now.getFullYear(),
        amt,
        balBefore,
        balAfter,
        orig.payment_mode || 'Cash',
        orig.id,
        `Reversal of ${orig.receipt_no || orig.txn_no}: ${String(reason)}`,
        actor,
      ],
      conn
    );
    const revId = Number(info.insertId);

    await execute(
      `UPDATE customer_saving_accounts
       SET total_reversed = ROUND(total_reversed + ?, 2),
           available_balance = ROUND(available_balance - ?, 2),
           updated_at = NOW()
       WHERE id = ?`,
      [amt, amt, orig.account_id],
      conn
    );

    const creditCode = orig.payment_mode === 'Cash' ? '1001' : '1002';
    await postJournalEntry(
      {
        voucherNo: `JV-SAV-REV-${revId}`,
        voucherType: 'Journal',
        branchId: orig.branch_id,
        entryDate: txnDate,
        narration: `Saving Deposit Reversal (${orig.receipt_no || orig.txn_no}) — ${orig.customer_name}`,
        referenceType: 'CustomerSavingTransaction',
        referenceId: String(revId),
        createdBy: actor,
        lines: [
          { accountCode: '2002', debit: amt, partyType: 'Customer', partyId: orig.customer_id },
          { accountCode: creditCode, credit: amt },
        ],
      },
      conn
    );

    await logAudit(
      {
        userId: user?.id,
        userName: actor,
        module: 'CustomerSavings',
        action: 'REVERSE_DEPOSIT',
        referenceType: 'CustomerSavingTransaction',
        referenceId: revTxnNo,
        oldValue: { reversedTxnId: orig.id, amount: amt },
        newValue: { balanceAfter: balAfter, reason },
        ipAddress,
      },
      conn
    );

    return { revId, accountId: orig.account_id };
  });

  const [account, reversalTransaction] = await Promise.all([
    queryOne('SELECT * FROM customer_saving_accounts WHERE id = ?', [result.accountId]),
    queryOne('SELECT * FROM customer_saving_transactions WHERE id = ?', [result.revId]),
  ]);
  return { account, reversalTransaction };
}

export async function getCustomerAvailableSavings(customerId) {
  const customer = await queryOne('SELECT id, customer_code, full_name, mobile, advance_balance FROM customers WHERE id = ?', [customerId]);
  if (!customer) return null;

  const accounts = await query(
    `SELECT a.*,
            (SELECT COUNT(*) FROM customer_saving_transactions t WHERE t.account_id = a.id AND t.txn_type = 'Deposit') AS deposit_count
     FROM customer_saving_accounts a
     WHERE a.customer_id = ?
     ORDER BY a.id ASC`,
    [customerId]
  );

  return {
    customer,
    totalAvailableBalance: round2(accounts.reduce((s, a) => s + Number(a.available_balance || 0), 0)),
    totalDeposited: round2(accounts.reduce((s, a) => s + Number(a.total_deposited || 0), 0)),
    totalAdjusted: round2(accounts.reduce((s, a) => s + Number(a.total_adjusted || 0), 0)),
    totalReversed: round2(accounts.reduce((s, a) => s + Number(a.total_reversed || 0), 0)),
    accounts,
  };
}

export async function getCustomerStatement(customerId, filters = {}) {
  const customer = await queryOne(
    'SELECT id, customer_code, full_name, mobile, email, address, city, state, pan, gstin, advance_balance, outstanding_balance FROM customers WHERE id = ?',
    [customerId]
  );
  if (!customer) return null;

  const accountId = filters.accountId ? Number(filters.accountId) : null;
  const dateFrom = filters.dateFrom ? String(filters.dateFrom) : null;
  const dateTo = filters.dateTo ? String(filters.dateTo) : null;
  const month = filters.month ? Number(filters.month) : null;
  const year = filters.year ? Number(filters.year) : null;

  const [company, accounts, allTxns] = await Promise.all([
    queryOne('SELECT * FROM companies LIMIT 1'),
    query(
      `SELECT a.*, b.name AS branch_name
       FROM customer_saving_accounts a
       JOIN branches b ON b.id = a.branch_id
       WHERE a.customer_id = ? ${accountId ? 'AND a.id = ?' : ''}
       ORDER BY a.id ASC`,
      accountId ? [customerId, accountId] : [customerId]
    ),
    query(
      `SELECT t.*, a.account_no, a.scheme_name, si.invoice_no, orig.txn_type AS reversed_txn_type
       FROM customer_saving_transactions t
       JOIN customer_saving_accounts a ON a.id = t.account_id
       LEFT JOIN sales_invoices si ON si.id = t.invoice_id
       LEFT JOIN customer_saving_transactions orig ON orig.id = t.reversed_txn_id
       WHERE t.customer_id = ? ${accountId ? 'AND t.account_id = ?' : ''}
       ORDER BY t.txn_date ASC, t.id ASC`,
      accountId ? [customerId, accountId] : [customerId]
    ),
  ]);

  const matchesFilter = (t) => {
    if (dateFrom && String(t.txn_date) < dateFrom) return false;
    if (dateTo && String(t.txn_date) > dateTo) return false;
    if (month && Number(t.deposit_month) !== month) return false;
    if (year && Number(t.deposit_year) !== year) return false;
    return true;
  };
  const isCreditTxn = (t) =>
    t.txn_type === 'Deposit' || (t.txn_type === 'Reversal' && (Boolean(t.invoice_id) || t.reversed_txn_type === 'Adjustment'));

  let openingBalance = 0;
  let running = 0;
  let startedWindow = false;
  const filteredTransactions = [];

  for (const t of allTxns) {
    const signed = isCreditTxn(t) ? Number(t.amount || 0) : -Number(t.amount || 0);
    if (!startedWindow && !matchesFilter(t)) {
      const beforeDateWindow = dateFrom && String(t.txn_date) < dateFrom;
      const beforeYearMonth =
        year &&
        (Number(t.deposit_year) < year || (Number(t.deposit_year) === year && month && Number(t.deposit_month) < month));
      if (beforeDateWindow || beforeYearMonth) {
        openingBalance = round2(openingBalance + signed);
        running = openingBalance;
      }
      continue;
    }
    if (matchesFilter(t)) {
      if (!startedWindow) {
        startedWindow = true;
        running = openingBalance;
      }
      running = round2(running + signed);
      filteredTransactions.push({ ...t, signed_amount: round2(signed), statement_running_balance: running });
    }
  }

  let periodDeposited = 0;
  let periodAdjusted = 0;
  let periodReversed = 0;
  const monthMap = new Map();

  for (const t of filteredTransactions) {
    const amt = Number(t.amount || 0);
    const key = `${t.deposit_year}-${String(t.deposit_month).padStart(2, '0')}`;
    if (!monthMap.has(key)) {
      monthMap.set(key, { year: Number(t.deposit_year), month: Number(t.deposit_month), deposited: 0, adjusted: 0, reversed: 0, count: 0 });
    }
    const bucket = monthMap.get(key);
    bucket.count += 1;
    if (t.txn_type === 'Deposit') {
      periodDeposited = round2(periodDeposited + amt);
      bucket.deposited = round2(bucket.deposited + amt);
    } else if (t.txn_type === 'Adjustment') {
      periodAdjusted = round2(periodAdjusted + amt);
      bucket.adjusted = round2(bucket.adjusted + amt);
    } else if (t.txn_type === 'Reversal') {
      if (t.invoice_id || t.reversed_txn_type === 'Adjustment') {
        periodAdjusted = round2(Math.max(0, periodAdjusted - amt));
        bucket.adjusted = round2(Math.max(0, bucket.adjusted - amt));
      } else {
        periodReversed = round2(periodReversed + amt);
        bucket.reversed = round2(bucket.reversed + amt);
      }
    }
  }

  return {
    company,
    customer,
    accounts,
    filters: { accountId, dateFrom, dateTo, month, year },
    openingBalance,
    closingBalance: filteredTransactions.length > 0 ? running : openingBalance,
    periodSummary: { deposited: periodDeposited, adjusted: periodAdjusted, reversed: periodReversed },
    overallSummary: {
      totalDeposited: round2(accounts.reduce((s, a) => s + Number(a.total_deposited || 0), 0)),
      totalAdjusted: round2(accounts.reduce((s, a) => s + Number(a.total_adjusted || 0), 0)),
      totalReversed: round2(accounts.reduce((s, a) => s + Number(a.total_reversed || 0), 0)),
      currentAvailableBalance: round2(accounts.reduce((s, a) => s + Number(a.available_balance || 0), 0)),
    },
    monthWiseSummary: Array.from(monthMap.values()).sort((a, b) => a.year - b.year || a.month - b.month),
    transactions: filteredTransactions,
  };
}

export const VALID_ORDER_STATUSES = ['Pending', 'Confirmed', 'In Production', 'Ready', 'Delivered', 'Cancelled'];
const round3 = (val) => Math.round((Number(val || 0) + Number.EPSILON) * 1000) / 1000;
const buildOrderNo = (seq) => `JWO-2026-${String(seq).padStart(4, '0')}`;

async function nextUniqueOrderNo(conn) {
  const row = await queryOne('SELECT COALESCE(MAX(id), 0) + 1 AS nxt FROM customer_jewellery_orders', [], conn);
  let seq = Number(row?.nxt || 1);
  let code = buildOrderNo(seq);
  while (await queryOne('SELECT 1 AS found FROM customer_jewellery_orders WHERE order_no = ?', [code], conn)) {
    seq += 1;
    code = buildOrderNo(seq);
  }
  return code;
}

async function nextUniqueSavingTxnNo(conn) {
  const row = await queryOne('SELECT COALESCE(MAX(id), 0) + 1 AS nxt FROM customer_saving_transactions', [], conn);
  let seq = Number(row?.nxt || 1);
  let code = buildTxnNo(seq);
  while (await queryOne('SELECT 1 AS found FROM customer_saving_transactions WHERE txn_no = ?', [code], conn)) {
    seq += 1;
    code = buildTxnNo(seq);
  }
  return code;
}

async function nextUniqueExchangeNo(conn) {
  const seqRow = await queryOne(
    "SELECT prefix, next_number, padding FROM numbering_sequences WHERE module_code = 'OLD_GOLD' LIMIT 1",
    [],
    conn
  );
  const maxIdRow = await queryOne('SELECT COALESCE(MAX(id), 0) + 1 AS nxt FROM old_gold_exchanges', [], conn);
  const prefix = seqRow?.prefix || 'OGE-2026-';
  const padding = Math.max(1, Math.min(8, Number(seqRow?.padding || 3)));
  let seq = Math.max(1, Number(seqRow?.next_number || maxIdRow?.nxt || 1));
  let code = `${prefix}${String(seq).padStart(padding, '0')}`;
  while (
    (await queryOne('SELECT 1 AS found FROM old_gold_exchanges WHERE exchange_no = ?', [code], conn)) ||
    (await queryOne('SELECT 1 AS found FROM customer_order_old_gold WHERE exchange_no = ?', [code], conn))
  ) {
    seq += 1;
    code = `${prefix}${String(seq).padStart(padding, '0')}`;
  }
  await execute("UPDATE numbering_sequences SET next_number = ?, updated_at = NOW() WHERE module_code = 'OLD_GOLD'", [seq + 1], conn);
  return code;
}

async function nextUniqueVoucherNo(prefix, conn) {
  const row = await queryOne('SELECT COALESCE(MAX(id), 0) + 1 AS nxt FROM payments', [], conn);
  let seq = Number(row?.nxt || 1);
  let code = `${prefix}-${String(seq).padStart(5, '0')}`;
  while (
    (await queryOne('SELECT 1 AS found FROM payments WHERE voucher_no = ?', [code], conn)) ||
    (await queryOne('SELECT 1 AS found FROM customer_order_payments WHERE voucher_no = ?', [code], conn))
  ) {
    seq += 1;
    code = `${prefix}-${String(seq).padStart(5, '0')}`;
  }
  return code;
}

async function recalculateOrderTotals(orderId, conn) {
  const order = await queryOne('SELECT id, total_amount FROM customer_jewellery_orders WHERE id = ?', [orderId], conn);
  if (!order) return;
  const ogRow = await queryOne(
    'SELECT COALESCE(SUM(final_exchange_amount), 0) AS s FROM customer_order_old_gold WHERE order_id = ?',
    [orderId],
    conn
  );
  const advRow = await queryOne(
    "SELECT COALESCE(SUM(amount), 0) AS s FROM customer_order_payments WHERE order_id = ? AND payment_source = 'Advance'",
    [orderId],
    conn
  );
  const savRow = await queryOne(
    "SELECT COALESCE(SUM(amount), 0) AS s FROM customer_order_payments WHERE order_id = ? AND payment_source = 'Savings'",
    [orderId],
    conn
  );
  const oldGoldAdj = round2(Number(ogRow?.s || 0));
  const advancePaid = round2(Number(advRow?.s || 0));
  const savingAdj = round2(Number(savRow?.s || 0));
  const remaining = round2(Math.max(0, Number(order.total_amount || 0) - oldGoldAdj - savingAdj - advancePaid));

  await execute(
    `UPDATE customer_jewellery_orders
     SET old_gold_adjusted = ?, saving_adjusted = ?, advance_paid = ?, remaining_balance = ?, updated_at = NOW()
     WHERE id = ?`,
    [oldGoldAdj, savingAdj, advancePaid, remaining, orderId],
    conn
  );
}

async function insertOldGoldForOrder({ order, body, actor, userId, ipAddress, conn }) {
  const metalType = String(body.metalType || body.metal_type || 'Gold').trim() || 'Gold';
  const purityLabel = String(body.purityLabel || body.purity_label || '22K').trim() || '22K';
  const purityPercent = Number(body.purityPercent ?? body.purity_percent ?? 91.6);
  const grossWeight = Number(body.grossWeight ?? body.gross_weight ?? 0);
  const stoneDeductionWt = Number(body.stoneDeductionWt ?? body.stone_deduction_wt ?? body.stoneWeight ?? 0);
  const applicableRate = Number(body.applicableRate ?? body.applicable_rate ?? body.purchaseRate ?? 0);
  const meltingLossPercent = Number(body.meltingLossPercent ?? body.melting_loss_percent ?? 0);
  const testingDeduction = Number(body.testingDeduction ?? body.testing_deduction ?? body.deductionAmount ?? 0);
  const notes = body.notes ? String(body.notes).trim() : null;

  if (!Number.isFinite(grossWeight) || grossWeight <= 0) throw new Error('Old gold gross weight must be a positive number');
  if (!Number.isFinite(stoneDeductionWt) || stoneDeductionWt < 0 || stoneDeductionWt > grossWeight) {
    throw new Error('Stone deduction weight must be between 0 and gross weight');
  }
  if (!Number.isFinite(purityPercent) || purityPercent <= 0 || purityPercent > 100) {
    throw new Error('Purity percentage must be between 0 and 100');
  }
  if (!Number.isFinite(applicableRate) || applicableRate <= 0) {
    throw new Error('Applicable exchange rate per gram must be a positive number');
  }
  if (!Number.isFinite(meltingLossPercent) || meltingLossPercent < 0 || meltingLossPercent > 50) {
    throw new Error('Melting loss percentage must be between 0 and 50');
  }
  if (!Number.isFinite(testingDeduction) || testingDeduction < 0) {
    throw new Error('Testing/other deduction must be a non-negative number');
  }

  const netWeight = round3(
    body.netWeight !== undefined && body.netWeight !== '' && Number.isFinite(Number(body.netWeight))
      ? Math.min(grossWeight, Math.max(0, Number(body.netWeight)))
      : Math.max(0, grossWeight - stoneDeductionWt)
  );
  if (netWeight <= 0) throw new Error('Net weight after stone deduction must be greater than 0');

  const fineGoldGm = round3(netWeight * (purityPercent / 100) * (1 - meltingLossPercent / 100));
  const grossValue = round2(netWeight * applicableRate);
  const meltingDeduction = round2(grossValue * (meltingLossPercent / 100));
  const computedFinal = round2(Math.max(0, grossValue - meltingDeduction - testingDeduction));
  const finalExchangeAmount =
    body.finalExchangeAmount !== undefined &&
    body.finalExchangeAmount !== '' &&
    Number.isFinite(Number(body.finalExchangeAmount)) &&
    Number(body.finalExchangeAmount) >= 0
      ? round2(Number(body.finalExchangeAmount))
      : computedFinal;
  if (finalExchangeAmount <= 0) throw new Error('Final old gold exchange amount must be greater than 0');

  const exchangeNo = await nextUniqueExchangeNo(conn);
  const itemDescription = body.itemDescription || `${metalType} ${purityLabel} Old Exchange for Order ${order.order_no}`;
  const today = new Date().toISOString().slice(0, 10);

  const ogInfo = await execute(
    `INSERT INTO old_gold_exchanges (
       exchange_no, branch_id, customer_id, invoice_id, item_description, metal_type, gross_weight, stone_weight, net_weight,
       purity_label, purity_percent, melting_loss_percent, fine_gold_gm, purchase_rate, deduction_amount, testing_deduction, final_value,
       status, approved_by, notes
     ) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Adjusted', ?, ?)`,
    [
      exchangeNo,
      order.branch_id,
      order.customer_id,
      String(itemDescription).trim(),
      metalType,
      round3(grossWeight),
      round3(stoneDeductionWt),
      netWeight,
      purityLabel,
      round2(purityPercent),
      round2(meltingLossPercent),
      fineGoldGm,
      round2(applicableRate),
      round2(meltingDeduction + testingDeduction),
      round2(testingDeduction),
      finalExchangeAmount,
      actor,
      notes || `Linked to Jewellery Order ${order.order_no}`,
    ],
    conn
  );
  const oldGoldExchangeId = Number(ogInfo.insertId);

  const coogInfo = await execute(
    `INSERT INTO customer_order_old_gold (
       order_id, old_gold_exchange_id, customer_id, branch_id, exchange_no, item_description, metal_type, purity_label, purity_percent,
       gross_weight, stone_deduction_wt, net_weight, applicable_rate, gross_value, melting_loss_percent, fine_gold_gm,
       testing_deduction, final_exchange_amount, notes, created_by
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      order.id,
      oldGoldExchangeId,
      order.customer_id,
      order.branch_id,
      exchangeNo,
      String(itemDescription).trim(),
      metalType,
      purityLabel,
      round2(purityPercent),
      round3(grossWeight),
      round3(stoneDeductionWt),
      netWeight,
      round2(applicableRate),
      grossValue,
      round2(meltingLossPercent),
      fineGoldGm,
      round2(testingDeduction),
      finalExchangeAmount,
      notes,
      actor,
    ],
    conn
  );

  const invAccCode = metalType.toLowerCase().includes('silver') ? '1004' : '1003';
  await postJournalEntry(
    {
      voucherNo: `JV-OGE-ORD-${oldGoldExchangeId}`,
      voucherType: 'Journal',
      branchId: order.branch_id,
      entryDate: today,
      narration: `Old ${metalType} Exchange ${exchangeNo} against Order ${order.order_no} — ${order.customer_name}`,
      referenceType: 'OldGoldExchange',
      referenceId: String(oldGoldExchangeId),
      createdBy: actor,
      lines: [
        { accountCode: invAccCode, debit: finalExchangeAmount },
        { accountCode: '2002', credit: finalExchangeAmount, partyType: 'Customer', partyId: order.customer_id },
      ],
    },
    conn
  );

  await logAudit(
    {
      userId,
      userName: actor,
      module: 'CustomerSavings',
      action: 'ADD_ORDER_OLD_GOLD',
      referenceType: 'CustomerJewelleryOrder',
      referenceId: order.order_no,
      newValue: { exchangeNo, netWeight, finalExchangeAmount },
      ipAddress,
    },
    conn
  );

  return Number(coogInfo.insertId);
}

async function insertPaymentForOrder({ order, body, actor, userId, ipAddress, conn }) {
  const idempotencyKey = body.idempotencyKey ? String(body.idempotencyKey).trim() : '';
  if (idempotencyKey) {
    const existing = await queryOne('SELECT id FROM customer_order_payments WHERE idempotency_key = ?', [idempotencyKey], conn);
    if (existing) return { deduplicated: true, paymentRowId: Number(existing.id) };
  }

  const paymentSource = String(body.paymentSource || 'Advance').trim() === 'Savings' ? 'Savings' : 'Advance';
  const rawAmt = Number(body.amount);
  const cleanAmt = Number.isFinite(rawAmt) ? round2(rawAmt) : 0;
  if (!Number.isFinite(rawAmt) || cleanAmt <= 0) {
    throw new Error('Payment / adjustment amount must be a positive finite number');
  }

  const now = new Date();
  const paymentDate = body.paymentDate ? String(body.paymentDate).slice(0, 10) : now.toISOString().slice(0, 10);
  const paymentTime = now.toTimeString().slice(0, 8);
  const referenceNo = body.referenceNo ? String(body.referenceNo).trim() : '';
  const remarks = body.remarks ? String(body.remarks).trim() : '';
  const cleanIdem = idempotencyKey || crypto.randomUUID();

  let savingAccountId = null;
  let savingTxnId = null;
  let paymentId = null;
  let paymentMode = String(body.paymentMode || (paymentSource === 'Savings' ? 'Saving Adjustment' : 'Cash')).trim();
  let voucherNo = '';

  if (paymentSource === 'Savings') {
    const targetAccId = Number(body.savingAccountId || order.saving_account_id || 0);
    const acc = targetAccId
      ? await queryOne(
          'SELECT * FROM customer_saving_accounts WHERE id = ? AND customer_id = ? FOR UPDATE',
          [targetAccId, order.customer_id],
          conn
        )
      : await queryOne(
          'SELECT * FROM customer_saving_accounts WHERE customer_id = ? AND available_balance > 0 ORDER BY available_balance DESC LIMIT 1 FOR UPDATE',
          [order.customer_id],
          conn
        );

    if (!acc) throw new Error('No eligible customer saving account found for this customer');
    const balBefore = round2(Number(acc.available_balance || 0));
    if (balBefore + 0.001 < cleanAmt) {
      throw new Error(`Insufficient saving balance in ${acc.account_no} (available ₹${balBefore.toFixed(2)})`);
    }
    const balAfter = round2(balBefore - cleanAmt);
    const txnNo = await nextUniqueSavingTxnNo(conn);
    const parsedDate = new Date(`${paymentDate}T00:00:00`);
    const depMonth = Number.isNaN(parsedDate.getTime()) ? now.getMonth() + 1 : parsedDate.getMonth() + 1;
    const depYear = Number.isNaN(parsedDate.getTime()) ? now.getFullYear() : parsedDate.getFullYear();
    voucherNo = `ADJ-${txnNo}`;
    paymentMode = 'Saving Adjustment';

    const stInfo = await execute(
      `INSERT INTO customer_saving_transactions (
         txn_no, receipt_no, account_id, customer_id, branch_id, txn_type, txn_date, txn_time,
         deposit_month, deposit_year, amount, balance_before, balance_after, payment_mode,
         reference_no, idempotency_key, remarks, created_by
       ) VALUES (?, ?, ?, ?, ?, 'Adjustment', ?, ?, ?, ?, ?, ?, ?, 'Saving Adjustment', ?, ?, ?, ?)`,
      [
        txnNo,
        voucherNo,
        acc.id,
        order.customer_id,
        order.branch_id,
        paymentDate,
        paymentTime,
        depMonth,
        depYear,
        cleanAmt,
        balBefore,
        balAfter,
        referenceNo || order.order_no,
        `sav-${cleanIdem}`,
        remarks || `Adjusted against Jewellery Order ${order.order_no}`,
        actor,
      ],
      conn
    );
    savingTxnId = Number(stInfo.insertId);
    savingAccountId = Number(acc.id);

    await execute(
      `UPDATE customer_saving_accounts
       SET total_adjusted = ROUND(total_adjusted + ?, 2),
           available_balance = ROUND(available_balance - ?, 2),
           updated_at = NOW()
       WHERE id = ?`,
      [cleanAmt, cleanAmt, acc.id],
      conn
    );
  } else {
    if (!VALID_PAYMENT_MODES.includes(paymentMode)) {
      throw new Error(`Invalid payment mode "${paymentMode}"`);
    }
    voucherNo = await nextUniqueVoucherNo('ORD-ADV', conn);
    const pInfo = await execute(
      `INSERT INTO payments (
         voucher_no, branch_id, party_type, party_id, party_name, reference_type, reference_id,
         payment_direction, payment_date, payment_mode, amount, reference_no, notes, created_by
       ) VALUES (?, ?, 'Customer', ?, ?, 'CustomerJewelleryOrder', ?, 'In', ?, ?, ?, ?, ?, ?)`,
      [
        voucherNo,
        order.branch_id,
        order.customer_id,
        order.customer_name,
        order.id,
        paymentDate,
        paymentMode,
        cleanAmt,
        referenceNo || order.order_no,
        remarks || `Advance payment for Jewellery Order ${order.order_no}`,
        actor,
      ],
      conn
    );
    paymentId = Number(pInfo.insertId);

    const debitCode = paymentMode === 'Cash' ? '1001' : '1002';
    await postJournalEntry(
      {
        voucherNo: `JV-ORD-ADV-${paymentId}`,
        voucherType: 'Receipt',
        branchId: order.branch_id,
        entryDate: paymentDate,
        narration: `Advance Receipt ${voucherNo} for Order ${order.order_no} — ${order.customer_name}`,
        referenceType: 'CustomerJewelleryOrder',
        referenceId: String(order.id),
        createdBy: actor,
        lines: [
          { accountCode: debitCode, debit: cleanAmt },
          { accountCode: '2002', credit: cleanAmt, partyType: 'Customer', partyId: order.customer_id },
        ],
      },
      conn
    );
  }

  const copInfo = await execute(
    `INSERT INTO customer_order_payments (
       order_id, customer_id, branch_id, payment_source, saving_account_id, saving_txn_id, payment_id,
       voucher_no, amount, payment_mode, payment_date, reference_no, idempotency_key, remarks, created_by
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      order.id,
      order.customer_id,
      order.branch_id,
      paymentSource,
      savingAccountId,
      savingTxnId,
      paymentId,
      voucherNo,
      cleanAmt,
      paymentMode,
      paymentDate,
      referenceNo || null,
      cleanIdem,
      remarks || (paymentSource === 'Savings' ? `Saving adjustment for ${order.order_no}` : `Advance for ${order.order_no}`),
      actor,
    ],
    conn
  );

  await logAudit(
    {
      userId,
      userName: actor,
      module: 'CustomerSavings',
      action: paymentSource === 'Savings' ? 'ADJUST_ORDER_SAVINGS' : 'RECORD_ORDER_ADVANCE',
      referenceType: 'CustomerJewelleryOrder',
      referenceId: order.order_no,
      newValue: { voucherNo, paymentSource, amount: cleanAmt, paymentMode },
      ipAddress,
    },
    conn
  );

  return { deduplicated: false, paymentRowId: Number(copInfo.insertId) };
}

export async function recordWithdrawal(accountId, payload, user, ipAddress) {
  const { amount, paymentMode = 'Cash', paymentDate, referenceNo, remarks, reason, idempotencyKey } = payload || {};
  const cleanAmt = round2(Number(amount));
  const mode = String(paymentMode || 'Cash').trim();

  if (idempotencyKey) {
    const existing = await queryOne('SELECT id, account_id FROM customer_saving_transactions WHERE idempotency_key = ?', [String(idempotencyKey)]);
    if (existing) {
      const [account, transaction] = await Promise.all([
        queryOne('SELECT * FROM customer_saving_accounts WHERE id = ?', [existing.account_id]),
        queryOne('SELECT * FROM customer_saving_transactions WHERE id = ?', [existing.id]),
      ]);
      return { deduplicated: true, account, transaction };
    }
  }

  const now = new Date();
  const txnDate = paymentDate ? String(paymentDate).slice(0, 10) : now.toISOString().slice(0, 10);
  const txnTime = now.toTimeString().slice(0, 8);
  const parsedDate = new Date(`${txnDate}T00:00:00`);
  const depMonth = Number.isNaN(parsedDate.getTime()) ? now.getMonth() + 1 : parsedDate.getMonth() + 1;
  const depYear = Number.isNaN(parsedDate.getTime()) ? now.getFullYear() : parsedDate.getFullYear();

  const txnId = await withTransaction(async (conn) => {
    const account = await queryOne(
      `SELECT a.*, c.full_name AS customer_name
       FROM customer_saving_accounts a
       JOIN customers c ON c.id = a.customer_id
       WHERE a.id = ? FOR UPDATE`,
      [accountId],
      conn
    );
    if (!account) throw new Error('Saving account not found');
    if (account.status === 'Closed') throw new Error('Saving account is closed');

    const balBefore = round2(Number(account.available_balance || 0));
    if (balBefore + 0.001 < cleanAmt) {
      throw new Error(`Insufficient saving balance: available ₹${balBefore.toFixed(2)}`);
    }
    const balAfter = round2(balBefore - cleanAmt);
    const txnNo = await nextUniqueSavingTxnNo(conn);
    const receiptNo = `WDL-${txnNo}`;
    const actor = user?.fullName || 'Manager';
    const noteText = String(remarks || reason || 'Customer savings withdrawal / manual adjustment').trim();
    const cleanIdem = idempotencyKey ? String(idempotencyKey).trim() : crypto.randomUUID();

    const tInfo = await execute(
      `INSERT INTO customer_saving_transactions (
         txn_no, receipt_no, account_id, customer_id, branch_id, txn_type, txn_date, txn_time,
         deposit_month, deposit_year, amount, balance_before, balance_after, payment_mode,
         reference_no, idempotency_key, remarks, created_by
       ) VALUES (?, ?, ?, ?, ?, 'Adjustment', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        txnNo,
        receiptNo,
        account.id,
        account.customer_id,
        account.branch_id,
        txnDate,
        txnTime,
        depMonth,
        depYear,
        cleanAmt,
        balBefore,
        balAfter,
        mode,
        referenceNo ? String(referenceNo).trim() : '',
        cleanIdem,
        `Withdrawal: ${noteText}`,
        actor,
      ],
      conn
    );
    const newId = Number(tInfo.insertId);

    await execute(
      `UPDATE customer_saving_accounts
       SET total_adjusted = ROUND(total_adjusted + ?, 2),
           available_balance = ROUND(available_balance - ?, 2),
           updated_at = NOW()
       WHERE id = ?`,
      [cleanAmt, cleanAmt, account.id],
      conn
    );

    const creditCode = mode === 'Cash' ? '1001' : '1002';
    await postJournalEntry(
      {
        voucherNo: `JV-SAV-WDL-${newId}`,
        voucherType: 'Payment',
        branchId: account.branch_id,
        entryDate: txnDate,
        narration: `Customer Saving Withdrawal ${receiptNo} (${account.account_no}) — ${account.customer_name}`,
        referenceType: 'CustomerSavingTransaction',
        referenceId: String(newId),
        createdBy: actor,
        lines: [
          { accountCode: '2002', debit: cleanAmt, partyType: 'Customer', partyId: account.customer_id },
          { accountCode: creditCode, credit: cleanAmt },
        ],
      },
      conn
    );

    await logAudit(
      {
        userId: user?.id,
        userName: actor,
        module: 'CustomerSavings',
        action: 'RECORD_WITHDRAWAL',
        referenceType: 'CustomerSavingTransaction',
        referenceId: receiptNo,
        oldValue: { balanceBefore: balBefore },
        newValue: { amount: cleanAmt, mode, balanceAfter: balAfter, note: noteText },
        ipAddress,
      },
      conn
    );

    return newId;
  });

  const [account, transaction] = await Promise.all([
    queryOne('SELECT * FROM customer_saving_accounts WHERE id = ?', [accountId]),
    queryOne('SELECT * FROM customer_saving_transactions WHERE id = ?', [txnId]),
  ]);
  return { deduplicated: false, account, transaction };
}

export async function listOrders(filters = {}) {
  const conds = ['1=1'];
  const params = [];
  if (filters.customerId) {
    conds.push('o.customer_id = ?');
    params.push(Number(filters.customerId));
  }
  if (filters.branchId) {
    conds.push('o.branch_id = ?');
    params.push(Number(filters.branchId));
  }
  if (filters.status && String(filters.status) !== 'All') {
    conds.push('o.status = ?');
    params.push(String(filters.status));
  }
  if (filters.search) {
    const q = `%${String(filters.search).trim()}%`;
    conds.push("(o.order_no LIKE ? OR o.item_name LIKE ? OR c.full_name LIKE ? OR c.mobile LIKE ? OR COALESCE(si.invoice_no, '') LIKE ?)");
    params.push(q, q, q, q, q);
  }
  return query(
    `SELECT o.*, c.full_name AS customer_name, c.customer_code, c.mobile AS customer_mobile,
            b.name AS branch_name, sa.account_no AS saving_account_no,
            si.invoice_no AS final_invoice_no,
            k.name AS karigar_name, kj.job_no AS karigar_job_no, kj.status AS karigar_job_status,
            lo.ornament_code AS linked_ornament_code
     FROM customer_jewellery_orders o
     JOIN customers c ON c.id = o.customer_id
     JOIN branches b ON b.id = o.branch_id
     LEFT JOIN customer_saving_accounts sa ON sa.id = o.saving_account_id
     LEFT JOIN sales_invoices si ON si.id = o.final_invoice_id
     LEFT JOIN karigars k ON k.id = o.karigar_id
     LEFT JOIN karigar_jobs kj ON kj.id = o.karigar_job_id
     LEFT JOIN ornaments lo ON lo.id = o.linked_ornament_id
     WHERE ${conds.join(' AND ')}
     ORDER BY o.id DESC`,
    params
  );
}

export async function getOrderPaymentReceipt(paymentRowId) {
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
    [paymentRowId]
  );
  if (!row) return null;
  const company = await queryOne('SELECT * FROM companies LIMIT 1');
  return {
    company,
    payment: row,
    order: {
      id: row.order_id,
      order_no: row.order_no,
      item_name: row.item_name,
      metal_name: row.metal_name,
      purity_name: row.purity_name,
      gross_weight: row.gross_weight,
      net_weight: row.net_weight,
      total_amount: row.total_amount,
      old_gold_adjusted: row.old_gold_adjusted,
      saving_adjusted: row.saving_adjusted,
      advance_paid: row.advance_paid,
      remaining_balance: row.remaining_balance,
      status: row.status,
    },
    customer: {
      id: row.customer_id,
      customer_code: row.customer_code,
      full_name: row.customer_name,
      mobile: row.customer_mobile,
      email: row.customer_email,
    },
  };
}

async function logOrderHistory(orderId, actionType, summary, oldValue, newValue, actor, conn) {
  await execute(
    `INSERT INTO customer_order_history (order_id, action_type, summary, old_value_json, new_value_json, changed_by)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      orderId,
      actionType,
      summary,
      oldValue !== undefined && oldValue !== null ? JSON.stringify(oldValue) : null,
      newValue !== undefined && newValue !== null ? JSON.stringify(newValue) : null,
      actor,
    ],
    conn
  );
}

async function createLinkedKarigarJobForOrder({ order, karigarId, issuedWeight, expectedLossPercent, labourCharges, dueDate, notes, actor }, conn) {
  const kar = await queryOne('SELECT id, karigar_code, name, metal_outstanding_gm FROM karigars WHERE id = ?', [karigarId], conn);
  if (!kar) throw new Error('Selected Karigar not found');

  const iw = round3(issuedWeight);
  if (!Number.isFinite(iw) || iw <= 0) {
    throw new Error('Karigar issued metal weight must be greater than 0');
  }
  const expLoss = round2(expectedLossPercent);
  const expReturn = round3(iw * (1 - expLoss / 100));
  const labour = round2(labourCharges);

  const metalRow =
    (await queryOne('SELECT id FROM metals WHERE LOWER(name) = LOWER(?) LIMIT 1', [String(order.metal_name || 'Gold')], conn)) ||
    (await queryOne('SELECT id FROM metals ORDER BY id ASC LIMIT 1', [], conn));
  const metalId = Number(metalRow?.id || 1);
  const purityRow =
    (await queryOne(
      'SELECT id, fineness FROM purities WHERE metal_id = ? AND (LOWER(code) = LOWER(?) OR LOWER(name) = LOWER(?)) LIMIT 1',
      [metalId, String(order.purity_name || '22K'), String(order.purity_name || '22K')],
      conn
    )) || (await queryOne('SELECT id, fineness FROM purities WHERE metal_id = ? ORDER BY id ASC LIMIT 1', [metalId], conn));
  const purityId = Number(purityRow?.id || 2);

  const maxJobRow = await queryOne('SELECT COALESCE(MAX(id), 0) + 1 AS nxt FROM karigar_jobs', [], conn);
  let seq = Number(maxJobRow?.nxt || 1);
  let jobNo = `JOB-2026-${String(seq).padStart(3, '0')}`;
  while (await queryOne('SELECT 1 AS found FROM karigar_jobs WHERE job_no = ?', [jobNo], conn)) {
    seq += 1;
    jobNo = `JOB-2026-${String(seq).padStart(3, '0')}`;
  }

  const today = new Date().toISOString().slice(0, 10);
  const resolvedDue = dueDate || order.expected_delivery_date || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);

  const jInfo = await execute(
    `INSERT INTO karigar_jobs (
       job_no, branch_id, karigar_id, ornament_id, order_ref, design_name, metal_id, purity_id,
       issued_weight, expected_loss_percent, expected_return_weight, labour_charges, status, due_date, notes
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'In Progress', ?, ?)`,
    [
      jobNo,
      Number(order.branch_id || 1),
      kar.id,
      order.linked_ornament_id || null,
      order.order_no,
      order.item_name,
      metalId,
      purityId,
      iw,
      expLoss,
      expReturn,
      labour,
      resolvedDue,
      notes || `Custom order ${order.order_no}`,
    ],
    conn
  );
  const newJobId = Number(jInfo.insertId);
  const fineIw = round3(iw * Number(purityRow?.fineness || 0.916));

  await execute(
    `INSERT IGNORE INTO karigar_material_issues (issue_no, job_id, karigar_id, issue_date, metal_id, purity_id, gross_weight, fine_weight, issued_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [`KMI-${seq}`, newJobId, kar.id, today, metalId, purityId, iw, fineIw, actor],
    conn
  );

  await execute(
    `INSERT INTO karigar_job_materials (job_id, material_type, metal_id, purity_id, issued_weight, returned_weight)
     VALUES (?, 'Primary Metal', ?, ?, ?, 0)`,
    [newJobId, metalId, purityId, iw],
    conn
  );

  await execute('UPDATE karigars SET metal_outstanding_gm = ROUND(metal_outstanding_gm + ?, 3) WHERE id = ?', [iw, kar.id], conn);
  await execute(
    `INSERT INTO metal_ledger (entity_type, entity_id, entity_name, branch_id, metal_id, purity_id, txn_date, particular, gross_weight, fine_weight_in, fine_weight_out, fine_balance, reference_type, reference_id)
     VALUES ('Karigar', ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 'KarigarJob', ?)`,
    [
      kar.id,
      kar.name,
      Number(order.branch_id || 1),
      metalId,
      purityId,
      today,
      `Issued for Order ${order.order_no} (${order.item_name})`,
      iw,
      iw,
      round3(Number(kar.metal_outstanding_gm || 0) + iw),
      jobNo,
    ],
    conn
  );

  const nextOrdStatus = order.status === 'Pending' || order.status === 'Confirmed' ? 'In Production' : order.status;
  await execute(
    `UPDATE customer_jewellery_orders
     SET karigar_id = ?, karigar_job_id = ?, status = ?, updated_at = NOW()
     WHERE id = ?`,
    [kar.id, newJobId, nextOrdStatus, order.id],
    conn
  );

  await logOrderHistory(
    order.id,
    'KARIGAR',
    `Assigned Karigar ${kar.name} (Job ${jobNo}, Issued ${iw.toFixed(3)}g, Wastage ${expLoss}%)`,
    { karigar_id: order.karigar_id || null, karigar_job_id: order.karigar_job_id || null, status: order.status },
    { karigar_id: kar.id, karigar_job_id: newJobId, job_no: jobNo, status: nextOrdStatus },
    actor,
    conn
  );

  return { karigarJobId: newJobId, jobNo, karigarName: kar.name };
}

export async function getOrderDetail(orderId) {
  const order = await queryOne(
    `SELECT o.*, c.full_name AS customer_name, c.customer_code, c.mobile AS customer_mobile,
            c.email AS customer_email, c.address AS customer_address, c.city AS customer_city,
            c.state AS customer_state, c.pan AS customer_pan, c.gstin AS customer_gstin,
            b.name AS branch_name, b.state AS branch_state,
            sa.account_no AS saving_account_no, sa.scheme_name AS saving_scheme_name,
            si.invoice_no AS final_invoice_no, si.invoice_date AS final_invoice_date,
            si.total_amount AS final_invoice_total, si.balance_amount AS final_invoice_balance,
            k.name AS karigar_name, k.karigar_code AS karigar_code,
            kj.job_no AS karigar_job_no, kj.status AS karigar_job_status, kj.issued_weight AS karigar_issued_weight, kj.due_date AS karigar_due_date,
            lo.ornament_code AS linked_ornament_code, lo.name AS linked_ornament_name
     FROM customer_jewellery_orders o
     JOIN customers c ON c.id = o.customer_id
     JOIN branches b ON b.id = o.branch_id
     LEFT JOIN customer_saving_accounts sa ON sa.id = o.saving_account_id
     LEFT JOIN sales_invoices si ON si.id = o.final_invoice_id
     LEFT JOIN karigars k ON k.id = o.karigar_id
     LEFT JOIN karigar_jobs kj ON kj.id = o.karigar_job_id
     LEFT JOIN ornaments lo ON lo.id = o.linked_ornament_id
     WHERE o.id = ?`,
    [orderId]
  );
  if (!order) return null;

  const safeOrder = {
    ...order,
    customer_pan_masked: maskPan(order.customer_pan || null),
    customer_pan: maskPan(order.customer_pan || null),
  };

  const [oldGoldEntries, payments, customerSavingAccounts, finalInvoice, history] = await Promise.all([
    query('SELECT * FROM customer_order_old_gold WHERE order_id = ? ORDER BY id ASC', [orderId]),
    query(
      `SELECT p.*, sa.account_no AS saving_account_no
       FROM customer_order_payments p
       LEFT JOIN customer_saving_accounts sa ON sa.id = p.saving_account_id
       WHERE p.order_id = ?
       ORDER BY p.id ASC`,
      [orderId]
    ),
    query(
      `SELECT id, account_no, scheme_name, available_balance, total_deposited, total_adjusted, status
       FROM customer_saving_accounts
       WHERE customer_id = ?
       ORDER BY id ASC`,
      [order.customer_id]
    ),
    order.final_invoice_id
      ? queryOne(
          'SELECT id, invoice_no, invoice_date, total_amount, paid_amount, balance_amount, status FROM sales_invoices WHERE id = ?',
          [order.final_invoice_id]
        )
      : Promise.resolve(null),
    query('SELECT * FROM customer_order_history WHERE order_id = ? ORDER BY id DESC', [orderId]),
  ]);

  const customerSavingBalance = round2(customerSavingAccounts.reduce((s, a) => s + Number(a.available_balance || 0), 0));
  return { order: safeOrder, oldGoldEntries, payments, customerSavingAccounts, customerSavingBalance, finalInvoice, history };
}

export async function createOrder(b, user, ipAddress) {
  const customerId = Number(b.customerId || b.customer_id);
  const itemName = String(b.itemName || b.item_name || '').trim();
  const quantity = Number(b.quantity ?? 1);
  const grossWeight = Number(b.grossWeight ?? b.gross_weight ?? 0);
  const netWeight = Number(b.netWeight ?? b.net_weight ?? 0);
  const ratePerGm = Number(b.ratePerGm ?? b.rate_per_gm ?? 0);
  const makingCharge = Number(b.makingCharge ?? b.making_charge ?? 0);
  const wastagePercent = Number(b.wastagePercent ?? b.wastage_percent ?? 0);
  const wastageChargeRaw = b.wastageCharge ?? b.wastage_charge;
  const hallmarkCharge = Number(b.hallmarkCharge ?? b.hallmark_charge ?? 0);
  const stoneCharge = Number(b.stoneCharge ?? b.stone_charge ?? 0);
  const extraCharge = Number(b.extraCharge ?? b.extra_charge ?? 0);
  const discountAmount = Number(b.discountAmount ?? b.discount_amount ?? 0);
  const gstRate = Number(b.gstRate ?? b.gst_rate ?? 3);
  const initialStatus = String(b.status || 'Pending').trim();

  const newOrderId = await withOrderSchemaRecovery(() =>
    withTransaction(async (conn) => {
    const cust = await queryOne('SELECT id, full_name FROM customers WHERE id = ?', [customerId], conn);
    if (!cust) throw new Error('Customer not found');

    const branchId = Number(b.branchId || b.branch_id || user?.branchId || 1);
    const savingAccountId = b.savingAccountId || b.saving_account_id ? Number(b.savingAccountId || b.saving_account_id) : null;
    if (savingAccountId) {
      const sa = await queryOne('SELECT id FROM customer_saving_accounts WHERE id = ? AND customer_id = ?', [savingAccountId, cust.id], conn);
      if (!sa) throw new Error('Selected saving account does not belong to this customer');
    }

    const karigarId = b.karigarId || b.karigar_id ? Number(b.karigarId || b.karigar_id) : null;
    const linkedOrnamentId = b.linkedOrnamentId || b.linked_ornament_id ? Number(b.linkedOrnamentId || b.linked_ornament_id) : null;

    let orderNo = b.orderNo ? String(b.orderNo).trim().toUpperCase() : '';
    if (orderNo) {
      if (await queryOne('SELECT 1 AS found FROM customer_jewellery_orders WHERE order_no = ?', [orderNo], conn)) {
        throw new Error(`Order number "${orderNo}" already exists`);
      }
    } else {
      orderNo = await nextUniqueOrderNo(conn);
    }

    const metalName = String(b.metalName || b.metal_name || 'Gold').trim() || 'Gold';
    const purityName = String(b.purityName || b.purity_name || '22K').trim() || '22K';
    const categoryName = b.categoryName || b.category_name ? String(b.categoryName || b.category_name).trim() : null;
    const itemSize = b.size !== undefined && b.size !== null && String(b.size).trim() ? String(b.size).trim().slice(0, 60) : null;
    const photoUrl = b.photoUrl || b.photo_url ? String(b.photoUrl || b.photo_url).trim() : null;
    const defaultHsn = metalName.toLowerCase().includes('silver') ? '7114' : '7113';
    const hsnCode = String(b.hsnCode || b.hsn_code || defaultHsn).trim() || defaultHsn;
    const huid = b.huid ? String(b.huid).trim().toUpperCase() : null;
    const orderDate = b.orderDate || b.order_date ? String(b.orderDate || b.order_date).slice(0, 10) : new Date().toISOString().slice(0, 10);
    const expectedDeliveryDate =
      b.expectedDeliveryDate || b.expected_delivery_date ? String(b.expectedDeliveryDate || b.expected_delivery_date).slice(0, 10) : null;
    const remarks = b.remarks ? String(b.remarks).trim() : null;

    const metalAmount = round2(round3(netWeight) * round2(ratePerGm));
    const wastageCharge =
      wastageChargeRaw !== undefined && wastageChargeRaw !== ''
        ? round2(Number(wastageChargeRaw))
        : round2(metalAmount * (wastagePercent / 100));
    const taxableAmount = round2(
      Math.max(0, metalAmount + makingCharge + wastageCharge + hallmarkCharge + stoneCharge + extraCharge - discountAmount)
    );
    const gstAmount = round2(taxableAmount * (gstRate / 100));
    const totalAmount = round2(taxableAmount + gstAmount);
    const actor = user?.fullName || 'Staff';

    const info = await execute(
      `INSERT INTO customer_jewellery_orders (
         order_no, customer_id, branch_id, saving_account_id, order_date, expected_delivery_date,
         item_name, category_name, hsn_code, huid, size, metal_name, purity_name, quantity,
         gross_weight, net_weight, rate_per_gm, metal_amount, making_charge, wastage_percent, wastage_charge,
         hallmark_charge, stone_charge, extra_charge, discount_amount, taxable_amount, gst_rate, gst_amount,
         total_amount, old_gold_adjusted, saving_adjusted, advance_paid, remaining_balance,
         photo_url, karigar_id, linked_ornament_id, status, remarks, created_by
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, ?, ?, ?, ?, ?, ?, ?)`,
      [
        orderNo,
        cust.id,
        branchId,
        savingAccountId,
        orderDate,
        expectedDeliveryDate,
        itemName,
        categoryName,
        hsnCode,
        huid,
        itemSize,
        metalName,
        purityName,
        round3(quantity),
        round3(grossWeight || netWeight),
        round3(netWeight),
        round2(ratePerGm),
        metalAmount,
        round2(makingCharge),
        round2(wastagePercent),
        wastageCharge,
        round2(hallmarkCharge),
        round2(stoneCharge),
        round2(extraCharge),
        round2(discountAmount),
        taxableAmount,
        round2(gstRate),
        gstAmount,
        totalAmount,
        totalAmount,
        photoUrl,
        karigarId,
        linkedOrnamentId,
        initialStatus,
        remarks,
        actor,
      ],
      conn
    );
    const oid = Number(info.insertId);
    const orderCtx = {
      id: oid,
      order_no: orderNo,
      customer_id: Number(cust.id),
      branch_id: branchId,
      saving_account_id: savingAccountId,
      customer_name: cust.full_name,
      item_name: itemName,
      metal_name: metalName,
      purity_name: purityName,
      expected_delivery_date: expectedDeliveryDate,
      linked_ornament_id: linkedOrnamentId,
      status: initialStatus,
    };

    await logOrderHistory(
      oid,
      'CREATE',
      `Order ${orderNo} created for ${itemName} (Locked rate ₹${round2(ratePerGm)}/g, Total ₹${totalAmount})`,
      null,
      { itemName, netWeight: round3(netWeight), ratePerGm: round2(ratePerGm), wastagePercent: round2(wastagePercent), wastageCharge, totalAmount },
      actor,
      conn
    );

    if (b.createKarigarJob && karigarId) {
      const issuedWt = Number(b.karigarIssuedWeight || grossWeight || netWeight || 0);
      if (issuedWt > 0) {
        await createLinkedKarigarJobForOrder(
          {
            order: orderCtx,
            karigarId,
            issuedWeight: issuedWt,
            expectedLossPercent: Number(b.karigarLossPercent ?? wastagePercent ?? 1.5),
            labourCharges: Number(b.karigarLabourCharges ?? makingCharge ?? 0),
            dueDate: b.karigarDueDate || expectedDeliveryDate,
            notes: b.karigarNotes || remarks,
            actor,
          },
          conn
        );
      }
    }

    if (b.initialOldGold && Number(b.initialOldGold.grossWeight || 0) > 0) {
      await insertOldGoldForOrder({ order: orderCtx, body: b.initialOldGold, actor, userId: user?.id, ipAddress, conn });
    }
    if (b.initialAdvance && Number(b.initialAdvance.amount || 0) > 0) {
      await insertPaymentForOrder({
        order: orderCtx,
        body: { ...b.initialAdvance, paymentSource: 'Advance', paymentDate: b.initialAdvance.paymentDate || orderDate },
        actor,
        userId: user?.id,
        ipAddress,
        conn,
      });
    }
    if (b.initialSavingAdjustment && Number(b.initialSavingAdjustment.amount || 0) > 0) {
      await insertPaymentForOrder({
        order: orderCtx,
        body: {
          ...b.initialSavingAdjustment,
          paymentSource: 'Savings',
          savingAccountId: b.initialSavingAdjustment.savingAccountId || savingAccountId,
          paymentDate: b.initialSavingAdjustment.paymentDate || orderDate,
        },
        actor,
        userId: user?.id,
        ipAddress,
        conn,
      });
    }

    await recalculateOrderTotals(oid, conn);
    await logAudit(
      {
        userId: user?.id,
        userName: actor,
        module: 'CustomerSavings',
        action: 'CREATE_JEWELLERY_ORDER',
        referenceType: 'CustomerJewelleryOrder',
        referenceId: orderNo,
        newValue: { customerId: cust.id, itemName, netWeight: round3(netWeight), wastageCharge, totalAmount },
        ipAddress,
      },
      conn
    );
      return oid;
    })
  );

  return getOrderDetail(newOrderId);
}

export async function updateOrder(orderId, b, user, ipAddress) {
  await withOrderSchemaRecovery(() =>
    withTransaction(async (conn) => {
    const existing = await queryOne('SELECT * FROM customer_jewellery_orders WHERE id = ? FOR UPDATE', [orderId], conn);
    if (!existing) throw new Error('Jewellery order not found');
    if (existing.status === 'Cancelled' || existing.status === 'Delivered' || existing.final_invoice_id) {
      throw new Error(`Order ${existing.order_no} cannot be edited after ${existing.final_invoice_id ? 'invoicing' : existing.status}`);
    }

    const itemName = b.itemName !== undefined ? String(b.itemName).trim() : existing.item_name;
    if (!itemName) throw new Error('Jewellery item name cannot be empty');

    const quantity = b.quantity !== undefined ? Number(b.quantity) : Number(existing.quantity || 1);
    const grossWeight = b.grossWeight !== undefined ? Number(b.grossWeight) : Number(existing.gross_weight || 0);
    const netWeight = b.netWeight !== undefined ? Number(b.netWeight) : Number(existing.net_weight || 0);
    const ratePerGm = b.ratePerGm !== undefined && b.ratePerGm !== '' ? Number(b.ratePerGm) : Number(existing.rate_per_gm || 0);
    const makingCharge = b.makingCharge !== undefined ? Number(b.makingCharge) : Number(existing.making_charge || 0);
    const wastagePercent = b.wastagePercent !== undefined ? Number(b.wastagePercent) : Number(existing.wastage_percent || 0);
    const hallmarkCharge = b.hallmarkCharge !== undefined ? Number(b.hallmarkCharge) : Number(existing.hallmark_charge || 0);
    const stoneCharge = b.stoneCharge !== undefined ? Number(b.stoneCharge) : Number(existing.stone_charge || 0);
    const extraCharge = b.extraCharge !== undefined ? Number(b.extraCharge) : Number(existing.extra_charge || 0);
    const discountAmount = b.discountAmount !== undefined ? Number(b.discountAmount) : Number(existing.discount_amount || 0);
    const gstRate = b.gstRate !== undefined ? Number(b.gstRate) : Number(existing.gst_rate ?? 3);

    const checks = [
      ['Quantity', quantity, true],
      ['Gross weight', grossWeight, false],
      ['Net weight', netWeight, false],
      ['Rate per gram', ratePerGm, false],
      ['Making charge', makingCharge, false],
      ['Wastage percentage', wastagePercent, false],
      ['Hallmark charge', hallmarkCharge, false],
      ['Stone charge', stoneCharge, false],
      ['Extra charge', extraCharge, false],
      ['Discount amount', discountAmount, false],
      ['GST rate', gstRate, false],
    ];
    for (const [label, val, strictPos] of checks) {
      if (!Number.isFinite(val) || (strictPos ? val <= 0 : val < 0)) {
        throw new Error(`${label} must be a valid ${strictPos ? 'positive' : 'non-negative'} number`);
      }
    }
    if (netWeight > grossWeight + 0.0005 && grossWeight > 0) {
      throw new Error('Net weight cannot exceed gross weight');
    }

    const metalName = b.metalName !== undefined ? String(b.metalName).trim() || 'Gold' : existing.metal_name;
    const purityName = b.purityName !== undefined ? String(b.purityName).trim() || '22K' : existing.purity_name;
    const categoryName = b.categoryName !== undefined ? (b.categoryName ? String(b.categoryName).trim() : null) : existing.category_name;
    const itemSize = b.size !== undefined ? (b.size ? String(b.size).trim().slice(0, 60) : null) : existing.size;
    const hsnCode = b.hsnCode !== undefined ? String(b.hsnCode).trim() || existing.hsn_code : existing.hsn_code;
    const huid = b.huid !== undefined ? (b.huid ? String(b.huid).trim().toUpperCase() : null) : existing.huid;
    const expectedDeliveryDate =
      b.expectedDeliveryDate !== undefined
        ? (b.expectedDeliveryDate ? String(b.expectedDeliveryDate).slice(0, 10) : null)
        : existing.expected_delivery_date;
    const remarks = b.remarks !== undefined ? (b.remarks ? String(b.remarks).trim() : null) : existing.remarks;
    const photoUrl = b.photoUrl !== undefined ? (b.photoUrl ? String(b.photoUrl).trim() : null) : existing.photo_url;
    const karigarId = b.karigarId !== undefined ? (b.karigarId ? Number(b.karigarId) : null) : existing.karigar_id;
    const linkedOrnamentId = b.linkedOrnamentId !== undefined ? (b.linkedOrnamentId ? Number(b.linkedOrnamentId) : null) : existing.linked_ornament_id;

    const metalAmount = round2(round3(netWeight) * round2(ratePerGm));
    const wastageCharge =
      b.wastageCharge !== undefined && b.wastageCharge !== ''
        ? round2(Number(b.wastageCharge))
        : b.wastagePercent !== undefined || b.netWeight !== undefined || b.ratePerGm !== undefined
        ? round2(metalAmount * (wastagePercent / 100))
        : round2(Number(existing.wastage_charge || 0));

    const taxableAmount = round2(
      Math.max(0, metalAmount + makingCharge + wastageCharge + hallmarkCharge + stoneCharge + extraCharge - discountAmount)
    );
    const gstAmount = round2(taxableAmount * (gstRate / 100));
    const totalAmount = round2(taxableAmount + gstAmount);

    await execute(
      `UPDATE customer_jewellery_orders
       SET item_name = ?, category_name = ?, metal_name = ?, purity_name = ?, hsn_code = ?, huid = ?, size = ?,
           quantity = ?, gross_weight = ?, net_weight = ?, rate_per_gm = ?, metal_amount = ?,
           making_charge = ?, wastage_percent = ?, wastage_charge = ?, hallmark_charge = ?,
           stone_charge = ?, extra_charge = ?, discount_amount = ?, taxable_amount = ?, gst_rate = ?,
           gst_amount = ?, total_amount = ?, expected_delivery_date = ?, remarks = ?,
           photo_url = ?, karigar_id = ?, linked_ornament_id = ?, updated_at = NOW()
       WHERE id = ?`,
      [
        itemName,
        categoryName,
        metalName,
        purityName,
        hsnCode,
        huid,
        itemSize,
        round3(quantity),
        round3(grossWeight || netWeight),
        round3(netWeight),
        round2(ratePerGm),
        metalAmount,
        round2(makingCharge),
        round2(wastagePercent),
        wastageCharge,
        round2(hallmarkCharge),
        round2(stoneCharge),
        round2(extraCharge),
        round2(discountAmount),
        taxableAmount,
        round2(gstRate),
        gstAmount,
        totalAmount,
        expectedDeliveryDate,
        remarks,
        photoUrl,
        karigarId,
        linkedOrnamentId,
        orderId,
      ],
      conn
    );

    await recalculateOrderTotals(orderId, conn);
    const actor = user?.fullName || 'Staff';
    const changes = [];
    if (itemName !== existing.item_name) changes.push(`Item: ${existing.item_name} -> ${itemName}`);
    if (Number(netWeight) !== Number(existing.net_weight)) changes.push(`Net Wt: ${existing.net_weight}g -> ${round3(netWeight)}g`);
    if (round2(wastageCharge) !== round2(existing.wastage_charge || 0)) changes.push(`Wastage: ₹${existing.wastage_charge || 0} -> ₹${wastageCharge}`);
    if (round2(makingCharge) !== round2(existing.making_charge || 0)) changes.push(`Making: ₹${existing.making_charge || 0} -> ₹${round2(makingCharge)}`);
    if (round2(totalAmount) !== round2(existing.total_amount || 0)) changes.push(`Total: ₹${existing.total_amount} -> ₹${totalAmount}`);
    if ((itemSize || '') !== (existing.size || '')) changes.push(`Size: ${existing.size || '-'} -> ${itemSize || '-'}`);
    if ((expectedDeliveryDate || '') !== (existing.expected_delivery_date || '')) changes.push(`Due: ${existing.expected_delivery_date || '-'} -> ${expectedDeliveryDate || '-'}`);

    const summary = `${b.changeReason ? `${String(b.changeReason).trim()} — ` : ''}${changes.length > 0 ? changes.join(' | ') : 'Order details updated'}`;
    await logOrderHistory(
      orderId,
      'EDIT',
      summary,
      {
        item_name: existing.item_name,
        gross_weight: existing.gross_weight,
        net_weight: existing.net_weight,
        rate_per_gm: existing.rate_per_gm,
        making_charge: existing.making_charge,
        wastage_percent: existing.wastage_percent,
        wastage_charge: existing.wastage_charge,
        total_amount: existing.total_amount,
        size: existing.size,
      },
      {
        item_name: itemName,
        gross_weight: round3(grossWeight || netWeight),
        net_weight: round3(netWeight),
        rate_per_gm: round2(ratePerGm),
        making_charge: round2(makingCharge),
        wastage_percent: round2(wastagePercent),
        wastage_charge: wastageCharge,
        total_amount: totalAmount,
        size: itemSize,
      },
      actor,
      conn
    );

    await logAudit(
      {
        userId: user?.id,
        userName: actor,
        module: 'CustomerSavings',
        action: 'UPDATE_JEWELLERY_ORDER',
        referenceType: 'CustomerJewelleryOrder',
        referenceId: String(existing.order_no),
        oldValue: { net_weight: existing.net_weight, total_amount: existing.total_amount },
        newValue: { net_weight: round3(netWeight), total_amount: totalAmount },
        ipAddress,
      },
      conn
    );
    })
  );

  return getOrderDetail(orderId);
}

export async function updateOrderPhoto(orderId, photoUrl, user) {
  const existing = await queryOne('SELECT id, order_no, photo_url FROM customer_jewellery_orders WHERE id = ?', [orderId]);
  if (!existing) return null;
  const actor = user?.fullName || 'Staff';
  await execute('UPDATE customer_jewellery_orders SET photo_url = ?, updated_at = NOW() WHERE id = ?', [photoUrl, orderId]);
  await logOrderHistory(
    orderId,
    'PHOTO',
    'Uploaded / updated order design reference photo',
    { photo_url: existing.photo_url },
    { photo_url: photoUrl },
    actor
  );
  const detail = await getOrderDetail(orderId);
  return { ok: true, id: orderId, photoUrl, ...detail };
}

export async function linkKarigarJobToOrder(orderId, body, user) {
  const { karigarId, issuedWeight, expectedLossPercent = 1.5, labourCharges = 0, dueDate, notes } = body || {};
  const out = await withTransaction(async (conn) => {
    const order = await queryOne('SELECT * FROM customer_jewellery_orders WHERE id = ? FOR UPDATE', [orderId], conn);
    if (!order) throw new Error('Jewellery order not found');
    if (order.status === 'Cancelled' || order.status === 'Delivered') {
      throw new Error(`Cannot assign Karigar job to a ${order.status.toLowerCase()} order`);
    }
    if (order.karigar_job_id) {
      throw new Error('A Karigar manufacturing job is already linked to this order');
    }
    return createLinkedKarigarJobForOrder(
      {
        order,
        karigarId: Number(karigarId),
        issuedWeight: Number(issuedWeight),
        expectedLossPercent: Number(expectedLossPercent),
        labourCharges: Number(labourCharges),
        dueDate: dueDate ? String(dueDate).slice(0, 10) : null,
        notes: notes ? String(notes).trim() : null,
        actor: user?.fullName || 'Staff',
      },
      conn
    );
  });
  const detail = await getOrderDetail(orderId);
  return { ...out, ...detail };
}

export async function addOrderOldGold(orderId, body, user, ipAddress) {
  await withTransaction(async (conn) => {
    const order = await queryOne(
      `SELECT o.id, o.order_no, o.customer_id, o.branch_id, o.status, o.final_invoice_id, c.full_name AS customer_name
       FROM customer_jewellery_orders o
       JOIN customers c ON c.id = o.customer_id
       WHERE o.id = ? FOR UPDATE`,
      [orderId],
      conn
    );
    if (!order) throw new Error('Jewellery order not found');
    if (order.status === 'Cancelled') throw new Error('Cannot add old gold to a cancelled order');
    if (order.final_invoice_id) throw new Error('Final invoice already generated for this order');

    await insertOldGoldForOrder({ order, body: body || {}, actor: user?.fullName || 'Staff', userId: user?.id, ipAddress, conn });
    await recalculateOrderTotals(orderId, conn);
  });
  return getOrderDetail(orderId);
}

export async function addOrderPayment(orderId, body, user, ipAddress) {
  const inserted = await withTransaction(async (conn) => {
    const order = await queryOne(
      `SELECT o.id, o.order_no, o.customer_id, o.branch_id, o.saving_account_id, o.status, o.final_invoice_id, c.full_name AS customer_name
       FROM customer_jewellery_orders o
       JOIN customers c ON c.id = o.customer_id
       WHERE o.id = ? FOR UPDATE`,
      [orderId],
      conn
    );
    if (!order) throw new Error('Jewellery order not found');
    if (order.status === 'Cancelled') throw new Error('Cannot record payment on a cancelled order');
    if (order.final_invoice_id) throw new Error('Final invoice already generated for this order');

    const res = await insertPaymentForOrder({ order, body: body || {}, actor: user?.fullName || 'Staff', userId: user?.id, ipAddress, conn });
    if (!res.deduplicated) await recalculateOrderTotals(orderId, conn);
    return res;
  });
  const detail = await getOrderDetail(orderId);
  return { deduplicated: inserted.deduplicated, ...detail };
}

export async function updateOrderStatus(orderId, nextStatus, reason, user, ipAddress) {
  await withTransaction(async (conn) => {
    const order = await queryOne('SELECT * FROM customer_jewellery_orders WHERE id = ? FOR UPDATE', [orderId], conn);
    if (!order) throw new Error('Jewellery order not found');
    if (order.status === nextStatus) return;
    if (order.status === 'Cancelled') throw new Error('Cancelled order status cannot be changed');
    if (nextStatus === 'Cancelled' && order.final_invoice_id) {
      throw new Error('Cannot cancel order because final tax invoice has already been generated');
    }

    const actor = user?.fullName || 'Staff';
    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    const txnTime = now.toTimeString().slice(0, 8);

    if (nextStatus === 'Cancelled') {
      const savPayments = await query(
        `SELECT * FROM customer_order_payments
         WHERE order_id = ? AND payment_source = 'Savings' AND saving_account_id IS NOT NULL AND saving_txn_id IS NOT NULL`,
        [orderId],
        conn
      );
      for (const sp of savPayments) {
        const alreadyRev = await queryOne('SELECT id FROM customer_saving_transactions WHERE reversed_txn_id = ?', [sp.saving_txn_id], conn);
        if (alreadyRev) continue;
        const acc = await queryOne(
          'SELECT id, available_balance, total_adjusted FROM customer_saving_accounts WHERE id = ? FOR UPDATE',
          [sp.saving_account_id],
          conn
        );
        if (!acc) continue;
        const amt = round2(Number(sp.amount || 0));
        const balBefore = round2(Number(acc.available_balance || 0));
        const balAfter = round2(balBefore + amt);
        const revTxnNo = await nextUniqueSavingTxnNo(conn);

        await execute(
          `INSERT INTO customer_saving_transactions (
             txn_no, receipt_no, account_id, customer_id, branch_id, txn_type, txn_date, txn_time,
             deposit_month, deposit_year, amount, balance_before, balance_after, payment_mode,
             reference_no, reversed_txn_id, remarks, created_by
           ) VALUES (?, ?, ?, ?, ?, 'Reversal', ?, ?, ?, ?, ?, ?, ?, 'Saving Adjustment', ?, ?, ?, ?)`,
          [
            revTxnNo,
            `REV-${sp.voucher_no}`,
            acc.id,
            order.customer_id,
            order.branch_id,
            today,
            txnTime,
            now.getMonth() + 1,
            now.getFullYear(),
            amt,
            balBefore,
            balAfter,
            order.order_no,
            sp.saving_txn_id,
            `Restored from cancelled Order ${order.order_no}: ${reason}`,
            actor,
          ],
          conn
        );

        await execute(
          `UPDATE customer_saving_accounts
           SET total_adjusted = ROUND(GREATEST(0, total_adjusted - ?), 2),
               available_balance = ROUND(available_balance + ?, 2),
               updated_at = NOW()
           WHERE id = ?`,
          [amt, amt, acc.id],
          conn
        );
      }

      await execute(
        `UPDATE customer_jewellery_orders
         SET status = 'Cancelled', saving_adjusted = 0, remaining_balance = 0,
             remarks = TRIM(CONCAT(COALESCE(remarks, ''), IF(COALESCE(remarks, '') = '', '', ' | '), ?)),
             updated_at = NOW()
         WHERE id = ?`,
        [`Cancelled: ${reason}`, orderId],
        conn
      );
    } else {
      await execute(
        `UPDATE customer_jewellery_orders
         SET status = ?,
             delivered_at = IF(? = 'Delivered', COALESCE(delivered_at, NOW()), delivered_at),
             updated_at = NOW()
         WHERE id = ?`,
        [nextStatus, nextStatus, orderId],
        conn
      );
    }

    await logOrderHistory(
      orderId,
      'STATUS',
      `Status changed from ${order.status} to ${nextStatus}${nextStatus === 'Cancelled' ? ` (${reason})` : ''}`,
      { status: order.status },
      { status: nextStatus, reason: nextStatus === 'Cancelled' ? reason : undefined },
      actor,
      conn
    );

    await logAudit(
      {
        userId: user?.id,
        userName: actor,
        module: 'CustomerSavings',
        action: 'UPDATE_ORDER_STATUS',
        referenceType: 'CustomerJewelleryOrder',
        referenceId: String(order.order_no),
        oldValue: { status: order.status },
        newValue: { status: nextStatus, reason: nextStatus === 'Cancelled' ? reason : undefined },
        ipAddress,
      },
      conn
    );
  });

  return getOrderDetail(orderId);
}

export async function generateOrderInvoice(orderId, payload, user, ipAddress) {
  const { finalPayment, invoiceDate, huid: overrideHuid, hsnCode: overrideHsn } = payload || {};

  const out = await withOrderSchemaRecovery(() =>
    withTransaction(async (conn) => {
    const order = await queryOne(
      `SELECT o.*, c.full_name AS customer_name, c.state AS customer_state, b.state AS branch_state
       FROM customer_jewellery_orders o
       JOIN customers c ON c.id = o.customer_id
       JOIN branches b ON b.id = o.branch_id
       WHERE o.id = ? FOR UPDATE`,
      [orderId],
      conn
    );
    if (!order) throw new Error('Jewellery order not found');
    if (order.status === 'Cancelled') throw new Error('Cannot generate invoice for a cancelled order');

    if (order.final_invoice_id) {
      const existingInv = await queryOne('SELECT * FROM sales_invoices WHERE id = ?', [order.final_invoice_id], conn);
      return { deduplicated: true, invoiceId: Number(order.final_invoice_id), invoice: existingInv };
    }

    const actor = user?.fullName || 'Staff';
    const today = invoiceDate ? String(invoiceDate).slice(0, 10) : new Date().toISOString().slice(0, 10);

    const oldGoldRows = await query('SELECT * FROM customer_order_old_gold WHERE order_id = ?', [orderId], conn);
    const paymentRows = await query('SELECT * FROM customer_order_payments WHERE order_id = ?', [orderId], conn);

    const oldGoldAdjusted = round2(oldGoldRows.reduce((s, r) => s + Number(r.final_exchange_amount || 0), 0));
    const savingRows = paymentRows.filter((p) => p.payment_source === 'Savings');
    const advanceRows = paymentRows.filter((p) => p.payment_source === 'Advance');
    const savingAdjusted = round2(savingRows.reduce((s, r) => s + Number(r.amount || 0), 0));
    const advancePaid = round2(advanceRows.reduce((s, r) => s + Number(r.amount || 0), 0));

    const totalAmount = round2(Number(order.total_amount || 0));
    const taxableAmount = round2(Number(order.taxable_amount || 0));
    const gstAmount = round2(Number(order.gst_amount || 0));
    const gstRate = round2(Number(order.gst_rate ?? 3));

    let finalPayAmt = 0;
    let finalPayMode = 'Cash';
    let finalPayRef = '';
    if (finalPayment && Number(finalPayment.amount || 0) > 0) {
      const rawFp = Number(finalPayment.amount);
      if (!Number.isFinite(rawFp) || rawFp < 0) throw new Error('Final handover payment must be a valid number');
      finalPayAmt = round2(rawFp);
      finalPayMode = String(finalPayment.paymentMode || 'Cash').trim();
      if (!VALID_PAYMENT_MODES.includes(finalPayMode)) throw new Error(`Invalid final payment mode "${finalPayMode}"`);
      finalPayRef = finalPayment.referenceNo ? String(finalPayment.referenceNo).trim() : '';
    }

    const priorSettled = round2(oldGoldAdjusted + savingAdjusted + advancePaid);
    const totalPaid = round2(priorSettled + finalPayAmt);
    if (totalPaid > totalAmount + 0.5) {
      throw new Error(`Total payments & adjustments (₹${totalPaid.toFixed(2)}) exceed order invoice total (₹${totalAmount.toFixed(2)})`);
    }
    const balanceAmount = round2(Math.max(0, totalAmount - totalPaid));

    const custState = String(order.customer_state || '').trim().toLowerCase();
    const brState = String(order.branch_state || '').trim().toLowerCase();
    const isInterState = Boolean(custState && brState && custState !== brState);
    const cgst = isInterState ? 0 : round2(gstAmount / 2);
    const sgst = isInterState ? 0 : round2(gstAmount - cgst);
    const igst = isInterState ? gstAmount : 0;

    const seqRow = await queryOne(
      "SELECT prefix, next_number, padding FROM numbering_sequences WHERE module_code = 'SALES_INVOICE' LIMIT 1",
      [],
      conn
    );
    const prefixRow = await queryOne("SELECT setting_value FROM system_settings WHERE setting_key = 'invoice_prefix'", [], conn);
    const nextRow = await queryOne("SELECT setting_value FROM system_settings WHERE setting_key = 'invoice_next_number'", [], conn);
    const padRow = await queryOne("SELECT setting_value FROM system_settings WHERE setting_key = 'invoice_padding'", [], conn);
    const invPrefix = seqRow?.prefix || prefixRow?.setting_value || 'INV-2026-';
    const invPad = Math.max(1, Math.min(8, Number(seqRow?.padding ?? padRow?.setting_value ?? 4)));
    let invNum = Math.max(1, Number(seqRow?.next_number ?? nextRow?.setting_value ?? 1));
    let invoiceNo = `${invPrefix}${String(invNum).padStart(invPad, '0')}`;
    while (await queryOne('SELECT 1 AS found FROM sales_invoices WHERE invoice_no = ?', [invoiceNo], conn)) {
      invNum += 1;
      invoiceNo = `${invPrefix}${String(invNum).padStart(invPad, '0')}`;
    }

    const invInfo = await execute(
      `INSERT INTO sales_invoices (
         invoice_no, branch_id, customer_id, quotation_id, invoice_date, salesperson_id, calc_method,
         taxable_amount, discount_amount, cgst_amount, sgst_amount, igst_amount, gst_amount,
         old_gold_adjustment, saving_adjustment, advance_adjustment, round_off, total_amount, paid_amount, balance_amount,
         reprint_count, remarks, status, offline_client_id
       ) VALUES (?, ?, ?, NULL, ?, ?, 'Exclusive', ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 0, ?, 'Finalized', NULL)`,
      [
        invoiceNo,
        order.branch_id,
        order.customer_id,
        today,
        user?.id || null,
        taxableAmount,
        0,
        cgst,
        sgst,
        igst,
        gstAmount,
        oldGoldAdjusted,
        savingAdjusted,
        advancePaid,
        totalAmount,
        totalPaid,
        balanceAmount,
        `Generated from Jewellery Order ${order.order_no}${order.remarks ? ` — ${order.remarks}` : ''}`,
      ],
      conn
    );
    const invoiceId = Number(invInfo.insertId);

    await execute(
      "UPDATE numbering_sequences SET next_number = ?, updated_at = NOW() WHERE module_code = 'SALES_INVOICE'",
      [invNum + 1],
      conn
    );
    await execute(
      `INSERT INTO system_settings (setting_key, setting_group, setting_value, updated_by, updated_at)
       VALUES ('invoice_next_number', 'Invoice', ?, 'System', NOW())
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = NOW()`,
      [String(invNum + 1)],
      conn
    );
    await execute(
      `INSERT INTO settings (setting_key, setting_group, setting_value, updated_by, updated_at)
       VALUES ('invoice_next_number', 'Invoice', ?, 'System', NOW())
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = NOW()`,
      [String(invNum + 1)],
      conn
    );

    const finalHuid =
      overrideHuid !== undefined && String(overrideHuid).trim() ? String(overrideHuid).trim().toUpperCase() : order.huid || null;
    const defaultHsn = String(order.metal_name || '').toLowerCase().includes('silver') ? '7114' : '7113';
    const finalHsn =
      overrideHsn !== undefined && String(overrideHsn).trim() ? String(overrideHsn).trim() : order.hsn_code || defaultHsn;
    const stoneWt = round3(Math.max(0, Number(order.gross_weight || 0) - Number(order.net_weight || 0)));

    await execute(
      `INSERT INTO sales_invoice_items (
         invoice_id, ornament_id, ornament_code, ornament_name, category_name, hsn_code,
         metal_name, purity_name, huid, size, gross_weight, stone_weight, net_weight, quantity,
         locked_rate_per_gm, metal_value, making_charge, wastage_percent, wastage_charge,
         stone_value, hallmark_charge, other_charges, discount_amount, taxable_value,
         gst_rate, gst_amount, line_total, cost_price, gross_profit, is_non_stock,
         item_source_type, remarks, order_status, linked_ornament_id, stock_deducted
       ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 1, 'MadeToOrder', ?, 'Delivered', ?, 0)`,
      [
        invoiceId,
        order.order_no,
        order.item_name,
        order.category_name || 'Custom Order',
        finalHsn,
        order.metal_name || 'Gold',
        order.purity_name || '22K',
        finalHuid,
        order.size || null,
        round3(Number(order.gross_weight || 0)),
        stoneWt,
        round3(Number(order.net_weight || 0)),
        round3(Number(order.quantity || 1)),
        round2(Number(order.rate_per_gm || 0)),
        round2(Number(order.metal_amount || 0)),
        round2(Number(order.making_charge || 0)),
        round2(Number(order.wastage_percent || 0)),
        round2(Number(order.wastage_charge || 0)),
        round2(Number(order.stone_charge || 0)),
        round2(Number(order.hallmark_charge || 0)),
        round2(Number(order.extra_charge || 0)),
        round2(Number(order.discount_amount || 0)),
        taxableAmount,
        gstRate,
        gstAmount,
        totalAmount,
        round2(Number(order.making_charge || 0) + Number(order.wastage_charge || 0)),
        order.remarks || null,
        order.linked_ornament_id || null,
      ],
      conn
    );

    for (const og of oldGoldRows) {
      if (og.old_gold_exchange_id) {
        await execute('UPDATE old_gold_exchanges SET invoice_id = ? WHERE id = ?', [invoiceId, og.old_gold_exchange_id], conn);
      }
    }

    for (const adv of advanceRows) {
      if (adv.payment_id) {
        await execute(
          `UPDATE payments
           SET reference_type = 'SalesInvoice', reference_id = ?,
               notes = TRIM(CONCAT(COALESCE(notes, ''), ' [Linked to ', ?, ']'))
           WHERE id = ?`,
          [invoiceId, invoiceNo, adv.payment_id],
          conn
        );
      }
    }

    for (const sav of savingRows) {
      if (sav.saving_txn_id) {
        await execute('UPDATE customer_saving_transactions SET invoice_id = ? WHERE id = ?', [invoiceId, sav.saving_txn_id], conn);
      }
      if (sav.saving_account_id) {
        await execute(
          `INSERT INTO invoice_saving_adjustments (
             invoice_id, saving_account_id, customer_id, saving_txn_id, adjusted_amount, reversed_amount, status, created_by
           ) VALUES (?, ?, ?, ?, ?, 0, 'Applied', ?)`,
          [invoiceId, sav.saving_account_id, order.customer_id, sav.saving_txn_id || null, round2(Number(sav.amount || 0)), actor],
          conn
        );
      }
    }

    if (finalPayAmt > 0) {
      const fpVoucher = await nextUniqueVoucherNo('RCP', conn);
      await execute(
        `INSERT INTO payments (
           voucher_no, branch_id, party_type, party_id, party_name, reference_type, reference_id,
           payment_direction, payment_date, payment_mode, amount, reference_no, notes, created_by
         ) VALUES (?, ?, 'Customer', ?, ?, 'SalesInvoice', ?, 'In', ?, ?, ?, ?, ?, ?)`,
        [
          fpVoucher,
          order.branch_id,
          order.customer_id,
          order.customer_name,
          invoiceId,
          today,
          finalPayMode,
          finalPayAmt,
          finalPayRef || invoiceNo,
          `Final delivery payment for ${order.order_no} / ${invoiceNo}`,
          actor,
        ],
        conn
      );
    }

    await execute(
      `UPDATE customer_jewellery_orders
       SET final_invoice_id = ?, huid = COALESCE(?, huid), hsn_code = ?,
           old_gold_adjusted = ?, saving_adjusted = ?, advance_paid = ?, remaining_balance = ?,
           status = 'Delivered', delivered_at = NOW(), updated_at = NOW()
       WHERE id = ?`,
      [invoiceId, finalHuid, finalHsn, oldGoldAdjusted, savingAdjusted, advancePaid, balanceAmount, orderId],
      conn
    );

    if (balanceAmount > 0) {
      await execute(
        'UPDATE customers SET outstanding_balance = ROUND(COALESCE(outstanding_balance, 0) + ?, 2) WHERE id = ?',
        [balanceAmount, order.customer_id],
        conn
      );
    }

    const makingCredit = round2(Math.min(Number(order.making_charge || 0) + Number(order.wastage_charge || 0), taxableAmount));
    const salesCore = round2(taxableAmount - makingCredit);
    await postJournalEntry(
      {
        voucherNo: `JV-INV-${invoiceId}`,
        voucherType: 'Sales',
        branchId: order.branch_id,
        entryDate: today,
        narration: `Sales Invoice ${invoiceNo} (from Order ${order.order_no}) — ${order.customer_name}`,
        referenceType: 'SalesInvoice',
        referenceId: String(invoiceId),
        createdBy: actor,
        lines: [
          { accountCode: '1006', debit: totalAmount, partyType: 'Customer', partyId: order.customer_id },
          ...(salesCore > 0 ? [{ accountCode: '4001', credit: salesCore }] : []),
          ...(makingCredit > 0 ? [{ accountCode: '4002', credit: makingCredit }] : []),
          ...(gstAmount > 0 ? [{ accountCode: '2003', credit: gstAmount }] : []),
        ],
      },
      conn
    );

    if (totalPaid > 0) {
      const fpCash = finalPayMode === 'Cash' ? finalPayAmt : 0;
      const fpBank = finalPayMode !== 'Cash' ? finalPayAmt : 0;
      await postJournalEntry(
        {
          voucherNo: `JV-INV-SET-${invoiceId}`,
          voucherType: 'Receipt',
          branchId: order.branch_id,
          entryDate: today,
          narration: `Settlement for ${invoiceNo} (${order.order_no}) — Prior adjustments ₹${priorSettled} + Handover ₹${finalPayAmt}`,
          referenceType: 'SalesInvoice',
          referenceId: String(invoiceId),
          createdBy: actor,
          lines: [
            ...(priorSettled > 0 ? [{ accountCode: '2002', debit: priorSettled, partyType: 'Customer', partyId: order.customer_id }] : []),
            ...(fpCash > 0 ? [{ accountCode: '1001', debit: fpCash }] : []),
            ...(fpBank > 0 ? [{ accountCode: '1002', debit: fpBank }] : []),
            { accountCode: '1006', credit: totalPaid, partyType: 'Customer', partyId: order.customer_id },
          ],
        },
        conn
      );
    }

    const existingVault = await queryOne('SELECT id FROM customer_vault_items WHERE source_order_id = ?', [orderId], conn);
    if (!existingVault) {
      const cvSeqRow = await queryOne('SELECT COALESCE(MAX(id), 0) + 1 AS nxt FROM customer_vault_items', [], conn);
      let cvSeq = Number(cvSeqRow?.nxt || 1);
      let vaultCode = `CV-2026-${String(cvSeq).padStart(4, '0')}`;
      while (await queryOne('SELECT 1 AS found FROM customer_vault_items WHERE vault_code = ?', [vaultCode], conn)) {
        cvSeq += 1;
        vaultCode = `CV-2026-${String(cvSeq).padStart(4, '0')}`;
      }
      const cvIns = await execute(
        `INSERT INTO customer_vault_items (
           vault_code, customer_id, item_name, category_name, metal_name, purity_name, huid, size,
           gross_weight, net_weight, stone_weight, photo_url, purchase_invoice_id, purchase_invoice_no,
           purchase_date, purchase_value, ownership_status, source_type, source_order_id, source_ornament_id,
           notes, is_demo, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'In Customer Vault', 'Custom Order Delivery', ?, ?, ?, 0, ?)`,
        [
          vaultCode,
          order.customer_id,
          order.item_name,
          order.category_name || 'Custom Order',
          order.metal_name || 'Gold',
          order.purity_name || '22K',
          finalHuid,
          order.size || null,
          round3(Number(order.gross_weight || 0)),
          round3(Number(order.net_weight || 0)),
          stoneWt,
          order.photo_url || null,
          invoiceId,
          invoiceNo,
          today,
          totalAmount,
          orderId,
          order.linked_ornament_id || null,
          order.remarks || `Delivered from Jewellery Order ${order.order_no}`,
          actor,
        ],
        conn
      );
      await execute(
        `INSERT INTO customer_vault_transactions (
           vault_item_id, customer_id, event_type, event_date, reference_no, amount, notes, created_by
         ) VALUES (?, ?, 'Purchase', ?, ?, ?, ?, ?)`,
        [
          Number(cvIns.insertId),
          order.customer_id,
          today,
          invoiceNo,
          totalAmount,
          `Delivered custom order ${order.order_no} (${invoiceNo})`,
          actor,
        ],
        conn
      );
    }

    await logOrderHistory(
      orderId,
      'INVOICE',
      `Final invoice ${invoiceNo} generated & item moved to Customer Vault`,
      { status: order.status },
      { status: 'Delivered', final_invoice_id: invoiceId, final_invoice_no: invoiceNo, totalAmount },
      actor,
      conn
    );

    await logAudit(
      {
        userId: user?.id,
        userName: actor,
        module: 'CustomerSavings',
        action: 'GENERATE_ORDER_INVOICE',
        referenceType: 'CustomerJewelleryOrder',
        referenceId: String(order.order_no),
        newValue: { invoiceId, invoiceNo, totalAmount, oldGoldAdjusted, savingAdjusted, advancePaid, finalPayAmt, balanceAmount },
        ipAddress,
      },
      conn
    );

    const invoice = await queryOne('SELECT * FROM sales_invoices WHERE id = ?', [invoiceId], conn);
      return { deduplicated: false, invoiceId, invoice };
    })
  );

  const detail = await getOrderDetail(orderId);
  return { ...out, ...detail };
}
