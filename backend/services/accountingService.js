import { execute, getPool, queryOne } from '../config/database.js';
import { round2 } from '../utils/math.js';

export { round2, round3 } from '../utils/math.js';

/**
 * Posts a strictly balanced double-entry journal voucher & ledger transaction rows.
 * Accepts an executor (either a transaction connection `conn` or the `pool`).
 */
export async function postJournalEntry(params, executor = getPool()) {
  const totalDebit = round2(params.lines.reduce((s, l) => s + Number(l.debit || 0), 0));
  const totalCredit = round2(params.lines.reduce((s, l) => s + Number(l.credit || 0), 0));

  if (Math.abs(totalDebit - totalCredit) > 0.01) {
    throw new Error(`Unbalanced journal entry (${params.voucherNo}): Debit ${totalDebit} != Credit ${totalCredit}`);
  }
  if (totalDebit <= 0) {
    throw new Error(`Journal entry (${params.voucherNo}) must have positive total`);
  }

  const res = await execute(
    `INSERT INTO journal_entries (
      voucher_no, voucher_type, branch_id, entry_date, narration,
      reference_type, reference_id, total_debit, total_credit, status, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Posted', ?)`,
    [
      params.voucherNo,
      params.voucherType,
      params.branchId ?? null,
      params.entryDate,
      params.narration,
      params.referenceType || null,
      params.referenceId || null,
      totalDebit,
      totalCredit,
      params.createdBy,
    ],
    executor
  );

  const entryId = Number(res.insertId);

  for (const line of params.lines) {
    const acc = await queryOne('SELECT id, code, name FROM accounts WHERE code = ?', [line.accountCode], executor);
    if (!acc) {
      throw new Error(`Account code ${line.accountCode} not found in Chart of Accounts`);
    }
    const d = round2(line.debit || 0);
    const c = round2(line.credit || 0);
    if (d === 0 && c === 0) continue;

    await execute(
      `INSERT INTO journal_entry_items (
        entry_id, account_id, account_code, account_name, debit, credit, party_type, party_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [entryId, acc.id, acc.code, acc.name, d, c, line.partyType || null, line.partyId || null],
      executor
    );

    await execute(
      `INSERT INTO ledger_transactions (
        journal_entry_id, account_id, account_code, branch_id, txn_date, debit, credit, running_balance, narration
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [entryId, acc.id, acc.code, params.branchId ?? null, params.entryDate, d, c, round2(d - c), params.narration],
      executor
    );
  }

  return entryId;
}

export async function logAudit(params, executor = getPool()) {
  await execute(
    `INSERT INTO audit_logs (
      user_id, user_name, module, action, reference_type, reference_id,
      old_value_json, new_value_json, ip_address
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      params.userId ?? null,
      params.userName,
      params.module,
      params.action,
      params.referenceType || null,
      params.referenceId !== undefined ? String(params.referenceId) : null,
      params.oldValue !== undefined ? JSON.stringify(params.oldValue) : null,
      params.newValue !== undefined ? JSON.stringify(params.newValue) : null,
      params.ipAddress || '127.0.0.1',
    ],
    executor
  );
}

export async function createNotification(params, executor = getPool()) {
  await execute(
    `INSERT INTO notifications (branch_id, user_id, type, priority, title, message, link_path)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      params.branchId ?? null,
      params.userId ?? null,
      params.type,
      params.priority || 'Medium',
      params.title,
      params.message,
      params.linkPath || null,
    ],
    executor
  );
}
