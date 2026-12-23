import { execute, query, queryOne, withTransaction } from '../config/database.js';
import { createNotification, logAudit, postJournalEntry } from '../services/accountingService.js';
import { round2, round3 } from '../utils/math.js';

// ---------------- PURCHASES ----------------
export async function listPurchases() {
  return query(
    `SELECT p.*, s.name AS supplier_name, b.name AS branch_name
     FROM purchases p
     JOIN suppliers s ON s.id = p.supplier_id
     JOIN branches b ON b.id = p.branch_id
     ORDER BY p.id DESC`
  );
}

export async function createPurchase(payload, user) {
  const { supplierId, branchId, purchaseType = 'Bullion', metalId = 1, purityId = 2, grossWeight, netWeight, ratePerGm, makingCost = 0, stoneCost = 0, paidAmount = 0, notes } = payload;
  const gwNum = Number(grossWeight);
  const nwNum = Number(netWeight || grossWeight);
  const rateProvided = ratePerGm !== undefined && ratePerGm !== null && ratePerGm !== '';
  const rateNum = rateProvided ? Number(ratePerGm) : 0;
  const mcNum = Number(makingCost);
  const scNum = Number(stoneCost);
  const paidNum = Number(paidAmount);

  if (!supplierId || !Number.isFinite(gwNum) || gwNum <= 0 || !Number.isFinite(nwNum) || nwNum <= 0 || !Number.isFinite(rateNum) || rateNum <= 0) {
    return { status: 400, error: 'Supplier, positive weight, and positive rate per gram are required' };
  }
  if ([mcNum, scNum, paidNum].some((n) => !Number.isFinite(n) || n < 0)) {
    return { status: 400, error: 'Making cost, stone cost, and paid amount must be finite non-negative numbers' };
  }

  const bId = Number(branchId || user?.branchId || 1);
  const today = new Date().toISOString().slice(0, 10);
  const gw = round3(gwNum);
  const nw = round3(nwNum);
  const subtotal = round2(nw * rateNum + mcNum + scNum);
  const gstAmount = round2(subtotal * 0.03);
  const totalAmount = round2(subtotal + gstAmount);
  const paid = round2(Math.min(totalAmount, paidNum));

  const purId = await withTransaction(async (conn) => {
    const supplier = await queryOne('SELECT id, name FROM suppliers WHERE id = ? FOR UPDATE', [Number(supplierId)], conn);
    if (!supplier) throw new Error('Supplier not found');

    const seqRow = await queryOne('SELECT COALESCE(MAX(id), 0) + 1 AS nxt FROM purchases', [], conn);
    const seq = Number(seqRow?.nxt || 1);
    const purNo = `PUR-2026-${String(seq).padStart(3, '0')}`;
    const grnNo = `GRN-2026-${String(seq).padStart(3, '0')}`;

    const info = await execute(
      `INSERT INTO purchases (purchase_no, branch_id, supplier_id, purchase_type, purchase_date, grn_no, qc_status, subtotal, gst_amount, total_amount, paid_amount, status, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, 'Passed', ?, ?, ?, ?, 'Received', ?, ?)`,
      [purNo, bId, supplier.id, purchaseType, today, grnNo, subtotal, gstAmount, totalAmount, paid, notes || '', user?.fullName || 'Staff'],
      conn
    );

    const newPurId = Number(info.insertId);
    await execute(
      `INSERT INTO purchase_items (purchase_id, description, metal_id, purity_id, gross_weight, net_weight, rate_per_gm, making_cost, stone_cost, line_total)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [newPurId, `${purchaseType} Lot (${nw}g)`, Number(metalId), Number(purityId), gw, nw, rateNum, mcNum, scNum, subtotal],
      conn
    );

    const grnInfo = await execute(
      `INSERT IGNORE INTO goods_receipts (grn_no, branch_id, supplier_id, receipt_date, qc_status, received_by, notes)
       VALUES (?, ?, ?, ?, 'Passed', ?, ?)`,
      [grnNo, bId, supplier.id, today, user?.fullName || 'Staff', notes || ''],
      conn
    );
    const grnId = grnInfo.affectedRows > 0 && grnInfo.insertId > 0 ? Number(grnInfo.insertId) : null;
    if (grnId) {
      await execute(
        `INSERT INTO goods_receipt_items (grn_id, description, metal_id, purity_id, gross_weight, net_weight, qc_passed)
         VALUES (?, ?, ?, ?, ?, ?, 1)`,
        [grnId, `${purchaseType} Lot (${nw}g)`, Number(metalId), Number(purityId), gw, nw],
        conn
      );
    }

    const pInvInfo = await execute(
      `INSERT IGNORE INTO purchase_invoices (purchase_invoice_no, purchase_id, grn_id, branch_id, supplier_id, invoice_date, subtotal, gst_amount, total_amount, paid_amount, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Posted')`,
      [purNo, newPurId, grnId, bId, supplier.id, today, subtotal, gstAmount, totalAmount, paid],
      conn
    );
    if (pInvInfo.affectedRows > 0 && pInvInfo.insertId > 0) {
      await execute(
        `INSERT INTO purchase_invoice_items (purchase_invoice_id, description, gross_weight, net_weight, rate_per_gm, making_cost, stone_cost, line_total)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [Number(pInvInfo.insertId), `${purchaseType} Lot (${nw}g)`, gw, nw, rateNum, mcNum, scNum, subtotal],
        conn
      );
    }

    const purity = await queryOne('SELECT fineness FROM purities WHERE id = ?', [Number(purityId)], conn);
    const fineWt = round3(nw * Number(purity?.fineness || 0.916));

    const existingInv = await queryOne(
      'SELECT id, gross_weight, avg_cost_per_gm FROM metal_inventory WHERE branch_id = ? AND metal_id = ? AND purity_id = ? FOR UPDATE',
      [bId, Number(metalId), Number(purityId)],
      conn
    );
    if (existingInv) {
      const nextGross = round3(Number(existingInv.gross_weight) + nw);
      const nextAvg = nextGross > 0
        ? round2(((Number(existingInv.gross_weight) * Number(existingInv.avg_cost_per_gm)) + (nw * rateNum)) / nextGross)
        : rateNum;
      await execute(
        `UPDATE metal_inventory SET gross_weight = ?, fine_weight = ROUND(fine_weight + ?, 3), avg_cost_per_gm = ?, updated_at = NOW() WHERE id = ?`,
        [nextGross, fineWt, nextAvg, existingInv.id],
        conn
      );
    } else {
      await execute(
        `INSERT INTO metal_inventory (branch_id, metal_id, purity_id, gross_weight, fine_weight, avg_cost_per_gm) VALUES (?, ?, ?, ?, ?, ?)`,
        [bId, Number(metalId), Number(purityId), nw, fineWt, rateNum],
        conn
      );
    }

    await execute(
      `INSERT INTO stock_transactions (branch_id, layer_type, item_ref_id, item_name, txn_type, qty_delta, weight_delta, fine_weight_delta, value_delta, reference_type, reference_id, notes, created_by)
       VALUES (?, 'Metal', ?, ?, 'IN_PURCHASE', 1, ?, ?, ?, 'Purchase', ?, ?, ?)`,
      [bId, Number(purityId), `${purchaseType} Purchase`, nw, fineWt, subtotal, purNo, `Received from ${supplier.name}`, user?.fullName || 'Staff'],
      conn
    );

    const unpaid = round2(totalAmount - paid);
    await execute('UPDATE suppliers SET payable_balance = ROUND(payable_balance + ?, 2) WHERE id = ?', [unpaid, supplier.id], conn);

    await postJournalEntry(
      {
        voucherNo: `JV-PUR-${newPurId}`,
        voucherType: 'Purchase Invoice',
        branchId: bId,
        entryDate: today,
        narration: `Purchase ${purNo} from ${supplier.name}`,
        referenceType: 'Purchase',
        referenceId: String(newPurId),
        createdBy: user?.fullName || 'Staff',
        lines: [
          { accountCode: '1003', debit: subtotal },
          ...(gstAmount > 0 ? [{ accountCode: '1007', debit: gstAmount }] : []),
          { accountCode: '2001', credit: totalAmount, partyType: 'Supplier', partyId: supplier.id },
        ],
      },
      conn
    );

    if (paid > 0) {
      await postJournalEntry(
        {
          voucherNo: `JV-PURPAY-${newPurId}`,
          voucherType: 'Payment',
          branchId: bId,
          entryDate: today,
          narration: `Initial payment for ${purNo}`,
          referenceType: 'Purchase',
          referenceId: String(newPurId),
          createdBy: user?.fullName || 'Staff',
          lines: [
            { accountCode: '2001', debit: paid, partyType: 'Supplier', partyId: supplier.id },
            { accountCode: '1002', credit: paid },
          ],
        },
        conn
      );
    }

    return newPurId;
  });

  return { purchase: await queryOne('SELECT * FROM purchases WHERE id = ?', [purId]) };
}

export async function createPurchaseOrder(payload, user) {
  const { supplierId, branchId, purchaseType = 'Bullion', metalId = 1, purityId = 2, grossWeight, netWeight, ratePerGm, makingCost = 0, stoneCost = 0, notes } = payload;
  const gwNum = Number(grossWeight);
  const nwNum = Number(netWeight || grossWeight);
  const rateProvided = ratePerGm !== undefined && ratePerGm !== null && ratePerGm !== '';
  const rateNum = rateProvided ? Number(ratePerGm) : 0;
  const mcNum = Number(makingCost);
  const scNum = Number(stoneCost);

  if (!supplierId || !Number.isFinite(gwNum) || gwNum <= 0 || !Number.isFinite(nwNum) || nwNum <= 0 || !Number.isFinite(rateNum) || rateNum <= 0) {
    return { status: 400, error: 'Supplier, positive weight, and positive rate per gram are required' };
  }
  if ([mcNum, scNum].some((n) => !Number.isFinite(n) || n < 0)) {
    return { status: 400, error: 'Making cost and stone cost must be finite non-negative numbers' };
  }

  const bId = Number(branchId || user?.branchId || 1);
  const today = new Date().toISOString().slice(0, 10);
  const gw = round3(gwNum);
  const nw = round3(nwNum);
  const subtotal = round2(nw * rateNum + mcNum + scNum);
  const gstAmount = round2(subtotal * 0.03);
  const totalAmount = round2(subtotal + gstAmount);

  const purId = await withTransaction(async (conn) => {
    const supplier = await queryOne('SELECT id FROM suppliers WHERE id = ?', [Number(supplierId)], conn);
    if (!supplier) throw new Error('Supplier not found');

    const seqRow = await queryOne('SELECT COALESCE(MAX(id), 0) + 1 AS nxt FROM purchases', [], conn);
    const seq = Number(seqRow?.nxt || 1);
    const purNo = `PO-2026-${String(seq).padStart(3, '0')}`;

    const info = await execute(
      `INSERT INTO purchases (purchase_no, branch_id, supplier_id, purchase_type, purchase_date, grn_no, qc_status, subtotal, gst_amount, total_amount, paid_amount, status, notes, created_by)
       VALUES (?, ?, ?, ?, ?, NULL, 'Pending', ?, ?, ?, 0, 'Ordered', ?, ?)`,
      [purNo, bId, supplier.id, purchaseType, today, subtotal, gstAmount, totalAmount, notes || 'Awaiting GRN & Assay QC', user?.fullName || 'Staff'],
      conn
    );
    const newId = Number(info.insertId);

    await execute(
      `INSERT INTO purchase_items (purchase_id, description, metal_id, purity_id, gross_weight, net_weight, rate_per_gm, making_cost, stone_cost, line_total)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [newId, `${purchaseType} Order (${nw}g)`, Number(metalId), Number(purityId), gw, nw, rateNum, mcNum, scNum, subtotal],
      conn
    );

    const poInfo = await execute(
      `INSERT IGNORE INTO purchase_orders (po_no, branch_id, supplier_id, order_date, total_weight, total_amount, status, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, 'Approved', ?, ?)`,
      [purNo, bId, supplier.id, today, gw, totalAmount, notes || 'Awaiting GRN & Assay QC', user?.fullName || 'Staff'],
      conn
    );
    if (poInfo.affectedRows > 0 && poInfo.insertId > 0) {
      await execute(
        `INSERT INTO purchase_order_items (po_id, description, metal_id, purity_id, ordered_qty, ordered_weight, estimated_rate, line_total)
         VALUES (?, ?, ?, ?, 1, ?, ?, ?)`,
        [Number(poInfo.insertId), `${purchaseType} Order (${nw}g)`, Number(metalId), Number(purityId), nw, rateNum, subtotal],
        conn
      );
    }

    return newId;
  });

  return { purchase: await queryOne('SELECT * FROM purchases WHERE id = ?', [purId]) };
}

export async function receiveGrnQc(id, { qcStatus = 'Passed', paidAmount = 0, notes }, user) {
  const pur = await queryOne('SELECT * FROM purchases WHERE id = ?', [id]);
  if (!pur) return { notFound: true };
  if (pur.status !== 'Ordered') return { invalidState: true, currentStatus: pur.status };

  const today = new Date().toISOString().slice(0, 10);
  const paid = round2(Math.min(Number(pur.total_amount), Number(paidAmount || 0)));

  await withTransaction(async (conn) => {
    const grnNo = `GRN-2026-${String(pur.id).padStart(3, '0')}`;
    if (qcStatus === 'Rejected') {
      await execute(
        `UPDATE purchases SET grn_no = ?, qc_status = 'Rejected', status = 'QC Rejected', notes = ? WHERE id = ?`,
        [grnNo, notes || 'Failed purity/weight QC inspection', id],
        conn
      );
      return;
    }

    const supplier = await queryOne('SELECT id, name FROM suppliers WHERE id = ?', [pur.supplier_id], conn);
    const items = await query('SELECT * FROM purchase_items WHERE purchase_id = ?', [id], conn);

    await execute(
      `UPDATE purchases SET grn_no = ?, qc_status = 'Passed', status = 'Received', paid_amount = ?, notes = COALESCE(?, notes) WHERE id = ?`,
      [grnNo, paid, notes ?? null, id],
      conn
    );

    for (const it of items) {
      if (it.metal_id && it.purity_id) {
        const purity = await queryOne('SELECT fineness FROM purities WHERE id = ?', [it.purity_id], conn);
        const fineWt = round3(Number(it.net_weight) * Number(purity?.fineness || 0.916));
        const existingInv = await queryOne(
          'SELECT id FROM metal_inventory WHERE branch_id = ? AND metal_id = ? AND purity_id = ? FOR UPDATE',
          [pur.branch_id, it.metal_id, it.purity_id],
          conn
        );
        if (existingInv) {
          await execute(
            `UPDATE metal_inventory SET gross_weight = ROUND(gross_weight + ?, 3), fine_weight = ROUND(fine_weight + ?, 3), updated_at = NOW() WHERE id = ?`,
            [it.net_weight, fineWt, existingInv.id],
            conn
          );
        } else {
          await execute(
            `INSERT INTO metal_inventory (branch_id, metal_id, purity_id, gross_weight, fine_weight, avg_cost_per_gm) VALUES (?, ?, ?, ?, ?, ?)`,
            [pur.branch_id, it.metal_id, it.purity_id, it.net_weight, fineWt, it.rate_per_gm],
            conn
          );
        }
        await execute(
          `INSERT INTO stock_transactions (branch_id, layer_type, item_ref_id, item_name, txn_type, qty_delta, weight_delta, fine_weight_delta, value_delta, reference_type, reference_id, notes, created_by)
           VALUES (?, 'Metal', ?, ?, 'IN_PURCHASE', 1, ?, ?, ?, 'Purchase', ?, ?, ?)`,
          [pur.branch_id, it.purity_id, it.description, it.net_weight, fineWt, pur.subtotal, pur.purchase_no, `GRN ${grnNo} QC Passed from ${supplier.name}`, user?.fullName || 'Manager'],
          conn
        );
      }
    }

    const unpaid = round2(Number(pur.total_amount) - paid);
    await execute('UPDATE suppliers SET payable_balance = ROUND(payable_balance + ?, 2) WHERE id = ?', [unpaid, pur.supplier_id], conn);

    await postJournalEntry(
      {
        voucherNo: `JV-PUR-${pur.id}`,
        voucherType: 'Purchase Invoice',
        branchId: pur.branch_id,
        entryDate: today,
        narration: `GRN ${grnNo} for PO ${pur.purchase_no} from ${supplier.name}`,
        referenceType: 'Purchase',
        referenceId: String(pur.id),
        createdBy: user?.fullName || 'Manager',
        lines: [
          { accountCode: '1003', debit: Number(pur.subtotal) },
          ...(Number(pur.gst_amount) > 0 ? [{ accountCode: '1007', debit: Number(pur.gst_amount) }] : []),
          { accountCode: '2001', credit: Number(pur.total_amount), partyType: 'Supplier', partyId: pur.supplier_id },
        ],
      },
      conn
    );

    if (paid > 0) {
      await postJournalEntry(
        {
          voucherNo: `JV-PURPAY-${pur.id}`,
          voucherType: 'Payment',
          branchId: pur.branch_id,
          entryDate: today,
          narration: `Payment on GRN ${grnNo}`,
          referenceType: 'Purchase',
          referenceId: String(pur.id),
          createdBy: user?.fullName || 'Manager',
          lines: [
            { accountCode: '2001', debit: paid, partyType: 'Supplier', partyId: pur.supplier_id },
            { accountCode: '1002', credit: paid },
          ],
        },
        conn
      );
    }
  });

  return { purchase: await queryOne('SELECT * FROM purchases WHERE id = ?', [id]) };
}

export async function getPurchaseDetail(id) {
  const purchase = await queryOne(
    `SELECT p.*, s.name AS supplier_name, s.gstin AS supplier_gstin, b.name AS branch_name
     FROM purchases p
     JOIN suppliers s ON s.id = p.supplier_id
     JOIN branches b ON b.id = p.branch_id
     WHERE p.id = ?`,
    [id]
  );
  if (!purchase) return null;
  const items = await query(
    `SELECT pi.*, m.name AS metal_name, pu.code AS purity_code
     FROM purchase_items pi
     LEFT JOIN metals m ON m.id = pi.metal_id
     LEFT JOIN purities pu ON pu.id = pi.purity_id
     WHERE pi.purchase_id = ?`,
    [id]
  );
  return { purchase, items };
}

export async function returnPurchase(id, { reason = 'Returned to Supplier' }, user) {
  const pur = await queryOne('SELECT * FROM purchases WHERE id = ?', [id]);
  if (!pur) return { notFound: true };
  if (pur.status !== 'Received') return { invalidState: true, status: pur.status };

  await withTransaction(async (conn) => {
    await execute(
      `UPDATE purchases SET status = 'Returned', notes = ? WHERE id = ?`,
      [`${pur.notes ? `${pur.notes} | ` : ''}Returned: ${reason}`, id],
      conn
    );

    const items = await query('SELECT * FROM purchase_items WHERE purchase_id = ?', [id], conn);
    for (const it of items) {
      if (it.metal_id && it.purity_id) {
        const invRow = await queryOne(
          'SELECT id, gross_weight, fine_weight FROM metal_inventory WHERE branch_id = ? AND metal_id = ? AND purity_id = ? FOR UPDATE',
          [pur.branch_id, it.metal_id, it.purity_id],
          conn
        );
        if (!invRow || Number(invRow.gross_weight) + 0.0001 < Number(it.net_weight)) {
          throw new Error(`Insufficient metal inventory (${invRow?.gross_weight || 0}g available) to return ${it.net_weight}g`);
        }
        const purRow = await queryOne('SELECT fineness FROM purities WHERE id = ?', [it.purity_id], conn);
        const fineWt = round3(Number(it.net_weight) * Number(purRow?.fineness || 0.916));
        await execute(
          `UPDATE metal_inventory
           SET gross_weight = ROUND(gross_weight - ?, 3), fine_weight = GREATEST(0, ROUND(fine_weight - ?, 3)), updated_at = NOW()
           WHERE id = ?`,
          [it.net_weight, fineWt, invRow.id],
          conn
        );
        await execute(
          `INSERT INTO stock_transactions (branch_id, layer_type, item_ref_id, item_name, txn_type, qty_delta, weight_delta, fine_weight_delta, value_delta, reference_type, reference_id, notes, created_by)
           VALUES (?, 'Metal', ?, ?, 'OUT_PURCHASE_RETURN', -1, ?, ?, ?, 'Purchase', ?, ?, ?)`,
          [pur.branch_id, it.purity_id, it.description, -Number(it.net_weight), -fineWt, -Number(pur.subtotal), pur.purchase_no, `Purchase Return: ${reason}`, user?.fullName || 'Manager'],
          conn
        );
      }
    }

    const unpaid = round2(Math.max(0, Number(pur.total_amount) - Number(pur.paid_amount)));
    await execute(
      'UPDATE suppliers SET payable_balance = GREATEST(0, ROUND(payable_balance - ?, 2)) WHERE id = ?',
      [unpaid, pur.supplier_id],
      conn
    );

    await postJournalEntry(
      {
        voucherNo: `JV-PRET-${pur.id}`,
        voucherType: 'Journal',
        branchId: pur.branch_id,
        entryDate: new Date().toISOString().slice(0, 10),
        narration: `Purchase Return ${pur.purchase_no}: ${reason}`,
        referenceType: 'Purchase',
        referenceId: String(pur.id),
        createdBy: user?.fullName || 'Manager',
        lines: [
          ...(unpaid > 0 ? [{ accountCode: '2001', debit: unpaid, partyType: 'Supplier', partyId: pur.supplier_id }] : []),
          ...(Number(pur.paid_amount) > 0 ? [{ accountCode: '1002', debit: Number(pur.paid_amount) }] : []),
          { accountCode: '1003', credit: Number(pur.subtotal) },
          ...(Number(pur.gst_amount) > 0 ? [{ accountCode: '1007', credit: Number(pur.gst_amount) }] : []),
        ],
      },
      conn
    );

    await logAudit(
      {
        userId: user?.id,
        userName: user?.fullName || 'Manager',
        module: 'Purchases',
        action: 'PURCHASE_RETURN',
        referenceType: 'Purchase',
        referenceId: pur.purchase_no,
        oldValue: { status: pur.status },
        newValue: { status: 'Returned', reason },
      },
      conn
    );
  });

  return { purchase: await queryOne('SELECT * FROM purchases WHERE id = ?', [id]) };
}

// ---------------- KARIGAR / JOB WORK ----------------
export async function listKarigarsAndJobs() {
  const [karigars, rawJobs] = await Promise.all([
    query('SELECT * FROM karigars ORDER BY id ASC'),
    query(
      `SELECT kj.*, k.name AS karigar_name, k.loss_threshold_percent, m.name AS metal_name, p.code AS purity_code, b.name AS branch_name
       FROM karigar_jobs kj
       JOIN karigars k ON k.id = kj.karigar_id
       JOIN metals m ON m.id = kj.metal_id
       JOIN purities p ON p.id = kj.purity_id
       JOIN branches b ON b.id = kj.branch_id
       ORDER BY kj.id DESC`
    ),
  ]);

  const jobs = await Promise.all(
    rawJobs.map(async (job) => {
      const ratePerGm = round2(Number(job.rate_per_gm || 0));
      const issuedWt = Number(job.issued_weight || 0);
      const actualLossWt = Number(job.actual_loss_weight || 0);
      const labour = round2(Number(job.labour_charges || 0));
      const isCompleted = job.status === 'Completed';
      const actualWastagePct = isCompleted && issuedWt > 0 ? round2((actualLossWt / issuedWt) * 100) : 0;
      const wastageCost = isCompleted ? round2(actualLossWt * ratePerGm) : 0;
      const totalMfgCost = round2(wastageCost + labour);
      return {
        ...job,
        metal_rate_per_gm: ratePerGm,
        actual_wastage_percent: actualWastagePct,
        wastage_cost: wastageCost,
        total_manufacturing_cost: totalMfgCost,
      };
    })
  );

  return { karigars, jobs };
}

export async function createKarigar(payload, user) {
  const { name, mobile, address = '', specialization = '', goldLimitGm = 250, rateType = 'Per Gram', labourRate = 550, lossThresholdPercent = 1.5 } = payload;
  const seqRow = await queryOne('SELECT COALESCE(MAX(id), 0) + 1 AS nxt FROM karigars');
  const code = `KAR-${String(Number(seqRow?.nxt || 1)).padStart(2, '0')}`;
  const info = await execute(
    `INSERT INTO karigars (karigar_code, name, mobile, address, specialization, gold_limit_gm, rate_type, labour_rate, loss_threshold_percent)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [code, String(name).trim(), String(mobile).trim(), address, specialization, Number(goldLimitGm), rateType, Number(labourRate), Number(lossThresholdPercent)]
  );

  await logAudit({
    userId: user?.id,
    userName: user?.fullName || 'Staff',
    module: 'Karigar',
    action: 'CREATE_KARIGAR',
    referenceType: 'Karigar',
    referenceId: code,
    newValue: { name, mobile, specialization },
  });

  return queryOne('SELECT * FROM karigars WHERE id = ?', [Number(info.insertId)]);
}

export async function payKarigarLabour(id, { amount, paymentMode = 'Bank', referenceNo = '', notes = '', branchId }, user) {
  const amt = round2(Number(amount || 0));
  const kar = await queryOne('SELECT * FROM karigars WHERE id = ?', [id]);
  if (!kar) return { notFound: true };
  if (amt > Number(kar.cash_outstanding) + 0.01) {
    return { exceedsOutstanding: true, outstanding: kar.cash_outstanding };
  }

  const bId = Number(branchId || user?.branchId || 1);
  const today = new Date().toISOString().slice(0, 10);

  await withTransaction(async (conn) => {
    await execute('UPDATE karigars SET cash_outstanding = GREATEST(0, ROUND(cash_outstanding - ?, 2)) WHERE id = ?', [amt, id], conn);
    const seqRow = await queryOne('SELECT COALESCE(MAX(id), 0) + 1 AS nxt FROM payments', [], conn);
    const seq = Number(seqRow?.nxt || 1);
    const vNo = `PAY-2026-${String(seq).padStart(3, '0')}`;

    await execute(
      `INSERT INTO payments (voucher_no, branch_id, party_type, party_id, party_name, reference_type, reference_id, payment_direction, payment_date, payment_mode, amount, reference_no, notes, created_by)
       VALUES (?, ?, 'Karigar', ?, ?, 'Karigar', ?, 'Out', ?, ?, ?, ?, ?, ?)`,
      [vNo, bId, kar.id, kar.name, kar.id, today, paymentMode, amt, referenceNo, notes || `Karigar labour settlement for ${kar.karigar_code}`, user?.fullName || 'Staff'],
      conn
    );

    await execute(
      `INSERT IGNORE INTO karigar_payments (voucher_no, karigar_id, branch_id, payment_date, payment_mode, amount, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [vNo, kar.id, bId, today, paymentMode, amt, notes || 'Labour settlement', user?.fullName || 'Staff'],
      conn
    );
    await execute(
      `INSERT IGNORE INTO karigar_settlements (settlement_no, karigar_id, settlement_date, metal_settled_gm, cash_settled, remarks, settled_by)
       VALUES (?, ?, ?, 0, ?, ?, ?)`,
      [`KSTL-${seq}`, kar.id, today, amt, notes || 'Cash/Bank labour settlement', user?.fullName || 'Staff'],
      conn
    );

    await postJournalEntry(
      {
        voucherNo: `JV-${vNo}`,
        voucherType: 'Payment',
        branchId: bId,
        entryDate: today,
        narration: `Karigar labour settlement ${vNo} to ${kar.name}`,
        referenceType: 'Karigar',
        referenceId: String(kar.id),
        createdBy: user?.fullName || 'Staff',
        lines: [
          { accountCode: '5005', debit: amt, partyType: 'Karigar', partyId: kar.id },
          { accountCode: paymentMode === 'Cash' ? '1001' : '1002', credit: amt },
        ],
      },
      conn
    );

    await logAudit(
      {
        userId: user?.id,
        userName: user?.fullName || 'Staff',
        module: 'Karigar',
        action: 'SETTLE_LABOUR',
        referenceType: 'Karigar',
        referenceId: kar.karigar_code,
        newValue: { amount: amt, paymentMode, voucherNo: vNo },
      },
      conn
    );
  });

  return { karigar: await queryOne('SELECT * FROM karigars WHERE id = ?', [id]) };
}

export async function createKarigarJob(payload, user) {
  const { karigarId, branchId, designName, orderRef, metalId = 1, purityId = 2, issuedWeight, expectedLossPercent = 1.5, labourCharges = 0, dueDate, notes } = payload;
  const iw = round3(Number(issuedWeight));
  const expLossPct = Number(expectedLossPercent);
  const expectedReturn = round3(iw * (1 - expLossPct / 100));
  const bId = Number(branchId || user?.branchId || 1);

  const jobId = await withTransaction(async (conn) => {
    const kar = await queryOne('SELECT * FROM karigars WHERE id = ? FOR UPDATE', [Number(karigarId)], conn);
    if (!kar) throw new Error('Karigar not found');

    const seqRow = await queryOne('SELECT COALESCE(MAX(id), 0) + 1 AS nxt FROM karigar_jobs', [], conn);
    const seq = Number(seqRow?.nxt || 1);
    const jobNo = `JOB-2026-${String(seq).padStart(3, '0')}`;

    const info = await execute(
      `INSERT INTO karigar_jobs (job_no, branch_id, karigar_id, order_ref, design_name, metal_id, purity_id, issued_weight, expected_loss_percent, expected_return_weight, labour_charges, status, due_date, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'In Progress', ?, ?)`,
      [
        jobNo,
        bId,
        kar.id,
        orderRef || '',
        designName,
        Number(metalId),
        Number(purityId),
        iw,
        expLossPct,
        expectedReturn,
        round2(Number(labourCharges)),
        dueDate || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
        notes || '',
      ],
      conn
    );

    const newJobId = Number(info.insertId);
    const today = new Date().toISOString().slice(0, 10);
    const purityRow = await queryOne('SELECT fineness FROM purities WHERE id = ?', [Number(purityId)], conn);
    const fineIw = round3(iw * Number(purityRow?.fineness || 0.916));

    await execute(
      `INSERT IGNORE INTO karigar_material_issues (issue_no, job_id, karigar_id, issue_date, metal_id, purity_id, gross_weight, fine_weight, issued_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [`KMI-${seq}`, newJobId, kar.id, today, Number(metalId), Number(purityId), iw, fineIw, user?.fullName || 'Staff'],
      conn
    );

    await execute(
      `INSERT INTO karigar_job_materials (job_id, material_type, metal_id, purity_id, issued_weight, returned_weight)
       VALUES (?, 'Primary Metal', ?, ?, ?, 0)`,
      [newJobId, Number(metalId), Number(purityId), iw],
      conn
    );

    await execute('UPDATE karigars SET metal_outstanding_gm = ROUND(metal_outstanding_gm + ?, 3) WHERE id = ?', [iw, kar.id], conn);

    await execute(
      `INSERT INTO metal_ledger (entity_type, entity_id, entity_name, branch_id, metal_id, purity_id, txn_date, particular, gross_weight, fine_weight_in, fine_weight_out, fine_balance, reference_type, reference_id)
       VALUES ('Karigar', ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 'KarigarJob', ?)`,
      [kar.id, kar.name, bId, Number(metalId), Number(purityId), today, `Issued for ${designName}`, iw, iw, round3(Number(kar.metal_outstanding_gm) + iw), jobNo],
      conn
    );

    return newJobId;
  });

  return queryOne('SELECT * FROM karigar_jobs WHERE id = ?', [jobId]);
}

export async function returnKarigarJob(jobId, { actualReturnWeight, labourCharges }, user) {
  const job = await queryOne(
    'SELECT kj.*, k.name AS karigar_name FROM karigar_jobs kj JOIN karigars k ON k.id = kj.karigar_id WHERE kj.id = ?',
    [jobId]
  );
  if (!job) return { notFound: true };
  if (job.status === 'Completed') return { alreadyCompleted: true };

  const actRet = round3(Number(actualReturnWeight));
  const actLoss = round3(Math.max(0, Number(job.issued_weight) - actRet));
  const expLoss = round3(Number(job.issued_weight) - Number(job.expected_return_weight));
  const excessLoss = round3(Math.max(0, actLoss - expLoss));
  const finalLabour = labourCharges !== undefined ? round2(Number(labourCharges)) : Number(job.labour_charges);

  await withTransaction(async (conn) => {
    await execute(
      `UPDATE karigar_jobs
       SET actual_return_weight = ?, actual_loss_weight = ?, excess_loss_weight = ?,
           labour_charges = ?, status = 'Completed', returned_at = NOW()
       WHERE id = ?`,
      [actRet, actLoss, excessLoss, finalLabour, jobId],
      conn
    );

    await execute(
      `INSERT IGNORE INTO karigar_material_returns (return_no, job_id, karigar_id, return_date, finished_weight, scrap_weight, loss_weight, received_by)
       VALUES (?, ?, ?, CURDATE(), ?, 0, ?, ?)`,
      [`KMR-${job.id}`, job.id, job.karigar_id, actRet, actLoss, user?.fullName || 'Staff'],
      conn
    );

    await execute(
      `INSERT INTO karigar_losses (job_id, karigar_id, expected_loss_gm, actual_loss_gm, excess_loss_gm, approval_status, approved_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [job.id, job.karigar_id, expLoss, actLoss, excessLoss, excessLoss > 0 ? 'Flagged' : 'Approved', user?.fullName || 'Staff'],
      conn
    );

    await execute(
      `UPDATE karigars
       SET metal_outstanding_gm = GREATEST(0, ROUND(metal_outstanding_gm - ?, 3)),
           cash_outstanding = ROUND(cash_outstanding + ?, 2)
       WHERE id = ?`,
      [job.issued_weight, finalLabour, job.karigar_id],
      conn
    );

    if (excessLoss > 0) {
      await createNotification(
        {
          branchId: job.branch_id,
          type: 'KarigarLoss',
          priority: 'High',
          title: `Excess Loss Alert on ${job.job_no}`,
          message: `${job.karigar_name} returned ${actRet}g vs ${job.expected_return_weight}g expected (${excessLoss}g excess loss).`,
          linkPath: '/karigar',
        },
        conn
      );
    }
  });

  return { job: await queryOne('SELECT * FROM karigar_jobs WHERE id = ?', [jobId]) };
}

// ---------------- REPAIRS ----------------
export async function listRepairs() {
  const rows = await query(
    `SELECT r.*, c.full_name AS customer_name, c.mobile AS customer_mobile, k.name AS karigar_name, b.name AS branch_name
     FROM repairs r
     JOIN customers c ON c.id = r.customer_id
     LEFT JOIN karigars k ON k.id = r.karigar_id
     JOIN branches b ON b.id = r.branch_id
     ORDER BY r.id DESC`
  );
  return Promise.all(
    rows.map(async (r) => ({
      ...r,
      images: await query('SELECT * FROM repair_images WHERE repair_id = ? ORDER BY id DESC', [r.id]),
    }))
  );
}

export async function addRepairImage(repairId, { stage, filePath, caption }, user) {
  const rep = await queryOne('SELECT id, repair_no FROM repairs WHERE id = ?', [repairId]);
  if (!rep) return null;
  const info = await execute(
    `INSERT INTO repair_images (repair_id, stage, file_path, caption, uploaded_by) VALUES (?, ?, ?, ?, ?)`,
    [repairId, stage, filePath, caption || '', user?.fullName || 'Staff']
  );
  return queryOne('SELECT * FROM repair_images WHERE id = ?', [Number(info.insertId)]);
}

export async function createRepair(payload, user) {
  const { customerId, branchId, ornamentName, problemDescription, receivedWeight, estimatedCost = 0, karigarId, expectedDate, notes } = payload;
  const bId = Number(branchId || user?.branchId || 1);
  const expDate = expectedDate || new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);

  const newRepairId = await withTransaction(async (conn) => {
    const seqRow = await queryOne('SELECT COALESCE(MAX(id), 0) + 1 AS nxt FROM repairs', [], conn);
    const repairNo = `REP-2026-${String(Number(seqRow?.nxt || 1)).padStart(3, '0')}`;

    const info = await execute(
      `INSERT INTO repairs (repair_no, branch_id, customer_id, ornament_name, problem_description, received_weight, estimated_cost, karigar_id, expected_date, status, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Received', ?)`,
      [repairNo, bId, Number(customerId), ornamentName, problemDescription, round3(Number(receivedWeight)), round2(Number(estimatedCost)), karigarId ? Number(karigarId) : null, expDate, notes || ''],
      conn
    );

    const newId = Number(info.insertId);
    await execute(
      `INSERT IGNORE INTO repair_orders (repair_no, branch_id, customer_id, order_date, expected_date, estimated_cost, final_charges, status)
       VALUES (?, ?, ?, CURDATE(), ?, ?, 0, 'Received')`,
      [repairNo, bId, Number(customerId), expDate, round2(Number(estimatedCost))],
      conn
    );
    await execute(
      `INSERT INTO repair_items (repair_id, item_name, issue_description, received_weight, metal_purity)
       VALUES (?, ?, ?, ?, '22K')`,
      [newId, ornamentName, problemDescription, round3(Number(receivedWeight))],
      conn
    );
    await execute(
      `INSERT INTO repair_status_history (repair_id, from_status, to_status, remarks, updated_by)
       VALUES (?, NULL, 'Received', ?, ?)`,
      [newId, notes || 'Received at showroom repair desk', user?.fullName || 'Staff'],
      conn
    );

    return newId;
  });

  return queryOne('SELECT * FROM repairs WHERE id = ?', [newRepairId]);
}

export async function updateRepairStatus(id, { status, finalCharges, karigarId, materialUsedGm, notes, collectPayment, paymentMode = 'UPI' }, user) {
  const existing = await queryOne('SELECT * FROM repairs WHERE id = ?', [id]);
  if (!existing) return null;

  const charges = finalCharges !== undefined ? round2(Number(finalCharges)) : Number(existing.final_charges || existing.estimated_cost);
  const today = new Date().toISOString().slice(0, 10);

  await withTransaction(async (conn) => {
    await execute(
      `UPDATE repairs
       SET status = ?,
           final_charges = ?,
           karigar_id = COALESCE(?, karigar_id),
           material_used_gm = COALESCE(?, material_used_gm),
           notes = COALESCE(?, notes),
           actual_date = CASE WHEN ? = 'Delivered' THEN CURDATE() ELSE actual_date END
       WHERE id = ?`,
      [
        status,
        charges,
        karigarId !== undefined ? (karigarId ? Number(karigarId) : null) : null,
        materialUsedGm !== undefined ? round3(Number(materialUsedGm)) : null,
        notes !== undefined ? notes : null,
        status,
        id,
      ],
      conn
    );

    await execute(
      `INSERT INTO repair_status_history (repair_id, from_status, to_status, remarks, updated_by)
       VALUES (?, ?, ?, ?, ?)`,
      [id, existing.status, status, notes || `Status updated to ${status}`, user?.fullName || 'Staff'],
      conn
    );
    await execute(`UPDATE repair_orders SET status = ?, final_charges = ? WHERE repair_no = ?`, [status, charges, existing.repair_no], conn);

    if (status === 'Ready' || status === 'Delivered') {
      await execute(
        `INSERT INTO customer_notifications (customer_id, type, title, message, is_read)
         VALUES (?, 'Repair', ?, ?, 0)`,
        [
          existing.customer_id,
          `Repair ${existing.repair_no} is ${status}`,
          `${existing.ornament_name} repair update: ${status}${charges > 0 ? ` (Charges ₹${charges})` : ''}.`,
        ],
        conn
      );
    }

    if (status === 'Delivered' && collectPayment && charges > 0) {
      const cust = await queryOne('SELECT full_name FROM customers WHERE id = ?', [existing.customer_id], conn);
      const seqRow = await queryOne('SELECT COALESCE(MAX(id), 0) + 1 AS nxt FROM payments', [], conn);
      const vNo = `RCP-2026-${String(Number(seqRow?.nxt || 1)).padStart(3, '0')}`;
      const pInfo = await execute(
        `INSERT INTO payments (voucher_no, branch_id, party_type, party_id, party_name, reference_type, reference_id, payment_direction, payment_date, payment_mode, amount, reference_no, notes, created_by)
         VALUES (?, ?, 'Customer', ?, ?, 'Repair', ?, 'In', ?, ?, ?, ?, ?, ?)`,
        [vNo, existing.branch_id, existing.customer_id, cust?.full_name || 'Customer', existing.id, today, paymentMode, charges, existing.repair_no, `Repair delivery payment for ${existing.repair_no}`, user?.fullName || 'Staff'],
        conn
      );

      await execute(
        `INSERT INTO repair_payments (repair_id, payment_id, payment_date, payment_mode, amount) VALUES (?, ?, ?, ?, ?)`,
        [existing.id, Number(pInfo.insertId), today, paymentMode, charges],
        conn
      );

      await postJournalEntry(
        {
          voucherNo: `JV-REP-${existing.id}`,
          voucherType: 'Receipt',
          branchId: existing.branch_id,
          entryDate: today,
          narration: `Repair service receipt ${existing.repair_no}`,
          referenceType: 'Repair',
          referenceId: String(existing.id),
          createdBy: user?.fullName || 'Staff',
          lines: [
            { accountCode: paymentMode === 'Cash' ? '1001' : '1002', debit: charges },
            { accountCode: '4003', credit: charges },
          ],
        },
        conn
      );
    }
  });

  return queryOne('SELECT * FROM repairs WHERE id = ?', [id]);
}

// ---------------- HALLMARK / HUID ----------------
export async function listHallmarkRequests() {
  const requests = await query(
    `SELECT hr.*, b.name AS branch_name
     FROM hallmark_requests hr
     JOIN branches b ON b.id = hr.branch_id
     ORDER BY hr.id DESC`
  );
  return Promise.all(
    requests.map(async (r) => ({
      ...r,
      items: await query('SELECT * FROM hallmark_items WHERE request_id = ?', [r.id]),
    }))
  );
}

export async function createHallmarkRequest({ branchId, centreName = 'Jamnagar BIS Assay & Hallmarking Centre', ornamentIds = [], hallmarkCharges = 45, notes }, user) {
  const reqId = await withTransaction(async (conn) => {
    const seqRow = await queryOne('SELECT COALESCE(MAX(id), 0) + 1 AS nxt FROM hallmark_requests', [], conn);
    let seq = Number(seqRow?.nxt || 1);
    let reqNo = `HLM-2026-${String(seq).padStart(3, '0')}`;
    while (await queryOne('SELECT 1 AS found FROM hallmark_requests WHERE request_no = ?', [reqNo], conn)) {
      seq += 1;
      reqNo = `HLM-2026-${String(seq).padStart(3, '0')}`;
    }
    const today = new Date().toISOString().slice(0, 10);
    const bId = Number(branchId || user?.branchId || 1);

    const info = await execute(
      `INSERT INTO hallmark_requests (request_no, branch_id, centre_name, submitted_date, expected_date, status, total_pieces, hallmark_charges, notes)
       VALUES (?, ?, ?, ?, ?, 'Submitted', ?, ?, ?)`,
      [reqNo, bId, centreName, today, new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10), ornamentIds.length, round2(Number(hallmarkCharges) * ornamentIds.length), notes || ''],
      conn
    );

    const newReqId = Number(info.insertId);
    await execute(
      `INSERT INTO hallmark_status_history (request_id, from_status, to_status, remarks, updated_by)
       VALUES (?, NULL, 'Submitted', ?, ?)`,
      [newReqId, `Submitted ${ornamentIds.length} piece(s) to ${centreName}`, user?.fullName || 'Staff'],
      conn
    );

    for (const oId of ornamentIds) {
      const orn = await queryOne(
        'SELECT o.id, o.ornament_code, o.name, o.gross_weight, p.code AS purity_code FROM ornaments o JOIN purities p ON p.id = o.purity_id WHERE o.id = ?',
        [Number(oId)],
        conn
      );
      if (!orn) continue;
      await execute(
        `INSERT INTO hallmark_items (request_id, ornament_id, ornament_code, ornament_name, gross_weight, purity_code, verification_status)
         VALUES (?, ?, ?, ?, ?, ?, 'Pending')`,
        [newReqId, orn.id, orn.ornament_code, orn.name, orn.gross_weight, orn.purity_code],
        conn
      );
      await execute(
        `INSERT INTO hallmark_request_items (request_id, ornament_id, ornament_code, gross_weight, purity_code, status)
         VALUES (?, ?, ?, ?, ?, 'Pending')`,
        [newReqId, orn.id, orn.ornament_code, orn.gross_weight, orn.purity_code],
        conn
      );
      await execute(`UPDATE ornaments SET status = 'Hallmarking', hallmark_status = 'Submitted' WHERE id = ?`, [orn.id], conn);
      await execute(
        `INSERT INTO ornament_status_history (ornament_id, from_status, to_status, reason, reference_type, reference_id, changed_by)
         VALUES (?, 'Available', 'Hallmarking', ?, 'HallmarkRequest', ?, ?)`,
        [orn.id, `Sent for BIS hallmarking (${reqNo})`, reqNo, user?.fullName || 'Staff'],
        conn
      );
    }

    return newReqId;
  });

  return queryOne('SELECT * FROM hallmark_requests WHERE id = ?', [reqId]);
}

export async function verifyHallmarkItem(itemId, huid, user) {
  const cleanHuid = String(huid).trim().toUpperCase();
  const item = await queryOne('SELECT * FROM hallmark_items WHERE id = ?', [itemId]);
  if (!item) return null;

  await withTransaction(async (conn) => {
    await execute(`UPDATE hallmark_items SET huid = ?, verification_status = 'Verified', verified_at = NOW() WHERE id = ?`, [cleanHuid, itemId], conn);
    await execute(`UPDATE hallmark_request_items SET huid = ?, status = 'Verified' WHERE request_id = ? AND ornament_id = ?`, [cleanHuid, item.request_id, item.ornament_id], conn);
    await execute(`UPDATE ornaments SET huid = ?, is_hallmarked = 1, hallmark_status = 'Verified', hallmark_date = CURDATE(), status = 'Available' WHERE id = ?`, [cleanHuid, item.ornament_id], conn);
    await execute(
      `INSERT IGNORE INTO huid_records (ornament_id, huid, purity_verified, verified_date, certificate_ref, status)
       VALUES (?, ?, ?, CURDATE(), ?, 'Verified')`,
      [item.ornament_id, cleanHuid, item.purity_code || '22K', item.ornament_code],
      conn
    );
    await execute(
      `INSERT INTO ornament_status_history (ornament_id, from_status, to_status, reason, reference_type, reference_id, changed_by)
       VALUES (?, 'Hallmarking', 'Available', ?, 'HallmarkItem', ?, ?)`,
      [item.ornament_id, `Verified BIS HUID ${cleanHuid}`, String(itemId), user?.fullName || 'Staff'],
      conn
    );
    await execute(
      `INSERT INTO ornament_timeline (ornament_id, event_type, title, description, reference_type, reference_id, created_by)
       VALUES (?, 'Hallmark', ?, 'BIS HUID assigned and verified; ornament moved to Available stock.', 'HallmarkItem', ?, ?)`,
      [item.ornament_id, `BIS HUID Assigned (${cleanHuid})`, String(itemId), user?.fullName || 'Staff'],
      conn
    );

    const pendingRow = await queryOne(
      `SELECT COUNT(*) AS cnt FROM hallmark_items WHERE request_id = ? AND verification_status != 'Verified'`,
      [item.request_id],
      conn
    );
    if (Number(pendingRow?.cnt || 0) === 0) {
      await execute(`UPDATE hallmark_requests SET status = 'Verified' WHERE id = ?`, [item.request_id], conn);
      await execute(
        `INSERT INTO hallmark_status_history (request_id, from_status, to_status, remarks, updated_by)
         VALUES (?, 'Submitted', 'Verified', 'All pieces HUID verified', ?)`,
        [item.request_id, user?.fullName || 'Staff'],
        conn
      );
    }
  });

  return queryOne('SELECT * FROM hallmark_items WHERE id = ?', [itemId]);
}

// ---------------- SCHEMES ----------------
export async function listSchemes() {
  const [schemes, enrollments] = await Promise.all([
    query('SELECT * FROM schemes ORDER BY id ASC'),
    query(
      `SELECT cs.*, s.name AS scheme_name, s.duration_months, s.bonus_percent, c.full_name AS customer_name, c.mobile AS customer_mobile
       FROM customer_schemes cs
       JOIN schemes s ON s.id = cs.scheme_id
       JOIN customers c ON c.id = cs.customer_id
       ORDER BY cs.id DESC`
    ),
  ]);
  const enriched = await Promise.all(
    enrollments.map(async (e) => ({
      ...e,
      installments: await query('SELECT * FROM scheme_installments WHERE enrollment_id = ? ORDER BY installment_no ASC', [e.id]),
    }))
  );
  return { schemes, enrollments: enriched };
}

export async function createScheme({ name, durationMonths, minMonthlyAmount, bonusPercent = 0, bonusDescription = '' }) {
  const seqRow = await queryOne('SELECT COALESCE(MAX(id), 0) + 1 AS nxt FROM schemes');
  const code = `SCH-${String(Number(seqRow?.nxt || 1)).padStart(3, '0')}`;
  const info = await execute(
    `INSERT INTO schemes (scheme_code, name, duration_months, min_monthly_amount, bonus_percent, bonus_description)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [code, String(name).trim(), Number(durationMonths), round2(Number(minMonthlyAmount)), round2(Number(bonusPercent || 0)), bonusDescription]
  );
  return queryOne('SELECT * FROM schemes WHERE id = ?', [Number(info.insertId)]);
}

export async function enrollScheme({ customerId, schemeId, monthlyAmount, branchId }, user) {
  const scheme = await queryOne('SELECT * FROM schemes WHERE id = ?', [Number(schemeId)]);
  if (!scheme) return { notFound: true };

  const amt = round2(Number(monthlyAmount));
  if (amt < Number(scheme.min_monthly_amount)) {
    return { belowMin: true, minAmount: scheme.min_monthly_amount };
  }

  const enrId = await withTransaction(async (conn) => {
    const seqRow = await queryOne('SELECT COALESCE(MAX(id), 0) + 1 AS nxt FROM customer_schemes', [], conn);
    const enrNo = `ENR-2026-${String(Number(seqRow?.nxt || 1)).padStart(3, '0')}`;
    const start = new Date();
    const startStr = start.toISOString().slice(0, 10);
    const maturity = new Date(start.getFullYear(), start.getMonth() + Number(scheme.duration_months), start.getDate()).toISOString().slice(0, 10);
    const bId = Number(branchId || user?.branchId || 1);

    const info = await execute(
      `INSERT INTO customer_schemes (enrollment_no, branch_id, customer_id, scheme_id, monthly_amount, start_date, maturity_date, installments_paid, total_paid, bonus_earned, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, 0, 'Active')`,
      [enrNo, bId, Number(customerId), scheme.id, amt, startStr, maturity, amt],
      conn
    );

    const newEnrId = Number(info.insertId);
    let firstInstId = null;
    for (let i = 1; i <= Number(scheme.duration_months); i++) {
      const dueDate = new Date(start.getFullYear(), start.getMonth() + (i - 1), start.getDate()).toISOString().slice(0, 10);
      const instInfo = await execute(
        `INSERT INTO scheme_installments (enrollment_id, installment_no, due_date, paid_date, amount, payment_mode, status)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [newEnrId, i, dueDate, i === 1 ? startStr : null, amt, i === 1 ? 'UPI' : null, i === 1 ? 'Paid' : 'Due'],
        conn
      );
      if (i === 1) firstInstId = Number(instInfo.insertId);
    }
    await execute(
      `INSERT INTO scheme_payments (enrollment_id, installment_id, payment_date, payment_mode, amount) VALUES (?, ?, ?, 'UPI', ?)`,
      [newEnrId, firstInstId, startStr, amt],
      conn
    );

    await postJournalEntry(
      {
        voucherNo: `JV-SCH-${newEnrId}-1`,
        voucherType: 'Receipt',
        branchId: bId,
        entryDate: startStr,
        narration: `Scheme enrollment ${enrNo} (${scheme.name}) installment #1`,
        referenceType: 'Scheme',
        referenceId: String(newEnrId),
        createdBy: user?.fullName || 'Staff',
        lines: [
          { accountCode: '1002', debit: amt },
          { accountCode: '2002', credit: amt, partyType: 'Customer', partyId: Number(customerId) },
        ],
      },
      conn
    );

    return newEnrId;
  });

  return { enrollment: await queryOne('SELECT * FROM customer_schemes WHERE id = ?', [enrId]) };
}

export async function paySchemeInstallment(instId, { paymentMode = 'UPI' }, user) {
  const inst = await queryOne(
    `SELECT si.*, cs.branch_id, cs.customer_id, cs.enrollment_no
     FROM scheme_installments si
     JOIN customer_schemes cs ON cs.id = si.enrollment_id
     WHERE si.id = ?`,
    [instId]
  );
  if (!inst || inst.status === 'Paid') return null;

  const today = new Date().toISOString().slice(0, 10);
  await withTransaction(async (conn) => {
    await execute(`UPDATE scheme_installments SET status = 'Paid', paid_date = ?, payment_mode = ? WHERE id = ?`, [today, paymentMode, instId], conn);
    await execute(
      `UPDATE customer_schemes SET installments_paid = installments_paid + 1, total_paid = ROUND(total_paid + ?, 2) WHERE id = ?`,
      [inst.amount, inst.enrollment_id],
      conn
    );
    await execute(
      `INSERT INTO scheme_payments (enrollment_id, installment_id, payment_date, payment_mode, amount) VALUES (?, ?, ?, ?, ?)`,
      [inst.enrollment_id, instId, today, paymentMode, inst.amount],
      conn
    );
    await postJournalEntry(
      {
        voucherNo: `JV-SCH-${inst.enrollment_id}-${inst.installment_no}`,
        voucherType: 'Receipt',
        branchId: inst.branch_id,
        entryDate: today,
        narration: `Scheme ${inst.enrollment_no} installment #${inst.installment_no}`,
        referenceType: 'Scheme',
        referenceId: String(inst.enrollment_id),
        createdBy: user?.fullName || 'Staff',
        lines: [
          { accountCode: paymentMode === 'Cash' ? '1001' : '1002', debit: Number(inst.amount) },
          { accountCode: '2002', credit: Number(inst.amount), partyType: 'Customer', partyId: inst.customer_id },
        ],
      },
      conn
    );
  });

  return queryOne('SELECT * FROM scheme_installments WHERE id = ?', [instId]);
}

export async function redeemSchemeEnrollment(id, user) {
  const enr = await queryOne(
    `SELECT cs.*, s.name AS scheme_name, s.bonus_percent
     FROM customer_schemes cs
     JOIN schemes s ON s.id = cs.scheme_id
     WHERE cs.id = ?`,
    [id]
  );
  if (!enr) return { notFound: true };
  if (enr.status !== 'Active') return { alreadyFinal: true, status: enr.status };

  const bonus = round2((Number(enr.total_paid) * Number(enr.bonus_percent)) / 100);
  const maturityCredit = round2(Number(enr.total_paid) + bonus);
  const today = new Date().toISOString().slice(0, 10);

  await withTransaction(async (conn) => {
    await execute(`UPDATE customer_schemes SET bonus_earned = ?, status = 'Redeemed' WHERE id = ?`, [bonus, id], conn);
    await execute(
      `INSERT IGNORE INTO scheme_maturity (enrollment_id, maturity_date, principal_paid, bonus_amount, total_maturity_value, redemption_mode, redeemed_at, processed_by)
       VALUES (?, ?, ?, ?, ?, 'Advance Credit', NOW(), ?)`,
      [id, today, enr.total_paid, bonus, maturityCredit, user?.fullName || 'Manager'],
      conn
    );
    await execute(`UPDATE customers SET advance_balance = ROUND(advance_balance + ?, 2) WHERE id = ?`, [maturityCredit, enr.customer_id], conn);
    await execute(
      `INSERT INTO customer_notifications (customer_id, type, title, message, is_read) VALUES (?, 'Scheme', ?, ?, 0)`,
      [
        enr.customer_id,
        `Scheme ${enr.enrollment_no} Redeemed`,
        `₹${maturityCredit.toLocaleString('en-IN')} (incl. ₹${bonus.toLocaleString('en-IN')} bonus) credited to your Advance Balance for jewellery purchase.`,
      ],
      conn
    );

    if (bonus > 0) {
      await postJournalEntry(
        {
          voucherNo: `JV-SCH-RDM-${id}`,
          voucherType: 'Journal',
          branchId: enr.branch_id,
          entryDate: today,
          narration: `Scheme maturity bonus for ${enr.enrollment_no} (${enr.scheme_name})`,
          referenceType: 'Scheme',
          referenceId: String(id),
          createdBy: user?.fullName || 'Manager',
          lines: [
            { accountCode: '5004', debit: bonus },
            { accountCode: '2002', credit: bonus, partyType: 'Customer', partyId: enr.customer_id },
          ],
        },
        conn
      );
    }

    await logAudit(
      {
        userId: user?.id,
        userName: user?.fullName || 'Manager',
        module: 'Schemes',
        action: 'REDEEM_SCHEME',
        referenceType: 'CustomerScheme',
        referenceId: enr.enrollment_no,
        newValue: { total_paid: enr.total_paid, bonus, maturityCredit },
      },
      conn
    );
  });

  return { enrollment: await queryOne('SELECT * FROM customer_schemes WHERE id = ?', [id]) };
}

// ---------------- EXPENSES ----------------
export async function listExpenses() {
  return query(
    `SELECT e.*, b.name AS branch_name
     FROM expenses e
     JOIN branches b ON b.id = e.branch_id
     ORDER BY e.id DESC`
  );
}

export async function createExpense({ branchId, categoryId, supplierName, expenseDate, paymentMode = 'Bank', baseAmount, gstAmount = 0, notes }, user) {
  const cat = await queryOne('SELECT * FROM expense_categories WHERE id = ?', [Number(categoryId)]);
  if (!cat) return null;

  const base = round2(Number(baseAmount));
  const gst = round2(Number(gstAmount));
  const total = round2(base + gst);
  const bId = Number(branchId || user?.branchId || 1);
  const dStr = expenseDate || new Date().toISOString().slice(0, 10);

  const expId = await withTransaction(async (conn) => {
    const seqRow = await queryOne('SELECT COALESCE(MAX(id), 0) + 1 AS nxt FROM expenses', [], conn);
    const expNo = `EXP-2026-${String(Number(seqRow?.nxt || 1)).padStart(3, '0')}`;
    const info = await execute(
      `INSERT INTO expenses (expense_no, branch_id, category_id, category_name, supplier_name, expense_date, payment_mode, base_amount, gst_amount, total_amount, status, approved_by, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Approved', ?, ?, ?)`,
      [expNo, bId, cat.id, cat.name, supplierName || '', dStr, paymentMode, base, gst, total, user?.fullName || 'Manager', notes || '', user?.fullName || 'Staff'],
      conn
    );

    const newExpId = Number(info.insertId);
    await postJournalEntry(
      {
        voucherNo: `JV-EXP-${newExpId}`,
        voucherType: 'Payment',
        branchId: bId,
        entryDate: dStr,
        narration: `${cat.name} (${expNo})`,
        referenceType: 'Expense',
        referenceId: String(newExpId),
        createdBy: user?.fullName || 'Staff',
        lines: [
          { accountCode: cat.account_code, debit: base },
          ...(gst > 0 ? [{ accountCode: '1007', debit: gst }] : []),
          { accountCode: paymentMode === 'Cash' ? '1001' : '1002', credit: total },
        ],
      },
      conn
    );
    return newExpId;
  });

  return queryOne('SELECT * FROM expenses WHERE id = ?', [expId]);
}
