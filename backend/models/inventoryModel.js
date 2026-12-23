import { execute, query, queryOne, withTransaction } from '../config/database.js';
import { createNotification, logAudit } from '../services/accountingService.js';
import { round2, round3 } from '../utils/math.js';

export async function getInventoryLayers(branchId) {
  const bParams = branchId ? [branchId] : [];
  const pieces = await query(
    `SELECT o.id, o.ornament_code, o.barcode, o.sku, o.huid, o.name, o.quantity, o.gross_weight, o.net_weight, o.fine_weight,
            o.metal_rate, o.metal_amount, o.making_cost, o.stone_cost, o.hallmark_charge, o.other_cost,
            o.item_discount, o.remarks, o.total_cost, o.selling_price, o.status, o.stock_location, o.created_at,
            c.name AS category_name, m.name AS metal_name, p.code AS purity_code, b.name AS branch_name,
            (SELECT file_path FROM ornament_images oi WHERE oi.ornament_id = o.id ORDER BY oi.is_primary DESC, oi.sort_order ASC LIMIT 1) AS primary_image,
            DATEDIFF(CURDATE(), DATE(o.created_at)) AS age_days
     FROM ornaments o
     JOIN categories c ON c.id = o.category_id
     JOIN metals m ON m.id = o.metal_id
     JOIN purities p ON p.id = o.purity_id
     JOIN branches b ON b.id = o.branch_id
     WHERE 1=1 ${branchId ? 'AND o.branch_id = ?' : ''}
     ORDER BY o.id DESC`,
    bParams
  );

  const metals = await query(
    `SELECT mi.*, m.name AS metal_name, p.code AS purity_code, p.name AS purity_name, b.name AS branch_name,
            COALESCE(mi.avg_cost_per_gm, 0) AS current_rate
     FROM metal_inventory mi
     JOIN metals m ON m.id = mi.metal_id
     JOIN purities p ON p.id = mi.purity_id
     JOIN branches b ON b.id = mi.branch_id
     WHERE 1=1 ${branchId ? 'AND mi.branch_id = ?' : ''}
     ORDER BY m.id, p.fineness DESC`,
    bParams
  );

  const stones = await query(
    `SELECT si.*, s.name AS stone_name, s.shape, s.color, s.grade, b.name AS branch_name
     FROM stone_inventory si
     JOIN stones s ON s.id = si.stone_id
     JOIN branches b ON b.id = si.branch_id
     WHERE 1=1 ${branchId ? 'AND si.branch_id = ?' : ''}
     ORDER BY si.id DESC`,
    bParams
  );

  const looseMaterials = await query(
    `SELECT lm.*, m.name AS metal_name, p.code AS purity_code, b.name AS branch_name
     FROM loose_materials lm
     LEFT JOIN metals m ON m.id = lm.metal_id
     LEFT JOIN purities p ON p.id = lm.purity_id
     JOIN branches b ON b.id = lm.branch_id
     WHERE 1=1 ${branchId ? 'AND lm.branch_id = ?' : ''}
     ORDER BY lm.id DESC`,
    bParams
  );

  const transactions = await query(
    `SELECT st.*, b.name AS branch_name
     FROM stock_transactions st
     JOIN branches b ON b.id = st.branch_id
     WHERE 1=1 ${branchId ? 'AND st.branch_id = ?' : ''}
     ORDER BY st.id DESC
     LIMIT 60`,
    bParams
  );

  const transfers = await query(
    `SELECT st.*, bf.name AS from_branch_name, bt.name AS to_branch_name
     FROM stock_transfers st
     JOIN branches bf ON bf.id = st.from_branch_id
     JOIN branches bt ON bt.id = st.to_branch_id
     ORDER BY st.id DESC`
  );

  const audits = await query(
    `SELECT sa.*, b.name AS branch_name, m.name AS metal_name
     FROM stock_audits sa
     JOIN branches b ON b.id = sa.branch_id
     JOIN metals m ON m.id = sa.metal_id
     ORDER BY sa.id DESC`
  );

  return { pieces, metals, stones, looseMaterials, transactions, transfers, audits };
}

export async function getStockValuation(method) {
  const rows = await query(
    `SELECT o.id, o.ornament_code, o.name, c.name AS category_name, m.name AS metal_name, p.code AS purity_code,
            b.name AS branch_name, o.net_weight, o.fine_weight, o.total_cost, o.selling_price,
            COALESCE(o.metal_rate, 0) AS live_purity_rate,
            COALESCE(o.metal_rate, 0) AS fine_rate
     FROM ornaments o
     JOIN categories c ON c.id = o.category_id
     JOIN metals m ON m.id = o.metal_id
     JOIN purities p ON p.id = o.purity_id
     JOIN branches b ON b.id = o.branch_id
     WHERE o.status IN ('Available', 'Reserved', 'Hallmarking')`
  );

  const valued = rows.map((r) => {
    let methodValue = Number(r.total_cost);
    if (method === 'current_rate') {
      methodValue = round2(Number(r.net_weight) * Number(r.live_purity_rate));
    } else if (method === 'fine_metal') {
      methodValue = round2(Number(r.fine_weight) * Number(r.fine_rate));
    } else if (method === 'weighted_avg') {
      methodValue = round2((Number(r.total_cost) + Number(r.selling_price)) / 2);
    }
    return {
      ...r,
      methodValue,
      unrealizedMargin: round2(Number(r.selling_price) - Number(r.total_cost)),
    };
  });

  const totals = {
    purchaseCost: round2(valued.reduce((s, r) => s + Number(r.total_cost), 0)),
    marketSellingValue: round2(valued.reduce((s, r) => s + Number(r.selling_price), 0)),
    selectedMethodValue: round2(valued.reduce((s, r) => s + Number(r.methodValue), 0)),
  };

  return { method, totals, items: valued };
}

export async function createStockTransfer({ fromBranchId, toBranchId, ornamentIds, notes, user }) {
  const transferId = await withTransaction(async (conn) => {
    const validItems = [];
    for (const id of ornamentIds) {
      const it = await queryOne(
        `SELECT id, ornament_code, name, gross_weight, net_weight, selling_price, branch_id, status
         FROM ornaments WHERE id = ? FOR UPDATE`,
        [Number(id)],
        conn
      );
      if (!it || it.status !== 'Available' || Number(it.branch_id) !== Number(fromBranchId)) {
        throw new Error(`Ornament ${it?.ornament_code || id} is not available at the selected source branch`);
      }
      validItems.push(it);
    }

    const totalWeight = round3(validItems.reduce((s, x) => s + Number(x.gross_weight), 0));
    const totalValue = round2(validItems.reduce((s, x) => s + Number(x.selling_price), 0));
    const seqRow = await queryOne('SELECT COALESCE(MAX(id), 0) + 1 AS nxt FROM stock_transfers', [], conn);
    const seq = Number(seqRow?.nxt || 1);
    const transferNo = `TRF-2026-${String(seq).padStart(3, '0')}`;

    const info = await execute(
      `INSERT INTO stock_transfers (transfer_no, from_branch_id, to_branch_id, status, total_items, total_weight, total_value, requested_by, notes)
       VALUES (?, ?, ?, 'Requested', ?, ?, ?, ?, ?)`,
      [transferNo, Number(fromBranchId), Number(toBranchId), validItems.length, totalWeight, totalValue, user?.fullName || 'Staff', notes || ''],
      conn
    );

    const newTransferId = Number(info.insertId);
    for (const it of validItems) {
      await execute(
        `INSERT INTO stock_transfer_items (transfer_id, ornament_id, ornament_code, ornament_name, gross_weight, net_weight, value)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [newTransferId, it.id, it.ornament_code, it.name, it.gross_weight, it.net_weight, it.selling_price],
        conn
      );
      await execute(`UPDATE ornaments SET status = 'Reserved', updated_at = NOW() WHERE id = ?`, [it.id], conn);
    }

    await logAudit(
      {
        userId: user?.id,
        userName: user?.fullName || 'Staff',
        module: 'Inventory',
        action: 'CREATE_TRANSFER',
        referenceType: 'StockTransfer',
        referenceId: transferNo,
        newValue: { fromBranchId, toBranchId, count: validItems.length, totalWeight },
      },
      conn
    );

    return newTransferId;
  });

  return queryOne('SELECT * FROM stock_transfers WHERE id = ?', [transferId]);
}

export async function advanceStockTransfer({ transferId, nextStatus, user }) {
  const trf = await queryOne('SELECT * FROM stock_transfers WHERE id = ?', [transferId]);
  if (!trf) return { notFound: true };

  const validNext = {
    Requested: ['Approved', 'Rejected'],
    Approved: ['Dispatched'],
    Dispatched: ['Received'],
  };
  if (!validNext[trf.status]?.includes(nextStatus)) {
    return { invalidTransition: true, currentStatus: trf.status };
  }

  await withTransaction(async (conn) => {
    const items = await query('SELECT * FROM stock_transfer_items WHERE transfer_id = ?', [transferId], conn);

    if (nextStatus === 'Approved') {
      await execute(`UPDATE stock_transfers SET status = 'Approved', approved_by = ? WHERE id = ?`, [user?.fullName || 'Manager', transferId], conn);
    } else if (nextStatus === 'Dispatched') {
      await execute(`UPDATE stock_transfers SET status = 'Dispatched', dispatched_at = NOW() WHERE id = ?`, [transferId], conn);
    } else if (nextStatus === 'Received') {
      await execute(`UPDATE stock_transfers SET status = 'Received', received_at = NOW() WHERE id = ?`, [transferId], conn);
      for (const it of items) {
        await execute(`UPDATE ornaments SET branch_id = ?, status = 'Available', updated_at = NOW() WHERE id = ?`, [trf.to_branch_id, it.ornament_id], conn);
        await execute(
          `INSERT INTO ornament_timeline (ornament_id, event_type, title, description, branch_id, reference_type, reference_id, created_by)
           VALUES (?, 'Transfer', 'Branch Transfer Received', ?, ?, 'StockTransfer', ?, ?)`,
          [it.ornament_id, `Transferred via ${trf.transfer_no}`, trf.to_branch_id, trf.transfer_no, user?.fullName || 'Staff'],
          conn
        );
        await execute(
          `INSERT INTO stock_transactions (branch_id, layer_type, item_ref_id, item_name, txn_type, qty_delta, weight_delta, value_delta, reference_type, reference_id, notes, created_by)
           VALUES (?, 'Piece', ?, ?, 'TRANSFER_IN', 1, ?, ?, 'StockTransfer', ?, 'Branch transfer receipt', ?)`,
          [trf.to_branch_id, it.ornament_id, it.ornament_name, it.gross_weight, it.value, trf.transfer_no, user?.fullName || 'Staff'],
          conn
        );
      }
    } else if (nextStatus === 'Rejected') {
      await execute(`UPDATE stock_transfers SET status = 'Rejected', approved_by = ? WHERE id = ?`, [user?.fullName || 'Manager', transferId], conn);
      for (const it of items) {
        await execute(`UPDATE ornaments SET status = 'Available', updated_at = NOW() WHERE id = ?`, [it.ornament_id], conn);
      }
    }
  });

  return { transfer: await queryOne('SELECT * FROM stock_transfers WHERE id = ?', [transferId]) };
}

export async function createStockAudit({ branchId, metalId, physicalWeight, notes, user }) {
  const bId = Number(branchId);
  const mId = Number(metalId);

  const auditId = await withTransaction(async (conn) => {
    const ornSum = await queryOne(
      `SELECT COALESCE(SUM(net_weight), 0) AS wt
       FROM ornaments
       WHERE branch_id = ? AND metal_id = ? AND status IN ('Available', 'Reserved', 'Hallmarking')`,
      [bId, mId],
      conn
    );

    const metalSum = await queryOne(
      `SELECT COALESCE(SUM(gross_weight), 0) AS wt
       FROM metal_inventory
       WHERE branch_id = ? AND metal_id = ?`,
      [bId, mId],
      conn
    );

    const systemWeight = round3(Number(ornSum?.wt || 0) + Number(metalSum?.wt || 0));
    const phys = round3(Number(physicalWeight));
    const varianceWeight = round3(phys - systemWeight);

    const latestRate = await queryOne(
      `SELECT avg_cost_per_gm AS rate_per_gram
       FROM metal_inventory
       WHERE branch_id = ? AND metal_id = ?
       ORDER BY updated_at DESC, id DESC LIMIT 1`,
      [bId, mId],
      conn
    );

    const varianceValue = round2(varianceWeight * Number(latestRate?.rate_per_gram || 0));
    const seqRow = await queryOne('SELECT COALESCE(MAX(id), 0) + 1 AS nxt FROM stock_audits', [], conn);
    const seq = Number(seqRow?.nxt || 1);
    const auditNo = `AUD-2026-${String(seq).padStart(3, '0')}`;
    const status = Math.abs(varianceWeight) > 0.001 ? 'Pending Approval' : 'Balanced';
    const today = new Date().toISOString().slice(0, 10);

    const info = await execute(
      `INSERT INTO stock_audits (audit_no, branch_id, audit_date, metal_id, system_weight, physical_weight, variance_weight, variance_value, status, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [auditNo, bId, today, mId, systemWeight, phys, varianceWeight, varianceValue, status, notes || '', user?.fullName || 'Staff'],
      conn
    );

    const newAuditId = Number(info.insertId);
    if (status === 'Pending Approval') {
      await execute(
        `INSERT INTO approval_requests (branch_id, module, reference_type, reference_id, request_title, request_details_json, requested_by, status)
         VALUES (?, 'Stock Audit', 'StockAudit', ?, ?, ?, ?, 'Pending')`,
        [
          bId,
          newAuditId,
          `Approve Stock Audit Variance (${varianceWeight}g)`,
          JSON.stringify({ auditNo, systemWeight, physicalWeight: phys, varianceWeight, varianceValue }),
          user?.fullName || 'Staff',
        ],
        conn
      );

      await createNotification(
        {
          branchId: bId,
          type: 'StockVariance',
          priority: 'High',
          title: `Stock Variance Detected (${auditNo})`,
          message: `System: ${systemWeight}g vs Physical: ${phys}g (Variance: ${varianceWeight}g)`,
          linkPath: '/inventory',
        },
        conn
      );
    }

    return newAuditId;
  });

  return queryOne('SELECT * FROM stock_audits WHERE id = ?', [auditId]);
}

export async function getInventoryReports(branchId) {
  const bClause = branchId ? 'AND o.branch_id = ?' : '';
  const bParams = branchId ? [branchId] : [];

  const byCategory = await query(
    `SELECT c.name AS category_name, COUNT(o.id) AS pieces,
            COALESCE(SUM(o.gross_weight), 0) AS gross_weight,
            COALESCE(SUM(o.net_weight), 0) AS net_weight,
            COALESCE(SUM(o.total_cost), 0) AS cost_value,
            COALESCE(SUM(o.selling_price), 0) AS selling_value
     FROM categories c
     LEFT JOIN ornaments o ON o.category_id = c.id AND o.status IN ('Available', 'Reserved', 'Hallmarking') ${bClause}
     GROUP BY c.id, c.name
     ORDER BY selling_value DESC`,
    bParams
  );

  const byMetalPurity = await query(
    `SELECT m.name AS metal_name, p.code AS purity_code, COUNT(o.id) AS pieces,
            COALESCE(SUM(o.net_weight), 0) AS net_weight,
            COALESCE(SUM(o.fine_weight), 0) AS fine_weight,
            COALESCE(SUM(o.selling_price), 0) AS selling_value
     FROM ornaments o
     JOIN metals m ON m.id = o.metal_id
     JOIN purities p ON p.id = o.purity_id
     WHERE o.status IN ('Available', 'Reserved', 'Hallmarking') ${bClause}
     GROUP BY m.id, m.name, p.id, p.code, p.fineness
     ORDER BY m.id, p.fineness DESC`,
    bParams
  );

  const byBranch = await query(
    `SELECT b.id, b.name AS branch_name, b.city,
            COUNT(CASE WHEN o.status = 'Available' THEN 1 END) AS available_pieces,
            COUNT(CASE WHEN o.status = 'Reserved' THEN 1 END) AS reserved_pieces,
            COUNT(CASE WHEN o.status = 'Sold' THEN 1 END) AS sold_pieces,
            COALESCE(SUM(CASE WHEN o.status IN ('Available', 'Reserved') THEN o.net_weight ELSE 0 END), 0) AS active_net_weight,
            COALESCE(SUM(CASE WHEN o.status IN ('Available', 'Reserved') THEN o.selling_price ELSE 0 END), 0) AS active_value
     FROM branches b
     LEFT JOIN ornaments o ON o.branch_id = b.id
     WHERE b.is_active = 1
     GROUP BY b.id, b.name, b.city`
  );

  const ageingList = await query(
    `SELECT o.id, o.ornament_code, o.name, c.name AS category_name, p.code AS purity_code, b.name AS branch_name,
            o.net_weight, o.selling_price, o.status, o.created_at,
            DATEDIFF(CURDATE(), DATE(o.created_at)) AS age_days
     FROM ornaments o
     JOIN categories c ON c.id = o.category_id
     JOIN purities p ON p.id = o.purity_id
     JOIN branches b ON b.id = o.branch_id
     WHERE o.status IN ('Available', 'Reserved', 'Hallmarking') ${bClause}
     ORDER BY age_days DESC`,
    bParams
  );

  const ageingBuckets = {
    fresh_0_30: ageingList.filter((a) => Number(a.age_days) <= 30).length,
    mid_31_90: ageingList.filter((a) => Number(a.age_days) > 30 && Number(a.age_days) <= 90).length,
    slow_91_180: ageingList.filter((a) => Number(a.age_days) > 90 && Number(a.age_days) <= 180).length,
    dead_180_plus: ageingList.filter((a) => Number(a.age_days) > 180).length,
  };

  return { byCategory, byMetalPurity, byBranch, ageingBuckets, ageingList };
}

export async function adjustInventory({ layerType, ornamentId, metalInventoryId, stoneInventoryId, looseMaterialId, actionType, weightDelta, reason, user }) {
  return withTransaction(async (conn) => {
    if (layerType === 'Piece') {
      const orn = await queryOne('SELECT * FROM ornaments WHERE id = ? FOR UPDATE', [Number(ornamentId)], conn);
      if (!orn) throw new Error('Ornament not found');
      if (orn.status === 'Sold') throw new Error('Sold ornaments cannot be adjusted');

      const allowedStatuses = ['Melted', 'Scrap', 'Damaged', 'Lost', 'Available', 'Reserved'];
      const targetStatus = allowedStatuses.includes(String(actionType)) ? String(actionType) : 'Damaged';

      await execute(`UPDATE ornaments SET status = ?, updated_at = NOW() WHERE id = ?`, [targetStatus, orn.id], conn);
      await execute(
        `INSERT INTO ornament_timeline (ornament_id, event_type, title, description, branch_id, reference_type, reference_id, created_by)
         VALUES (?, 'Adjustment', ?, ?, ?, 'StockAdjustment', ?, ?)`,
        [orn.id, `Status changed to ${targetStatus}`, String(reason), orn.branch_id, orn.ornament_code, user?.fullName || 'Staff'],
        conn
      );

      const isOut = ['Melted', 'Scrap', 'Damaged', 'Lost'].includes(targetStatus);
      await execute(
        `INSERT INTO stock_transactions (branch_id, layer_type, item_ref_id, item_name, txn_type, qty_delta, weight_delta, fine_weight_delta, value_delta, reference_type, reference_id, notes, created_by)
         VALUES (?, 'Piece', ?, ?, ?, ?, ?, ?, ?, 'StockAdjustment', ?, ?, ?)`,
        [
          orn.branch_id,
          orn.id,
          orn.name,
          isOut ? `OUT_${targetStatus.toUpperCase()}` : 'ADJUST_STATUS',
          isOut ? -1 : 0,
          isOut ? -Number(orn.gross_weight) : 0,
          isOut ? -Number(orn.fine_weight) : 0,
          isOut ? -Number(orn.total_cost) : 0,
          orn.ornament_code,
          String(reason),
          user?.fullName || 'Staff',
        ],
        conn
      );

      await logAudit(
        {
          userId: user?.id,
          userName: user?.fullName || 'Staff',
          module: 'Inventory',
          action: 'PIECE_ADJUSTMENT',
          referenceType: 'Ornament',
          referenceId: orn.ornament_code,
          oldValue: { status: orn.status },
          newValue: { status: targetStatus, reason },
        },
        conn
      );
      return { ok: true, targetStatus };
    }

    if (layerType === 'Stone') {
      const si = await queryOne(
        'SELECT si.*, s.name AS stone_name FROM stone_inventory si JOIN stones s ON s.id = si.stone_id WHERE si.id = ? FOR UPDATE',
        [Number(stoneInventoryId || metalInventoryId)],
        conn
      );
      if (!si) throw new Error('Stone lot not found');
      const delta = round3(Number(weightDelta));
      if (!Number.isFinite(delta)) throw new Error('Invalid stone weight delta');
      if (Number(si.weight_ct) + delta < -0.0001) {
        throw new Error(`Insufficient stone lot weight (${si.weight_ct} ct available; cannot deduct ${Math.abs(delta)} ct)`);
      }
      await execute(
        `UPDATE stone_inventory SET weight_ct = ROUND(weight_ct + ?, 3), total_value = ROUND((weight_ct + ?) * avg_rate, 2) WHERE id = ?`,
        [delta, delta, si.id],
        conn
      );
      return { ok: true, newWeightCt: round3(Number(si.weight_ct) + delta) };
    }

    if (layerType === 'Loose') {
      const lm = await queryOne('SELECT * FROM loose_materials WHERE id = ? FOR UPDATE', [Number(looseMaterialId || metalInventoryId)], conn);
      if (!lm) throw new Error('Loose material record not found');
      const delta = round3(Number(weightDelta));
      if (!Number.isFinite(delta)) throw new Error('Invalid loose material weight delta');
      if (Number(lm.weight_gm) + delta < -0.0001) {
        throw new Error(`Insufficient loose material stock (${lm.weight_gm}g available; cannot deduct ${Math.abs(delta)}g)`);
      }
      await execute(`UPDATE loose_materials SET weight_gm = ROUND(weight_gm + ?, 3) WHERE id = ?`, [delta, lm.id], conn);
      return { ok: true, newWeightGm: round3(Number(lm.weight_gm) + delta) };
    }

    const mi = await queryOne(
      `SELECT mi.*, p.fineness, m.name AS metal_name, p.code AS purity_code
       FROM metal_inventory mi
       JOIN purities p ON p.id = mi.purity_id
       JOIN metals m ON m.id = mi.metal_id
       WHERE mi.id = ? FOR UPDATE`,
      [Number(metalInventoryId)],
      conn
    );
    if (!mi) throw new Error('Metal inventory lot not found');

    const delta = round3(Number(weightDelta));
    if (!Number.isFinite(delta)) throw new Error('Invalid weight adjustment delta');
    if (Number(mi.gross_weight) + delta < -0.0001) {
      throw new Error(`Insufficient metal stock (${mi.gross_weight}g available; cannot deduct ${Math.abs(delta)}g)`);
    }
    const fineDelta = round3(delta * Number(mi.fineness));
    await execute(
      `UPDATE metal_inventory
       SET gross_weight = ROUND(gross_weight + ?, 3), fine_weight = ROUND(fine_weight + ?, 3), updated_at = NOW()
       WHERE id = ?`,
      [delta, fineDelta, mi.id],
      conn
    );

    await execute(
      `INSERT INTO stock_transactions (branch_id, layer_type, item_ref_id, item_name, txn_type, qty_delta, weight_delta, fine_weight_delta, value_delta, reference_type, reference_id, notes, created_by)
       VALUES (?, 'Metal', ?, ?, ?, 0, ?, ?, ?, 'StockAdjustment', ?, ?, ?)`,
      [
        mi.branch_id,
        mi.id,
        `${mi.metal_name} ${mi.purity_code}`,
        delta >= 0 ? 'IN_ADJUSTMENT' : 'OUT_ADJUSTMENT',
        delta,
        fineDelta,
        round2(delta * Number(mi.avg_cost_per_gm)),
        `LOT-${mi.id}`,
        String(reason),
        user?.fullName || 'Staff',
      ],
      conn
    );
    return { ok: true, newWeight: round3(Number(mi.gross_weight) + delta) };
  });
}

export async function addStockEntry(payload, user) {
  const { layerType, branchId, metalId, purityId, weightGm, costPerGm, stoneId, lotCode, quantityPcs, weightCt, avgRate, materialCode, materialName, materialType, quantity } = payload;
  const bId = Number(branchId || user?.branchId || 1);

  let resolvedRate = null;
  if (layerType === 'Metal') {
    resolvedRate =
      costPerGm !== undefined && costPerGm !== null && costPerGm !== ''
        ? Number(costPerGm)
        : 0;
  }

  return withTransaction(async (conn) => {
    if (layerType === 'Metal') {
      const wt = round3(Number(weightGm || 0));
      const cpg = resolvedRate;
      if (!metalId || !purityId || !Number.isFinite(wt) || wt <= 0 || !Number.isFinite(cpg) || cpg <= 0) {
        throw new Error('Metal, purity, positive weight, and valid positive cost are required');
      }
      const pur = await queryOne('SELECT fineness, code FROM purities WHERE id = ?', [Number(purityId)], conn);
      const fine = round3(wt * Number(pur?.fineness || 0.916));
      const existing = await queryOne(
        'SELECT id FROM metal_inventory WHERE branch_id = ? AND metal_id = ? AND purity_id = ?',
        [bId, Number(metalId), Number(purityId)],
        conn
      );
      if (existing) {
        await execute(
          `UPDATE metal_inventory SET gross_weight = ROUND(gross_weight + ?, 3), fine_weight = ROUND(fine_weight + ?, 3), updated_at = NOW() WHERE id = ?`,
          [wt, fine, existing.id],
          conn
        );
      } else {
        await execute(
          'INSERT INTO metal_inventory (branch_id, metal_id, purity_id, gross_weight, fine_weight, avg_cost_per_gm) VALUES (?, ?, ?, ?, ?, ?)',
          [bId, Number(metalId), Number(purityId), wt, fine, cpg],
          conn
        );
      }
      await execute(
        `INSERT INTO stock_transactions (branch_id, layer_type, item_ref_id, item_name, txn_type, qty_delta, weight_delta, fine_weight_delta, value_delta, reference_type, reference_id, notes, created_by)
         VALUES (?, 'Metal', ?, ?, 'IN_STOCK_ENTRY', 1, ?, ?, ?, 'ManualEntry', 'METAL-IN', 'Opening / Bullion stock addition', ?)`,
        [bId, Number(purityId), `Metal ${pur?.code || ''}`, wt, fine, round2(wt * cpg), user?.fullName || 'Staff'],
        conn
      );
      return { layer: 'Metal', addedGm: wt };
    }

    if (layerType === 'Stone') {
      const ct = round3(Number(weightCt || 0));
      const rate = Number(avgRate || 0);
      if (!stoneId || !lotCode || !Number.isFinite(ct) || ct <= 0 || !Number.isFinite(rate) || rate < 0) {
        throw new Error('Stone, lot code, and positive carat weight are required');
      }
      const totalVal = round2(ct * rate);
      await execute(
        `INSERT INTO stone_inventory (branch_id, stone_id, lot_code, quantity_pcs, weight_ct, avg_rate, total_value)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [bId, Number(stoneId), String(lotCode).toUpperCase(), Math.max(1, Number(quantityPcs || 1)), ct, rate, totalVal],
        conn
      );
      return { layer: 'Stone', lotCode };
    }

    if (layerType === 'Loose') {
      const wt = round3(Number(weightGm || 0));
      const qty = Number(quantity || 1);
      const cost = Number(costPerGm || 0);
      if (!materialCode || !materialName || !Number.isFinite(wt) || wt < 0 || !Number.isFinite(qty) || qty <= 0 || !Number.isFinite(cost) || cost < 0) {
        throw new Error('Material code, name, and valid positive quantity/weights are required');
      }
      await execute(
        `INSERT INTO loose_materials (branch_id, material_code, name, material_type, quantity, weight_gm, avg_cost)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [bId, String(materialCode).toUpperCase(), String(materialName), String(materialType || 'Findings'), qty, wt, cost],
        conn
      );
      return { layer: 'Loose', materialCode };
    }

    throw new Error('Invalid inventory layer type');
  });
}
