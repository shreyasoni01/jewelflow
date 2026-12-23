import path from 'path';
import fs from 'fs';
import {
  ensureSchemaReadyIfPending,
  ensureVaultTablesReady,
  execute,
  getPoolConfig,
  query,
  queryOne,
  withTransaction,
} from '../config/database.js';
import { UPLOADS_ROOT } from '../middleware/upload.js';
import { logAudit } from '../services/accountingService.js';
import { round2, round3 } from '../utils/math.js';

const ORNAMENTS_UPLOAD_DIR = path.resolve(UPLOADS_ROOT, 'ornaments');

async function runWithSchemaHeal(fn) {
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

function extractLookupCodeFromScan(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return { primary: '', fallbackHuid: null };
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed);
      const code = String(parsed.ornamentCode || parsed.ornament_code || parsed.code || parsed.barcode || parsed.sku || '').trim();
      const huid = String(parsed.huid || '').trim();
      if (code) return { primary: code, fallbackHuid: huid && huid.toUpperCase() !== 'PENDING' ? huid.toUpperCase() : null };
      if (huid) return { primary: huid, fallbackHuid: huid.toUpperCase() };
    } catch {
      // ignore invalid JSON
    }
  }
  const qrMatch = trimmed.match(/^JEWELFLOW:ORN:([^:]+?)(?::HUID:([^:]+))?$/i);
  if (qrMatch) {
    const ornCode = qrMatch[1].trim();
    const rawHuid = qrMatch[2] ? qrMatch[2].trim() : '';
    const cleanHuid = rawHuid && rawHuid.toUpperCase() !== 'PENDING' && rawHuid.toUpperCase() !== 'NA' ? rawHuid.toUpperCase() : null;
    return { primary: ornCode, fallbackHuid: cleanHuid };
  }
  return { primary: trimmed, fallbackHuid: null };
}

export async function listOrnaments({ page, limit, offset, filters }) {
  const conditions = ['1=1'];
  const params = [];

  if (filters.search) {
    const q = `%${String(filters.search).trim()}%`;
    conditions.push('(o.ornament_code LIKE ? OR o.name LIKE ? OR o.barcode LIKE ? OR o.sku LIKE ? OR o.huid LIKE ? OR o.design_number LIKE ?)');
    params.push(q, q, q, q, q, q);
  }
  if (filters.categoryId) {
    conditions.push('o.category_id = ?');
    params.push(Number(filters.categoryId));
  }
  if (filters.metalId) {
    conditions.push('o.metal_id = ?');
    params.push(Number(filters.metalId));
  }
  if (filters.purityId) {
    conditions.push('o.purity_id = ?');
    params.push(Number(filters.purityId));
  }
  if (filters.branchId) {
    conditions.push('o.branch_id = ?');
    params.push(Number(filters.branchId));
  }
  if (filters.status) {
    conditions.push('o.status = ?');
    params.push(String(filters.status));
  }
  if (filters.maxPrice) {
    conditions.push('o.selling_price <= ?');
    params.push(Number(filters.maxPrice));
  }
  if (filters.minPrice) {
    conditions.push('o.selling_price >= ?');
    params.push(Number(filters.minPrice));
  }

  const whereSql = conditions.join(' AND ');
  const countRow = await queryOne(`SELECT COUNT(*) AS total FROM ornaments o WHERE ${whereSql}`, params);

  const safeLimit = Math.max(1, Math.min(500, Number.parseInt(limit, 10) || 20));
  const safeOffset = Math.max(0, Number.parseInt(offset, 10) || 0);

  const rows = await query(
    `SELECT o.*,
            c.name AS category_name, c.hsn_code,
            m.name AS metal_name, m.code AS metal_code,
            p.code AS purity_code, p.name AS purity_name,
            b.name AS branch_name,
            s.name AS supplier_name,
            (SELECT file_path FROM ornament_images oi WHERE oi.ornament_id = o.id ORDER BY oi.is_primary DESC, oi.sort_order ASC LIMIT 1) AS primary_image,
            COALESCE(o.metal_rate, 0) AS current_metal_rate,
            (SELECT COALESCE(ob.printed_count, 0) FROM ornament_barcodes ob WHERE ob.ornament_id = o.id ORDER BY ob.id DESC LIMIT 1) AS barcode_printed_count
     FROM ornaments o
     JOIN categories c ON c.id = o.category_id
     JOIN metals m ON m.id = o.metal_id
     JOIN purities p ON p.id = o.purity_id
     JOIN branches b ON b.id = o.branch_id
     LEFT JOIN suppliers s ON s.id = o.supplier_id
     WHERE ${whereSql}
     ORDER BY o.id DESC
     LIMIT ${safeLimit} OFFSET ${safeOffset}`,
    params
  );

  const total = Number(countRow?.total || 0);
  return {
    data: rows,
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
}

export async function lookupOrnament(code) {
  const { primary, fallbackHuid } = extractLookupCodeFromScan(code);
  const orn = await queryOne(
    `SELECT o.*, c.name AS category_name, m.name AS metal_name, p.code AS purity_code, p.name AS purity_name, b.name AS branch_name,
            COALESCE(o.metal_rate, 0) AS current_metal_rate,
            (SELECT COALESCE(ob.printed_count, 0) FROM ornament_barcodes ob WHERE ob.ornament_id = o.id ORDER BY ob.id DESC LIMIT 1) AS barcode_printed_count
     FROM ornaments o
     JOIN categories c ON c.id = o.category_id
     JOIN metals m ON m.id = o.metal_id
     JOIN purities p ON p.id = o.purity_id
     JOIN branches b ON b.id = o.branch_id
     WHERE o.barcode = ?
        OR UPPER(o.ornament_code) = UPPER(?)
        OR UPPER(COALESCE(o.huid, '')) = UPPER(?)
        OR UPPER(COALESCE(o.sku, '')) = UPPER(?)
        OR (? IS NOT NULL AND UPPER(COALESCE(o.huid, '')) = UPPER(?))
     LIMIT 1`,
    [primary, primary, primary, primary, fallbackHuid, fallbackHuid]
  );
  if (!orn) return null;

  const [images, components, timeline, barcodeRecord] = await Promise.all([
    query('SELECT * FROM ornament_images WHERE ornament_id = ? ORDER BY is_primary DESC, sort_order ASC', [orn.id]),
    query('SELECT * FROM ornament_components WHERE ornament_id = ?', [orn.id]),
    query('SELECT * FROM ornament_timeline WHERE ornament_id = ? ORDER BY id DESC', [orn.id]),
    queryOne('SELECT * FROM ornament_barcodes WHERE ornament_id = ? ORDER BY id DESC LIMIT 1', [orn.id]),
  ]);
  return { orn, images, components, timeline, barcodeRecord: barcodeRecord || null };
}

export async function visualSearchOrnaments({ categoryId, metalId, purityId, keyword }) {
  const conditions = ['1=1'];
  const params = [];
  if (categoryId) {
    conditions.push('o.category_id = ?');
    params.push(Number(categoryId));
  }
  if (metalId) {
    conditions.push('o.metal_id = ?');
    params.push(Number(metalId));
  }
  if (purityId) {
    conditions.push('o.purity_id = ?');
    params.push(Number(purityId));
  }
  if (keyword) {
    const q = `%${String(keyword).trim()}%`;
    conditions.push('(o.name LIKE ? OR o.description LIKE ? OR o.collection_name LIKE ? OR o.design_number LIKE ?)');
    params.push(q, q, q, q);
  }

  return query(
    `SELECT o.*, c.name AS category_name, m.name AS metal_name, p.code AS purity_code,
            (SELECT file_path FROM ornament_images oi WHERE oi.ornament_id = o.id ORDER BY oi.is_primary DESC LIMIT 1) AS primary_image
     FROM ornaments o
     JOIN categories c ON c.id = o.category_id
     JOIN metals m ON m.id = o.metal_id
     JOIN purities p ON p.id = o.purity_id
     WHERE ${conditions.join(' AND ')}
     ORDER BY CASE WHEN o.status = 'Available' THEN 0 ELSE 1 END, o.id DESC
     LIMIT 18`,
    params
  );
}

export async function getOrnamentDetail(id) {
  const orn = await queryOne(
    `SELECT o.*, c.name AS category_name, c.hsn_code, m.name AS metal_name,
            p.code AS purity_code, p.name AS purity_name, b.name AS branch_name, s.name AS supplier_name,
            COALESCE(o.metal_rate, 0) AS current_metal_rate,
            COALESCE((SELECT ob.printed_count FROM ornament_barcodes ob WHERE ob.ornament_id = o.id ORDER BY ob.id DESC LIMIT 1), 0) AS barcode_printed_count,
            (SELECT ob.last_printed_at FROM ornament_barcodes ob WHERE ob.ornament_id = o.id ORDER BY ob.id DESC LIMIT 1) AS last_printed_at
     FROM ornaments o
     JOIN categories c ON c.id = o.category_id
     JOIN metals m ON m.id = o.metal_id
     JOIN purities p ON p.id = o.purity_id
     JOIN branches b ON b.id = o.branch_id
     LEFT JOIN suppliers s ON s.id = o.supplier_id
     WHERE o.id = ?`,
    [id]
  );
  if (!orn) return null;

  const [components, images, documents, timeline, statusHistory, locationHistory, barcodeRecord] = await Promise.all([
    query('SELECT * FROM ornament_components WHERE ornament_id = ? ORDER BY id ASC', [id]),
    query('SELECT * FROM ornament_images WHERE ornament_id = ? ORDER BY is_primary DESC, sort_order ASC', [id]),
    query('SELECT * FROM ornament_documents WHERE ornament_id = ? ORDER BY id DESC', [id]),
    query(
      `SELECT t.*, b.name AS branch_name
       FROM ornament_timeline t
       LEFT JOIN branches b ON b.id = t.branch_id
       WHERE t.ornament_id = ?
       ORDER BY t.id DESC`,
      [id]
    ),
    query('SELECT * FROM ornament_status_history WHERE ornament_id = ? ORDER BY id DESC', [id]),
    query('SELECT * FROM ornament_location_history WHERE ornament_id = ? ORDER BY id DESC', [id]),
    queryOne('SELECT * FROM ornament_barcodes WHERE ornament_id = ? ORDER BY id DESC LIMIT 1', [id]),
  ]);

  return { orn, components, images, documents, timeline, statusHistory, locationHistory, barcodeRecord: barcodeRecord || null };
}

export async function createOrnamentWithBom({ body, user, ipAddress }) {
  const {
    name,
    categoryId,
    subcategoryId,
    designNumber,
    collectionName,
    gender,
    occasion,
    description,
    remarks,
    size,
    metalId,
    purityId,
    quantity = 1,
    grossWeight,
    netWeight,
    stoneWeight = 0,
    otherWeight = 0,
    metalRate,
    metalAmount,
    wastagePercent = 0,
    barcode: inputBarcode,
    sku: inputSku,
    huid,
    bisCenter,
    supplierId,
    makingPerGm = 0,
    makingCost = 0,
    stoneCost = 0,
    hallmarkCharge = 0,
    otherCost,
    extraCharge,
    itemDiscount = 0,
    sellingPrice,
    branchId,
    warehouseId,
    stockLocation,
    imageUrl,
    hasPendingUpload,
    components = [],
  } = body;

  const qty = Math.max(1, Number(quantity ?? 1));
  const gw = round3(Number(grossWeight));
  const ow = round3(Number(otherWeight ?? 0));
  const explicitNw = netWeight !== undefined && netWeight !== '' && netWeight !== null ? round3(Number(netWeight)) : null;
  const sw = explicitNw !== null ? round3(Math.max(0, gw - explicitNw - ow)) : round3(Number(stoneWeight ?? 0));
  const nw = explicitNw !== null ? explicitNw : round3(gw - sw - ow);
  const wp = Number(wastagePercent ?? 0);
  const mp = round2(Number(makingPerGm ?? 0));
  const explicitMc = makingCost !== undefined && makingCost !== '' && makingCost !== null ? round2(Number(makingCost)) : null;
  const mc = explicitMc !== null && (explicitMc > 0 || mp <= 0) ? explicitMc : round2(nw * qty * mp);
  const sc = round2(Number(stoneCost ?? 0));
  const hc = round2(Number(hallmarkCharge ?? 0));
  const oc = round2(Number(otherCost ?? extraCharge ?? 0));
  const disc = round2(Number(itemDiscount ?? 0));
  const explicitRate = metalRate !== undefined && metalRate !== '' && metalRate !== null ? round2(Number(metalRate)) : null;
  const explicitMetalAmt = metalAmount !== undefined && metalAmount !== '' && metalAmount !== null ? round2(Number(metalAmount)) : null;
  const sp = sellingPrice !== undefined && sellingPrice !== '' && sellingPrice !== null ? Number(sellingPrice) : null;

  const purity = await queryOne('SELECT fineness, code FROM purities WHERE id = ?', [Number(purityId)]);
  if (!purity) return { invalidPurity: true };

  const ratePerGm = explicitRate !== null && explicitRate > 0 ? explicitRate : 0;
  const computedMetalRs =
    explicitMetalAmt !== null && explicitMetalAmt > 0 && explicitRate === null
      ? explicitMetalAmt
      : round2(nw * qty * ratePerGm);
  const fw = round3(nw * qty * Number(purity.fineness));

  const metalPurchaseCost = round2(computedMetalRs * 0.97);
  const wastageAmt = wp > 0 ? round2((computedMetalRs * wp) / 100) : 0;
  const bomTotal =
    Array.isArray(components) && components.length > 0
      ? round2(components.reduce((sum, c) => sum + Number(c.amount || 0), 0))
      : round2(metalPurchaseCost + wastageAmt + mc + sc + hc + oc);
  const computedSelling =
    sp !== null && sp > 0
      ? round2(sp)
      : round2(Math.max(0, computedMetalRs + sc + mc + hc + oc + wastageAmt - disc));
  const cleanRemarks = remarks !== undefined && remarks !== null ? String(remarks).trim() : (description ? String(description).trim() : '');

  const cleanHuid = huid !== undefined && huid !== null && String(huid).trim() ? String(huid).trim().toUpperCase() : null;
  const cleanSize = size !== undefined && size !== null && String(size).trim() ? String(size).trim().slice(0, 60) : null;
  const cleanBarcodeInput = inputBarcode !== undefined && inputBarcode !== null && String(inputBarcode).trim() ? String(inputBarcode).trim() : null;
  const cleanSkuInput = inputSku !== undefined && inputSku !== null && String(inputSku).trim() ? String(inputSku).trim().toUpperCase() : null;

  if (cleanHuid) {
    const dupHuid = await queryOne('SELECT ornament_code FROM ornaments WHERE UPPER(huid) = ?', [cleanHuid]);
    if (dupHuid) {
      return { conflictError: `BIS HUID "${cleanHuid}" is already assigned to ornament ${dupHuid.ornament_code}` };
    }
  }
  if (cleanBarcodeInput) {
    const dupBar = await queryOne('SELECT ornament_code FROM ornaments WHERE barcode = ?', [cleanBarcodeInput]);
    if (dupBar) {
      return { conflictError: `Barcode "${cleanBarcodeInput}" is already assigned to ornament ${dupBar.ornament_code}` };
    }
  }
  if (cleanSkuInput) {
    const dupSku = await queryOne('SELECT ornament_code FROM ornaments WHERE UPPER(sku) = ?', [cleanSkuInput]);
    if (dupSku) {
      return { conflictError: `SKU "${cleanSkuInput}" is already assigned to ornament ${dupSku.ornament_code}` };
    }
  }

  const bId = Number(branchId || user?.branchId || 1);

  const newId = await runWithSchemaHeal(() =>
    withTransaction(async (conn) => {
    const seqRow = await queryOne('SELECT COALESCE(MAX(id), 0) + 1 AS nxt FROM ornaments', [], conn);
    const seq = Number(seqRow.nxt);
    const ornCode = `ORN-2026-${String(seq).padStart(3, '0')}`;
    const barcode = cleanBarcodeInput || `89041200${String(1000 + seq)}`;
    const sku = cleanSkuInput || `JF-${purity.code}-${String(seq).padStart(3, '0')}`;
    const whRow = warehouseId
      ? { id: Number(warehouseId) }
      : await queryOne('SELECT id FROM warehouses WHERE branch_id = ? ORDER BY id ASC LIMIT 1', [bId], conn);

    const info = await execute(
      `INSERT INTO ornaments (
         ornament_code, barcode, sku, name, category_id, subcategory_id, design_number, collection_name,
         gender, occasion, description, remarks, size, metal_id, purity_id, fineness, gross_weight, stone_weight,
         other_weight, net_weight, quantity, metal_rate, metal_amount, wastage_percent, fine_weight, huid, bis_center, hallmark_status,
         hallmark_date, supplier_id, purchase_cost, making_per_gm, making_cost, stone_cost, hallmark_charge, other_cost, item_discount, total_cost,
         selling_price, branch_id, warehouse_id, stock_location, status, is_hallmarked
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Available', ?)`,
      [
        ornCode,
        barcode,
        sku,
        String(name).trim(),
        Number(categoryId),
        subcategoryId ? Number(subcategoryId) : null,
        designNumber || `DS-${seq}`,
        collectionName || 'Signature Atelier',
        gender || 'Women',
        occasion || 'Festive',
        cleanRemarks,
        cleanRemarks || null,
        cleanSize,
        Number(metalId),
        Number(purityId),
        purity.fineness,
        gw,
        sw,
        ow,
        nw,
        qty,
        ratePerGm,
        computedMetalRs,
        wp,
        fw,
        cleanHuid,
        bisCenter || 'Jamnagar BIS Assay & Hallmarking Centre',
        cleanHuid ? 'Verified' : 'Pending',
        cleanHuid ? new Date().toISOString().slice(0, 10) : null,
        supplierId ? Number(supplierId) : null,
        metalPurchaseCost,
        mp,
        mc,
        sc,
        hc,
        oc,
        disc,
        bomTotal,
        computedSelling,
        bId,
        whRow?.id || null,
        stockLocation || 'Main Showcase',
        cleanHuid ? 1 : 0,
      ],
      conn
    );
    const ornId = Number(info.insertId);

    if (Array.isArray(components) && components.length > 0) {
      for (const comp of components) {
        await execute(
          `INSERT INTO ornament_components (ornament_id, material_type, material_name, quantity, weight, unit, rate, amount, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            ornId,
            comp.materialType || 'Material',
            comp.materialName || 'Gold',
            Number(comp.quantity || 1),
            Number(comp.weight || 0),
            comp.unit || 'gm',
            Number(comp.rate || 0),
            round2(Number(comp.amount || 0)),
            comp.notes || '',
          ],
          conn
        );
      }
    } else {
      await execute(
        `INSERT INTO ornament_components (ornament_id, material_type, material_name, quantity, weight, unit, rate, amount, notes)
         VALUES (?, 'Metal', ?, ?, ?, 'gm', ?, ?, 'Auto-generated BOM')`,
        [ornId, `Metal (${purity.code})`, qty, nw, ratePerGm, computedMetalRs],
        conn
      );
      if (mc > 0) {
        await execute(
          `INSERT INTO ornament_components (ornament_id, material_type, material_name, quantity, weight, unit, rate, amount, notes)
           VALUES (?, 'Labour', 'Craftsmanship & Making', 1, ?, 'gm', ?, ?, 'Making charge')`,
          [ornId, nw, nw > 0 ? round2(mc / nw) : mc, mc],
          conn
        );
      }
      if (sc > 0) {
        await execute(
          `INSERT INTO ornament_components (ornament_id, material_type, material_name, quantity, weight, unit, rate, amount, notes)
           VALUES (?, 'Stone', 'Gemstones / Diamonds', 1, ?, 'ct', ?, ?, 'Stone charge')`,
          [ornId, sw * 5, sc, sc],
          conn
        );
      }
      if (hc > 0) {
        await execute(
          `INSERT INTO ornament_components (ornament_id, material_type, material_name, quantity, weight, unit, rate, amount, notes)
           VALUES (?, 'Other', 'BIS Hallmark Charge', 1, 0, 'pcs', ?, ?, 'Hallmark charge')`,
          [ornId, hc, hc],
          conn
        );
      }
      if (oc > 0) {
        await execute(
          `INSERT INTO ornament_components (ornament_id, material_type, material_name, quantity, weight, unit, rate, amount, notes)
           VALUES (?, 'Other', 'Extra / Misc Charge', 1, 0, 'pcs', ?, ?, 'Extra charge')`,
          [ornId, oc, oc],
          conn
        );
      }
      if (wastageAmt > 0) {
        await execute(
          `INSERT INTO ornament_components (ornament_id, material_type, material_name, quantity, weight, unit, rate, amount, notes)
           VALUES (?, 'Other', ?, 1, ?, '%', ?, ?, 'Wastage charge')`,
          [ornId, `Wastage (${wp}%)`, wp, computedMetalRs, wastageAmt],
          conn
        );
      }
    }

    if (imageUrl) {
      await execute(
        `INSERT INTO ornament_images (ornament_id, image_type, file_path, is_primary, sort_order) VALUES (?, 'Front', ?, 1, 1)`,
        [ornId, imageUrl],
        conn
      );
    }

    const actorName = user?.fullName || 'Staff';
    const locLabel = stockLocation || 'Main Showcase';

    await execute(
      `INSERT INTO ornament_timeline (ornament_id, event_type, title, description, branch_id, reference_type, reference_id, created_by)
       VALUES (?, 'Created', 'Ornament Tagged & Stocked', ?, ?, 'Ornament', ?, ?)`,
      [ornId, `Tagged ${ornCode} (${gw}g gross / ${nw}g net)`, bId, ornCode, actorName],
      conn
    );
    await execute(
      'INSERT IGNORE INTO ornament_barcodes (ornament_id, barcode, qr_payload, printed_count, is_active) VALUES (?, ?, ?, 0, 1)',
      [ornId, barcode, `JEWELFLOW:ORN:${ornCode}:HUID:${cleanHuid || 'PENDING'}`],
      conn
    );
    await execute(
      `INSERT INTO ornament_status_history (ornament_id, from_status, to_status, reason, reference_type, reference_id, changed_by)
       VALUES (?, NULL, 'Available', 'Initial ornament cataloguing', 'Ornament', ?, ?)`,
      [ornId, ornCode, actorName],
      conn
    );
    await execute(
      `INSERT INTO ornament_location_history (ornament_id, from_branch_id, to_branch_id, from_location, to_location, moved_by)
       VALUES (?, NULL, ?, 'Intake', ?, ?)`,
      [ornId, bId, locLabel, actorName],
      conn
    );
    if (cleanHuid) {
      await execute(
        `INSERT IGNORE INTO huid_records (ornament_id, huid, purity_verified, verified_date, certificate_ref, status)
         VALUES (?, ?, ?, CURDATE(), ?, 'Verified')`,
        [ornId, cleanHuid, purity.code, ornCode],
        conn
      );
    }

    await execute(
      `INSERT INTO stock_transactions (branch_id, layer_type, item_ref_id, item_name, txn_type, qty_delta, weight_delta, fine_weight_delta, value_delta, reference_type, reference_id, notes, created_by)
       VALUES (?, 'Piece', ?, ?, 'IN_TAGGED', 1, ?, ?, ?, 'Ornament', ?, 'New ornament catalogued', ?)`,
      [bId, ornId, String(name).trim(), gw, fw, computedSelling, ornCode, actorName],
      conn
    );

    await logAudit(
      {
        userId: user?.id,
        userName: actorName,
        module: 'Ornaments',
        action: 'CREATE_ORNAMENT',
        referenceType: 'Ornament',
        referenceId: ornCode,
        newValue: { ornCode, name, gw, nw, sellingPrice: computedSelling },
        ipAddress,
      },
      conn
    );

    return ornId;
  })
  );

  return queryOne(
    `SELECT o.*,
            COALESCE((SELECT ob.printed_count FROM ornament_barcodes ob WHERE ob.ornament_id = o.id ORDER BY ob.id DESC LIMIT 1), 0) AS barcode_printed_count,
            (SELECT ob.last_printed_at FROM ornament_barcodes ob WHERE ob.ornament_id = o.id ORDER BY ob.id DESC LIMIT 1) AS last_printed_at
     FROM ornaments o WHERE o.id = ?`,
    [newId]
  );
}

export async function addOrnamentImage(ornId, { imageType, filePath, isPrimary }) {
  const orn = await queryOne('SELECT id FROM ornaments WHERE id = ?', [ornId]);
  if (!orn) return null;
  const countRow = await queryOne('SELECT COUNT(*) AS cnt FROM ornament_images WHERE ornament_id = ?', [ornId]);
  const makePrimary = Boolean(isPrimary) || Number(countRow?.cnt || 0) === 0;
  if (makePrimary) {
    await execute('UPDATE ornament_images SET is_primary = 0 WHERE ornament_id = ?', [ornId]);
  }
  const maxRow = await queryOne('SELECT COALESCE(MAX(sort_order), 0) + 1 AS nxt FROM ornament_images WHERE ornament_id = ?', [ornId]);
  const info = await execute(
    'INSERT INTO ornament_images (ornament_id, image_type, file_path, is_primary, sort_order) VALUES (?, ?, ?, ?, ?)',
    [ornId, imageType || 'Gallery', filePath, makePrimary ? 1 : 0, Number(maxRow.nxt)]
  );
  return queryOne('SELECT * FROM ornament_images WHERE id = ?', [info.insertId]);
}

export async function setPrimaryOrnamentImage(ornId, imageId) {
  const img = await queryOne('SELECT * FROM ornament_images WHERE id = ? AND ornament_id = ?', [imageId, ornId]);
  if (!img) return null;
  await execute('UPDATE ornament_images SET is_primary = 0 WHERE ornament_id = ?', [ornId]);
  await execute('UPDATE ornament_images SET is_primary = 1 WHERE id = ? AND ornament_id = ?', [imageId, ornId]);
  const images = await query('SELECT * FROM ornament_images WHERE ornament_id = ? ORDER BY is_primary DESC, sort_order ASC', [ornId]);
  return { primaryImageId: imageId, images };
}

export async function deleteOrnamentImage(ornId, imageId) {
  const img = await queryOne('SELECT * FROM ornament_images WHERE id = ? AND ornament_id = ?', [imageId, ornId]);
  if (!img) return null;
  await execute('DELETE FROM ornament_images WHERE id = ? AND ornament_id = ?', [imageId, ornId]);

  if (img.file_path && String(img.file_path).startsWith('/uploads/ornaments/')) {
    const usedRow = await queryOne('SELECT COUNT(*) AS cnt FROM ornament_images WHERE file_path = ?', [img.file_path]);
    if (Number(usedRow?.cnt || 0) === 0) {
      const filename = String(img.file_path).slice('/uploads/ornaments/'.length);
      const resolvedPath = path.resolve(ORNAMENTS_UPLOAD_DIR, filename);
      if (resolvedPath.startsWith(ORNAMENTS_UPLOAD_DIR + path.sep) && fs.existsSync(resolvedPath)) {
        try {
          fs.unlinkSync(resolvedPath);
        } catch {
          // ignore cleanup failure
        }
      }
    }
  }

  if (Number(img.is_primary) === 1) {
    const nextImg = await queryOne('SELECT id FROM ornament_images WHERE ornament_id = ? ORDER BY sort_order ASC, id ASC LIMIT 1', [ornId]);
    if (nextImg) {
      await execute('UPDATE ornament_images SET is_primary = 1 WHERE id = ?', [nextImg.id]);
    }
  }

  const images = await query('SELECT * FROM ornament_images WHERE ornament_id = ? ORDER BY is_primary DESC, sort_order ASC', [ornId]);
  return { deletedId: imageId, images };
}

export async function addOrnamentDocument(ornId, { docType, docTitle, filePath, uploadedBy }) {
  const orn = await queryOne('SELECT id FROM ornaments WHERE id = ?', [ornId]);
  if (!orn) return null;
  const info = await execute(
    'INSERT INTO ornament_documents (ornament_id, doc_type, doc_title, file_path, uploaded_by) VALUES (?, ?, ?, ?, ?)',
    [ornId, docType, docTitle, filePath, uploadedBy]
  );
  return queryOne('SELECT * FROM ornament_documents WHERE id = ?', [info.insertId]);
}

export async function addBomComponent(ornId, { materialType, materialName, quantity, weight, unit, rate, computedAmt, notes, actor }) {
  const orn = await queryOne('SELECT id, ornament_code, branch_id FROM ornaments WHERE id = ?', [ornId]);
  if (!orn) return null;
  return withTransaction(async (conn) => {
    const info = await execute(
      `INSERT INTO ornament_components (ornament_id, material_type, material_name, quantity, weight, unit, rate, amount, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [ornId, materialType, materialName, Number(quantity), round3(Number(weight)), unit, round2(Number(rate)), computedAmt, notes],
      conn
    );
    const bomRow = await queryOne('SELECT COALESCE(SUM(amount), 0) AS s FROM ornament_components WHERE ornament_id = ?', [ornId], conn);
    const totalCost = round2(bomRow.s);
    await execute('UPDATE ornaments SET total_cost = ?, updated_at = NOW() WHERE id = ?', [totalCost, ornId], conn);
    await execute(
      `INSERT INTO ornament_timeline (ornament_id, event_type, title, description, branch_id, reference_type, reference_id, created_by)
       VALUES (?, 'BOMUpdate', ?, ?, ?, 'Ornament', ?, ?)`,
      [ornId, `BOM Component Added: ${materialName}`, `${materialType} · ${weight || quantity} ${unit} (₹${computedAmt})`, orn.branch_id, orn.ornament_code, actor],
      conn
    );
    return {
      component: await queryOne('SELECT * FROM ornament_components WHERE id = ?', [info.insertId], conn),
      totalCost,
    };
  });
}

export async function updateOrnamentMetadata(ornId, body, user) {
  const existing = await queryOne('SELECT * FROM ornaments WHERE id = ?', [ornId]);
  if (!existing) return null;
  const {
    name,
    categoryId,
    metalId,
    purityId,
    quantity,
    grossWeight,
    netWeight,
    metalRate,
    metalAmount,
    stockLocation,
    warehouseId,
    barcode,
    sku,
    status,
    huid,
    bisCenter,
    sellingPrice,
    wastagePercent,
    makingPerGm,
    makingCost,
    stoneCost,
    hallmarkCharge,
    otherCost,
    extraCharge,
    itemDiscount,
    remarks,
    description,
    size,
  } = body;

  const allowedStatuses = [
    'Purchased',
    'Available',
    'Reserved',
    'Sold',
    'Transferred',
    'Hallmarking',
    'Repair',
    'Returned',
    'Exchanged',
    'Melted',
    'Scrap',
    'Damaged',
    'Lost',
  ];
  if (status !== undefined && status !== '' && !allowedStatuses.includes(String(status))) {
    return { validationError: `Status must be one of: ${allowedStatuses.join(', ')}` };
  }

  const cleanHuid = huid !== undefined ? (huid && String(huid).trim() ? String(huid).trim().toUpperCase() : null) : undefined;
  const cleanBarcode = barcode !== undefined ? (barcode && String(barcode).trim() ? String(barcode).trim() : null) : undefined;
  const cleanSku = sku !== undefined ? (sku && String(sku).trim() ? String(sku).trim().toUpperCase() : null) : undefined;

  if (cleanHuid) {
    const dupHuid = await queryOne('SELECT ornament_code FROM ornaments WHERE UPPER(huid) = ? AND id != ?', [cleanHuid, ornId]);
    if (dupHuid) {
      return { conflictError: `BIS HUID "${cleanHuid}" is already assigned to ornament ${dupHuid.ornament_code}` };
    }
  }
  if (cleanBarcode) {
    const dupBar = await queryOne('SELECT ornament_code FROM ornaments WHERE barcode = ? AND id != ?', [cleanBarcode, ornId]);
    if (dupBar) {
      return { conflictError: `Barcode "${cleanBarcode}" is already assigned to ornament ${dupBar.ornament_code}` };
    }
  }
  if (cleanSku) {
    const dupSku = await queryOne('SELECT ornament_code FROM ornaments WHERE UPPER(sku) = ? AND id != ?', [cleanSku, ornId]);
    if (dupSku) {
      return { conflictError: `SKU "${cleanSku}" is already assigned to ornament ${dupSku.ornament_code}` };
    }
  }

  const resolvedExtra = otherCost !== undefined ? otherCost : extraCharge;
  const nextGw = grossWeight !== undefined ? round3(Number(grossWeight)) : Number(existing.gross_weight || 0);
  const nextNw = netWeight !== undefined ? round3(Number(netWeight)) : Number(existing.net_weight || 0);
  if (nextNw > nextGw + 0.001) {
    return { validationError: 'Net weight cannot exceed gross weight' };
  }
  const nextSw =
    grossWeight !== undefined || netWeight !== undefined
      ? round3(Math.max(0, nextGw - nextNw - Number(existing.other_weight || 0)))
      : Number(existing.stone_weight || 0);
  const nextQty = quantity !== undefined ? Math.max(1, Number(quantity)) : Math.max(1, Number(existing.quantity || 1));
  const nextPurityId = purityId !== undefined && purityId !== '' ? Number(purityId) : Number(existing.purity_id);
  const purityRow = await queryOne('SELECT fineness FROM purities WHERE id = ?', [nextPurityId]);
  const nextFineness = Number(purityRow?.fineness ?? existing.fineness ?? 0.916);
  const nextFw = round3(nextNw * nextQty * nextFineness);
  const nextMetalRate = metalRate !== undefined && metalRate !== '' ? round2(Number(metalRate)) : Number(existing.metal_rate || 0);
  const nextMetalAmount =
    metalAmount !== undefined && metalAmount !== ''
      ? round2(Number(metalAmount))
      : nextMetalRate > 0
      ? round2(nextNw * nextQty * nextMetalRate)
      : Number(existing.metal_amount || 0);
  const nextMakingPerGm = makingPerGm !== undefined && makingPerGm !== '' ? round2(Number(makingPerGm)) : Number(existing.making_per_gm || 0);
  const nextMaking =
    makingCost !== undefined && makingCost !== ''
      ? round2(Number(makingCost))
      : nextMakingPerGm > 0 && (makingPerGm !== undefined || netWeight !== undefined || quantity !== undefined)
      ? round2(nextNw * nextQty * nextMakingPerGm)
      : Number(existing.making_cost || 0);
  const nextStone = stoneCost !== undefined && stoneCost !== '' ? round2(Number(stoneCost)) : Number(existing.stone_cost || 0);
  const nextHallmark = hallmarkCharge !== undefined && hallmarkCharge !== '' ? round2(Number(hallmarkCharge)) : Number(existing.hallmark_charge || 0);
  const nextOther = resolvedExtra !== undefined && resolvedExtra !== '' ? round2(Number(resolvedExtra)) : Number(existing.other_cost || 0);
  const nextDisc = itemDiscount !== undefined && itemDiscount !== '' ? round2(Number(itemDiscount)) : Number(existing.item_discount || 0);
  const nextWastage = wastagePercent !== undefined && wastagePercent !== '' ? Number(wastagePercent) : Number(existing.wastage_percent || 0);
  const pricingTouched = [quantity, grossWeight, netWeight, metalRate, metalAmount, makingPerGm, makingCost, stoneCost, hallmarkCharge, resolvedExtra, itemDiscount, wastagePercent].some((v) => v !== undefined && v !== '');
  const nextSelling =
    sellingPrice !== undefined && sellingPrice !== ''
      ? round2(Number(sellingPrice))
      : pricingTouched && nextMetalAmount > 0
      ? round2(Math.max(0, nextMetalAmount + nextStone + nextMaking + nextHallmark + nextOther + round2((nextMetalAmount * nextWastage) / 100) - nextDisc))
      : Number(existing.selling_price || 0);
  const nextRemarks = remarks !== undefined ? String(remarks).trim() : (existing.remarks ?? null);
  const nextDesc = description !== undefined ? String(description) : (remarks !== undefined ? String(remarks).trim() : String(existing.description || ''));
  const nextSize = size !== undefined ? (size !== null && String(size).trim() ? String(size).trim().slice(0, 60) : null) : (existing.size ?? null);
  const nextHuid = cleanHuid !== undefined ? cleanHuid : (existing.huid ?? null);
  const nextBarcode = cleanBarcode || String(existing.barcode || '');
  const nextSku = cleanSku || String(existing.sku || '');
  const nextStatus = status !== undefined && status !== '' ? String(status) : String(existing.status || 'Available');

  await runWithSchemaHeal(() =>
    withTransaction(async (conn) => {
    await execute(
      `UPDATE ornaments
       SET name = COALESCE(?, name),
           category_id = COALESCE(?, category_id),
           metal_id = COALESCE(?, metal_id),
           purity_id = ?,
           fineness = ?,
           quantity = ?,
           gross_weight = ?,
           stone_weight = ?,
           net_weight = ?,
           fine_weight = ?,
           metal_rate = ?,
           metal_amount = ?,
           stock_location = COALESCE(?, stock_location),
           warehouse_id = COALESCE(?, warehouse_id),
           barcode = ?,
           sku = ?,
           status = ?,
           huid = ?,
           bis_center = COALESCE(?, bis_center),
           hallmark_status = CASE WHEN ? IS NOT NULL AND ? != '' THEN 'Verified' ELSE 'Pending' END,
           is_hallmarked = CASE WHEN ? IS NOT NULL AND ? != '' THEN 1 ELSE 0 END,
           selling_price = ?,
           wastage_percent = ?,
           making_per_gm = ?,
           making_cost = ?,
           stone_cost = ?,
           hallmark_charge = ?,
           other_cost = ?,
           item_discount = ?,
           remarks = ?,
           description = ?,
           size = ?,
           updated_at = NOW()
       WHERE id = ?`,
      [
        name !== undefined && String(name).trim() ? String(name).trim() : null,
        categoryId !== undefined && categoryId !== '' ? Number(categoryId) : null,
        metalId !== undefined && metalId !== '' ? Number(metalId) : null,
        nextPurityId,
        nextFineness,
        nextQty,
        nextGw,
        nextSw,
        nextNw,
        nextFw,
        nextMetalRate,
        nextMetalAmount,
        stockLocation ?? null,
        warehouseId !== undefined ? (warehouseId ? Number(warehouseId) : null) : null,
        nextBarcode,
        nextSku,
        nextStatus,
        nextHuid,
        bisCenter ?? null,
        nextHuid,
        nextHuid,
        nextHuid,
        nextHuid,
        nextSelling,
        nextWastage,
        nextMakingPerGm,
        nextMaking,
        nextStone,
        nextHallmark,
        nextOther,
        nextDisc,
        nextRemarks,
        nextDesc,
        nextSize,
        ornId,
      ],
      conn
    );

    const actorName = user?.fullName || 'Staff';
    if (cleanBarcode && cleanBarcode !== existing.barcode) {
      await execute(
        'UPDATE ornament_barcodes SET barcode = ?, qr_payload = ? WHERE ornament_id = ?',
        [nextBarcode, `JEWELFLOW:ORN:${existing.ornament_code}:HUID:${nextHuid || 'PENDING'}`, ornId],
        conn
      );
    }
    if (stockLocation && stockLocation !== existing.stock_location) {
      await execute(
        `INSERT INTO ornament_timeline (ornament_id, event_type, title, description, branch_id, reference_type, reference_id, created_by)
         VALUES (?, 'LocationUpdate', ?, ?, ?, 'Ornament', ?, ?)`,
        [ornId, `Moved to ${stockLocation}`, `Updated rack/shelf/bin from ${existing.stock_location || 'Unassigned'} to ${stockLocation}`, existing.branch_id, existing.ornament_code, actorName],
        conn
      );
      await execute(
        `INSERT INTO ornament_location_history (ornament_id, from_branch_id, to_branch_id, from_location, to_location, moved_by)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [ornId, existing.branch_id, existing.branch_id, String(existing.stock_location || 'Unassigned'), stockLocation, actorName],
        conn
      );
    }
    if (nextStatus !== existing.status) {
      await execute(
        `INSERT INTO ornament_status_history (ornament_id, from_status, to_status, reason, reference_type, reference_id, changed_by)
         VALUES (?, ?, ?, 'Updated in Ornament Master', 'Ornament', ?, ?)`,
        [ornId, existing.status, nextStatus, existing.ornament_code, actorName],
        conn
      );
    }

    if (nextHuid) {
      const pRow = await queryOne('SELECT code FROM purities WHERE id = ?', [nextPurityId], conn);
      await execute(
        `INSERT IGNORE INTO huid_records (ornament_id, huid, purity_verified, verified_date, certificate_ref, status)
         VALUES (?, ?, ?, CURDATE(), ?, 'Verified')`,
        [ornId, nextHuid, pRow?.code || '22K', String(existing.ornament_code)],
        conn
      );
    }

    await logAudit(
      {
        userId: user?.id,
        userName: actorName,
        module: 'Ornaments',
        action: 'UPDATE_ORNAMENT',
        referenceType: 'Ornament',
        referenceId: String(existing.ornament_code),
        newValue: body,
      },
      conn
    );
  })
  );

  return queryOne(
    `SELECT o.*,
            COALESCE((SELECT ob.printed_count FROM ornament_barcodes ob WHERE ob.ornament_id = o.id ORDER BY ob.id DESC LIMIT 1), 0) AS barcode_printed_count,
            (SELECT ob.last_printed_at FROM ornament_barcodes ob WHERE ob.ornament_id = o.id ORDER BY ob.id DESC LIMIT 1) AS last_printed_at
     FROM ornaments o WHERE o.id = ?`,
    [ornId]
  );
}

export async function updateOrnamentStatus(ornId, { status, notes, user }) {
  const existing = await queryOne('SELECT id, status, branch_id, ornament_code FROM ornaments WHERE id = ?', [ornId]);
  if (!existing) return null;
  const actorName = user?.fullName || 'Staff';
  await withTransaction(async (conn) => {
    await execute('UPDATE ornaments SET status = ?, updated_at = NOW() WHERE id = ?', [status, ornId], conn);
    await execute(
      `INSERT INTO ornament_timeline (ornament_id, event_type, title, description, branch_id, reference_type, reference_id, created_by)
       VALUES (?, 'StatusChange', ?, ?, ?, 'Ornament', ?, ?)`,
      [ornId, `Status changed: ${existing.status} → ${status}`, notes || 'Manual status update', existing.branch_id, existing.ornament_code, actorName],
      conn
    );
    await execute(
      `INSERT INTO ornament_status_history (ornament_id, from_status, to_status, reason, reference_type, reference_id, changed_by)
       VALUES (?, ?, ?, ?, 'Ornament', ?, ?)`,
      [ornId, existing.status, status, notes || 'Manual status update', existing.ornament_code, actorName],
      conn
    );
    await logAudit(
      {
        userId: user?.id,
        userName: actorName,
        module: 'Ornaments',
        action: 'UPDATE_STATUS',
        referenceType: 'Ornament',
        referenceId: existing.ornament_code,
        oldValue: { status: existing.status },
        newValue: { status },
      },
      conn
    );
  });
  return { id: ornId, status };
}

export async function recordBarcodePrint(ornId, { labelType = 'barcode', labelSize = '50x25mm' }, user, ipAddress) {
  const orn = await queryOne('SELECT id, ornament_code, barcode, sku, huid, name FROM ornaments WHERE id = ?', [ornId]);
  if (!orn) return null;

  const cleanType = ['huid', 'barcode', 'both', 'spec'].includes(String(labelType)) ? String(labelType) : 'barcode';
  const cleanHuid = orn.huid ? String(orn.huid).trim() : '';
  const hasRealHuid = Boolean(cleanHuid && cleanHuid.toUpperCase() !== 'PENDING' && cleanHuid.toUpperCase() !== 'NA');
  if ((cleanType === 'huid' || cleanType === 'both') && !hasRealHuid) {
    return { invalidHuidError: 'Cannot print HUID label: Ornament does not have a real saved BIS HUID code.' };
  }

  const qrPayload = `JEWELFLOW:ORN:${orn.ornament_code}:HUID:${hasRealHuid ? cleanHuid : 'PENDING'}`;
  const actorName = user?.fullName || 'Staff';
  const cleanSizeLabel = String(labelSize || '50x25mm');

  const updated = await withTransaction(async (conn) => {
    const existingRow = await queryOne('SELECT id, printed_count FROM ornament_barcodes WHERE ornament_id = ? ORDER BY id DESC LIMIT 1', [ornId], conn);
    if (existingRow) {
      await execute(
        `UPDATE ornament_barcodes
         SET barcode = ?,
             qr_payload = ?,
             printed_count = COALESCE(printed_count, 0) + 1,
             last_printed_at = NOW(),
             is_active = 1
         WHERE id = ?`,
        [orn.barcode, qrPayload, existingRow.id],
        conn
      );
    } else {
      await execute(
        `INSERT INTO ornament_barcodes (ornament_id, barcode, qr_payload, printed_count, last_printed_at, is_active)
         VALUES (?, ?, ?, 1, NOW(), 1)`,
        [ornId, orn.barcode, qrPayload],
        conn
      );
    }

    const row = await queryOne('SELECT * FROM ornament_barcodes WHERE ornament_id = ? ORDER BY id DESC LIMIT 1', [ornId], conn);

    await logAudit(
      {
        userId: user?.id,
        userName: actorName,
        module: 'Ornaments',
        action:
          cleanType === 'huid'
            ? 'PRINT_HUID_LABEL'
            : cleanType === 'both'
            ? 'PRINT_BOTH_LABELS'
            : 'PRINT_BARCODE_LABEL',
        referenceType: 'Ornament',
        referenceId: orn.ornament_code,
        newValue: {
          labelType: cleanType,
          labelSize: cleanSizeLabel,
          printedCount: row?.printed_count || 1,
          barcode: orn.barcode,
          huid: hasRealHuid ? cleanHuid : null,
        },
        ipAddress,
      },
      conn
    );

    return row;
  });

  return {
    ok: true,
    ornamentId: orn.id,
    ornamentCode: orn.ornament_code,
    barcode: orn.barcode,
    huid: hasRealHuid ? cleanHuid : null,
    labelType: cleanType,
    labelSize: cleanSizeLabel,
    printedCount: Number(updated?.printed_count || 1),
    lastPrintedAt: updated?.last_printed_at || new Date().toISOString(),
    barcode_printed_count: Number(updated?.printed_count || 1),
    last_printed_at: updated?.last_printed_at || new Date().toISOString(),
  };
}

const LINKED_PROTECTED_STATUSES = new Set(['Sold', 'Returned', 'Exchanged', 'Transferred', 'Melted', 'Scrap']);

async function hasMySqlTable(tableName, executor) {
  const dbName = getPoolConfig().database;
  const row = await queryOne(
    `SELECT COUNT(*) AS cnt FROM information_schema.tables WHERE table_schema = ? AND table_name = ?`,
    [dbName, tableName],
    executor
  );
  return Number(row?.cnt || 0) > 0;
}

async function countMySqlSafe(sql, params, executor) {
  try {
    const row = await queryOne(sql, params, executor);
    return Number(row?.cnt || 0);
  } catch {
    return 0;
  }
}

export async function getOrnamentUsageSummary(ornId, executor = undefined) {
  const orn = await queryOne(
    `SELECT id, ornament_code, name, barcode, huid, status, COALESCE(is_archived, 0) AS is_archived
     FROM ornaments WHERE id = ?`,
    [ornId],
    executor
  );
  if (!orn) return null;

  const checks = [
    {
      key: 'sales_invoices',
      label: 'Sales Invoices',
      table: 'sales_invoice_items',
      sql: 'SELECT COUNT(*) AS cnt FROM sales_invoice_items WHERE ornament_id = ? OR linked_ornament_id = ?',
      params: [ornId, ornId],
    },
    {
      key: 'sales_orders',
      label: 'Sales Orders',
      table: 'sales_order_items',
      sql: 'SELECT COUNT(*) AS cnt FROM sales_order_items WHERE ornament_id = ?',
      params: [ornId],
    },
    {
      key: 'sales_returns',
      label: 'Sales Returns',
      table: 'sales_return_items',
      sql: 'SELECT COUNT(*) AS cnt FROM sales_return_items WHERE ornament_id = ?',
      params: [ornId],
    },
    {
      key: 'quotations',
      label: 'Quotations',
      table: 'quotation_items',
      sql: 'SELECT COUNT(*) AS cnt FROM quotation_items WHERE ornament_id = ?',
      params: [ornId],
    },
    {
      key: 'purchases',
      label: 'Purchases',
      table: 'purchase_items',
      sql: 'SELECT COUNT(*) AS cnt FROM purchase_items WHERE ornament_id = ?',
      params: [ornId],
    },
    {
      key: 'purchase_invoices',
      label: 'Purchase Invoices',
      table: 'purchase_invoice_items',
      sql: 'SELECT COUNT(*) AS cnt FROM purchase_invoice_items WHERE ornament_id = ?',
      params: [ornId],
    },
    {
      key: 'stock_transfers',
      label: 'Stock Transfers',
      table: 'stock_transfer_items',
      sql: 'SELECT COUNT(*) AS cnt FROM stock_transfer_items WHERE ornament_id = ?',
      params: [ornId],
    },
    {
      key: 'stock_counts',
      label: 'Stock Count Audits',
      table: 'stock_count_items',
      sql: 'SELECT COUNT(*) AS cnt FROM stock_count_items WHERE ornament_id = ?',
      params: [ornId],
    },
    {
      key: 'stock_transactions',
      label: 'Stock Transactions',
      table: 'stock_transactions',
      sql: `SELECT COUNT(*) AS cnt FROM stock_transactions WHERE layer_type = 'Piece' AND item_ref_id = ? AND txn_type != 'IN_TAGGED'`,
      params: [ornId],
    },
    {
      key: 'karigar_jobs',
      label: 'Karigar Jobs',
      table: 'karigar_jobs',
      sql: 'SELECT COUNT(*) AS cnt FROM karigar_jobs WHERE ornament_id = ?',
      params: [ornId],
    },
    {
      key: 'hallmarking',
      label: 'Hallmarking Records',
      table: 'hallmark_items',
      sql: 'SELECT COUNT(*) AS cnt FROM hallmark_items WHERE ornament_id = ?',
      params: [ornId],
    },
    {
      key: 'hallmark_requests',
      label: 'Hallmark Requests',
      table: 'hallmark_request_items',
      sql: 'SELECT COUNT(*) AS cnt FROM hallmark_request_items WHERE ornament_id = ?',
      params: [ornId],
    },
    {
      key: 'certificates',
      label: 'Digital Certificates',
      table: 'digital_certificates',
      sql: 'SELECT COUNT(*) AS cnt FROM digital_certificates WHERE ornament_id = ?',
      params: [ornId],
    },
    {
      key: 'customer_jewellery',
      label: 'Customer Jewellery Records',
      table: 'customer_jewellery',
      sql: 'SELECT COUNT(*) AS cnt FROM customer_jewellery WHERE ornament_id = ?',
      params: [ornId],
    },
    {
      key: 'non_stock_orders',
      label: 'Custom / Non-Stock Orders',
      table: 'non_stock_orders',
      sql: 'SELECT COUNT(*) AS cnt FROM non_stock_orders WHERE ornament_id = ? OR linked_ornament_id = ?',
      params: [ornId, ornId],
    },
    {
      key: 'customer_jewellery_orders',
      label: 'Customer Jewellery Orders',
      table: 'customer_jewellery_orders',
      sql: 'SELECT COUNT(*) AS cnt FROM customer_jewellery_orders WHERE linked_ornament_id = ?',
      params: [ornId],
    },
    {
      key: 'customer_vault',
      label: 'Customer Vault Items',
      table: 'customer_vault_items',
      sql: 'SELECT COUNT(*) AS cnt FROM customer_vault_items WHERE source_ornament_id = ?',
      params: [ornId],
    },
  ];

  const links = [];
  let linkedCount = 0;
  for (const ch of checks) {
    if (!(await hasMySqlTable(ch.table, executor))) continue;
    const cnt = await countMySqlSafe(ch.sql, ch.params, executor);
    if (cnt > 0) {
      links.push({ key: ch.key, label: ch.label, count: cnt });
      linkedCount += cnt;
    }
  }

  if (LINKED_PROTECTED_STATUSES.has(String(orn.status || ''))) {
    links.push({ key: 'status', label: `Lifecycle Status (${orn.status})`, count: 1 });
    linkedCount += 1;
  }

  return {
    ornament: {
      id: orn.id,
      ornamentCode: orn.ornament_code,
      name: orn.name,
      barcode: orn.barcode,
      huid: orn.huid,
      status: orn.status,
      isArchived: Boolean(orn.is_archived),
    },
    canDelete: linkedCount === 0,
    isArchived: Boolean(orn.is_archived) || orn.status === 'Archived',
    linkedCount,
    links,
  };
}

export async function archiveOrnament(ornId, { reason, user, ipAddress }) {
  return runWithSchemaHeal(() =>
    withTransaction(async (conn) => {
      const existing = await queryOne(
        `SELECT id, ornament_code, name, barcode, huid, status, branch_id, COALESCE(is_archived, 0) AS is_archived
         FROM ornaments WHERE id = ?`,
        [ornId],
        conn
      );
      if (!existing) return null;

      if (Boolean(existing.is_archived) || existing.status === 'Archived') {
        return {
          ok: true,
          alreadyArchived: true,
          archivedId: ornId,
          ornamentCode: existing.ornament_code,
          name: existing.name,
          barcode: existing.barcode,
          huid: existing.huid,
          status: 'Archived',
          isArchived: true,
          message: `Ornament "${existing.name}" (${existing.barcode}) is already archived.`,
        };
      }

      const actorName = user?.fullName || 'Owner';
      const cleanReason = String(reason || 'Archived / deactivated from Ornament Management').trim().slice(0, 240);

      await execute(
        `UPDATE ornaments
         SET is_archived = 1,
             status = 'Archived',
             archived_at = NOW(),
             archived_by = ?,
             updated_at = NOW()
         WHERE id = ?`,
        [actorName, ornId],
        conn
      );

      await execute(
        `INSERT INTO ornament_status_history (ornament_id, from_status, to_status, reason, reference_type, reference_id, changed_by)
         VALUES (?, ?, 'Archived', ?, 'Ornament', ?, ?)`,
        [ornId, existing.status, cleanReason, existing.ornament_code, actorName],
        conn
      );

      await execute(
        `INSERT INTO ornament_timeline (ornament_id, event_type, title, description, branch_id, reference_type, reference_id, created_by)
         VALUES (?, 'Archived', 'Ornament Archived / Deactivated', ?, ?, 'Ornament', ?, ?)`,
        [ornId, cleanReason, existing.branch_id, existing.ornament_code, actorName],
        conn
      );

      await logAudit(
        {
          userId: user?.id,
          userName: actorName,
          module: 'Ornaments',
          action: 'ARCHIVE_ORNAMENT',
          referenceType: 'Ornament',
          referenceId: String(existing.ornament_code),
          oldValue: { status: existing.status, isArchived: Boolean(existing.is_archived) },
          newValue: { status: 'Archived', isArchived: true, reason: cleanReason },
          ipAddress,
        },
        conn
      );

      return {
        ok: true,
        archivedId: ornId,
        ornamentCode: existing.ornament_code,
        name: existing.name,
        barcode: existing.barcode,
        huid: existing.huid,
        status: 'Archived',
        isArchived: true,
        message: `Ornament "${existing.name}" (${existing.barcode}) has been safely archived. All linked historical records and barcode uniqueness are preserved.`,
      };
    })
  );
}

export async function deleteUnusedOrnament(ornId, { user, ipAddress }) {
  return runWithSchemaHeal(async () => {
    const result = await withTransaction(async (conn) => {
      const existingRow = await queryOne('SELECT * FROM ornaments WHERE id = ?', [ornId], conn);
      if (!existingRow) return { notFound: true };

      const usage = await getOrnamentUsageSummary(ornId, conn);
      if (!usage || !usage.canDelete) {
        const links = usage?.links || [];
        const summaryText = links.map((l) => `${l.count} ${l.label}`).join(', ');
        return {
          linkedError: {
            error: `Cannot permanently delete "${existingRow.name}" because it is linked to historical records (${summaryText}). Use Archive / Deactivate instead to preserve transaction integrity.`,
            code: 'ORNAMENT_LINKED',
            canDelete: false,
            linkedCount: usage?.linkedCount || links.length,
            links,
          },
        };
      }

      const imageRows = (await hasMySqlTable('ornament_images', conn))
        ? await query('SELECT file_path FROM ornament_images WHERE ornament_id = ?', [ornId], conn)
        : [];

      if (await hasMySqlTable('stock_transactions', conn)) {
        await execute(
          `DELETE FROM stock_transactions WHERE layer_type = 'Piece' AND item_ref_id = ? AND txn_type = 'IN_TAGGED'`,
          [ornId],
          conn
        );
      }

      for (const depTbl of [
        'ornament_components',
        'ornament_images',
        'ornament_documents',
        'ornament_timeline',
        'ornament_barcodes',
        'ornament_status_history',
        'ornament_location_history',
        'huid_records',
        'customer_wishlist',
        'customer_wishlist_items',
      ]) {
        if (await hasMySqlTable(depTbl, conn)) {
          await execute(`DELETE FROM \`${depTbl}\` WHERE ornament_id = ?`, [ornId], conn);
        }
      }

      const delRes = await execute('DELETE FROM ornaments WHERE id = ?', [ornId], conn);
      if (!delRes || Number(delRes.affectedRows || 0) === 0) {
        return { notFound: true };
      }

      const actorName = user?.fullName || 'Owner';
      await logAudit(
        {
          userId: user?.id,
          userName: actorName,
          module: 'Ornaments',
          action: 'DELETE_ORNAMENT',
          referenceType: 'Ornament',
          referenceId: String(existingRow.ornament_code || ornId),
          oldValue: {
            id: ornId,
            ornamentCode: existingRow.ornament_code,
            name: existingRow.name,
            barcode: existingRow.barcode,
            huid: existingRow.huid,
            grossWeight: existingRow.gross_weight,
            netWeight: existingRow.net_weight,
            sellingPrice: existingRow.selling_price,
          },
          newValue: { deleted: true },
          ipAddress,
        },
        conn
      );

      return { existingRow, imageRows };
    });

    if (result.notFound || result.linkedError) return result;

    // Safely clean up unreferenced uploaded image files inside uploads/ornaments
    for (const img of result.imageRows || []) {
      if (img?.file_path && String(img.file_path).startsWith('/uploads/ornaments/')) {
        const usedRow = await queryOne('SELECT COUNT(*) AS cnt FROM ornament_images WHERE file_path = ?', [img.file_path]);
        if (Number(usedRow?.cnt || 0) === 0) {
          const filename = String(img.file_path).slice('/uploads/ornaments/'.length);
          const resolvedPath = path.resolve(ORNAMENTS_UPLOAD_DIR, filename);
          if (resolvedPath.startsWith(ORNAMENTS_UPLOAD_DIR + path.sep) && fs.existsSync(resolvedPath)) {
            try {
              fs.unlinkSync(resolvedPath);
            } catch {
              // ignore cleanup failure
            }
          }
        }
      }
    }

    const row = result.existingRow;
    return {
      ok: true,
      deletedId: ornId,
      ornamentCode: row.ornament_code,
      name: row.name,
      barcode: row.barcode,
      huid: row.huid,
      message: `Ornament "${row.name}" (Barcode: ${row.barcode || '—'}) permanently deleted.`,
    };
  });
}

export function getDefaultLabelFields() {
  return [
    { key: 'barcode', label: 'ID', enabled: true, displayOrder: 1, customValue: '' },
    { key: 'name', label: 'ORNAMENT', enabled: true, displayOrder: 2, customValue: '' },
    { key: 'purity', label: 'PURITY', enabled: true, displayOrder: 3, customValue: '' },
    { key: 'huid', label: 'HUID', enabled: true, displayOrder: 4, customValue: '' },
    { key: 'shop_name', label: 'SHOP', enabled: true, displayOrder: 5, customValue: 'BANSI JEWELLERS' },
    { key: 'gross_weight', label: 'G.W.', enabled: true, displayOrder: 6, customValue: '' },
    { key: 'net_weight', label: 'N.W.', enabled: true, displayOrder: 7, customValue: '' },
    { key: 'charge', label: 'L.', enabled: true, displayOrder: 8, customValue: '' },
    { key: 'size', label: 'SIZE', enabled: true, displayOrder: 9, customValue: '' },
  ];
}

export async function getThreeDigitBarcodeAllocation() {
  const rows = await query(
    "SELECT barcode FROM ornaments WHERE barcode IS NOT NULL AND barcode != ''"
  );
  const usedThreeDigit = new Set();
  for (const r of rows) {
    const b = String(r.barcode || '').trim();
    if (/^\d{3}$/.test(b)) {
      const n = Number(b);
      if (n >= 1 && n <= 999) usedThreeDigit.add(n);
    }
  }
  let nextBarcode = null;
  for (let n = 1; n <= 999; n += 1) {
    if (!usedThreeDigit.has(n)) {
      nextBarcode = String(n).padStart(3, '0');
      break;
    }
  }
  const usedCount = usedThreeDigit.size;
  const remainingCount = Math.max(0, 999 - usedCount);
  const exhausted = nextBarcode === null;
  return {
    nextBarcode,
    usedCount,
    remainingCount,
    maxCapacity: 999,
    exhausted,
    warning: exhausted
      ? 'All 999 three-digit barcode numbers (001-999) are currently assigned. Edit or free an unused barcode instead of creating duplicates.'
      : null,
  };
}

function formatLabelSettingsRow(row) {
  const defaultFields = getDefaultLabelFields();
  let parsedFields = defaultFields;
  try {
    const rawArr = JSON.parse(String(row?.fields_config_json || '[]'));
    if (Array.isArray(rawArr) && rawArr.length > 0) {
      parsedFields = rawArr
        .filter((f) => f && f.key !== 'type')
        .map((f, idx) => ({
          key: String(f.key || ''),
          label: String(f.label || ''),
          enabled: f.enabled !== false,
          displayOrder: Number(f.displayOrder || idx + 1),
          customValue: String(f.customValue ?? ''),
        }))
        .sort((a, b) => a.displayOrder - b.displayOrder);
      if (!parsedFields.some((f) => f.key === 'purity')) {
        parsedFields.splice(2, 0, { key: 'purity', label: 'PURITY', enabled: true, displayOrder: 3, customValue: '' });
        parsedFields = parsedFields.map((f, idx) => ({ ...f, displayOrder: idx + 1 }));
      }
    }
  } catch {
    parsedFields = defaultFields;
  }
  const stripLen = Number(row?.strip_length_mm);
  const stripWid = Number(row?.strip_width_mm);
  const cornerRad = Number(row?.corner_radius_mm);
  const printMar = Number(row?.print_margin_mm);
  const printDens = Number(row?.print_density);
  return {
    settingKey: String(row?.setting_key || 'default'),
    selectedSize: String(row?.selected_size || '81x12mm'),
    customWidthMm: Number(row?.custom_width_mm) || 54,
    customHeightMm: Number(row?.custom_height_mm) || 12,
    stripLengthMm: Number.isFinite(stripLen) && stripLen > 0 ? stripLen : 27,
    stripWidthMm: Number.isFinite(stripWid) && stripWid > 0 ? stripWid : 3,
    cornerRadiusMm: Number.isFinite(cornerRad) && cornerRad >= 0 ? cornerRad : 2.0,
    printMarginMm: Number.isFinite(printMar) && printMar >= 0 ? printMar : 0.7,
    printDensity: Number.isFinite(printDens) && printDens > 0 ? printDens : 100,
    showroomName: String(row?.showroom_name || 'BANSI JEWELLERS'),
    fieldsConfig: parsedFields,
    updatedBy: String(row?.updated_by || 'System'),
    updatedAt: row?.updated_at || null,
  };
}

export async function getLabelSettings() {
  const defaultFields = getDefaultLabelFields();
  let row = await queryOne("SELECT * FROM ornament_label_settings WHERE setting_key = 'default'");
  if (!row) {
    await execute(
      `INSERT IGNORE INTO ornament_label_settings (
        setting_key, selected_size, custom_width_mm, custom_height_mm,
        strip_length_mm, strip_width_mm, corner_radius_mm, print_margin_mm,
        print_density, showroom_name, fields_config_json, updated_by
      ) VALUES ('default', '81x12mm', 54, 12, 27, 3, 2.0, 0.7, 100, 'BANSI JEWELLERS', ?, 'System')`,
      [JSON.stringify(defaultFields)]
    ).catch(() => {});
    row = await queryOne("SELECT * FROM ornament_label_settings WHERE setting_key = 'default'").catch(() => null);
  }
  return formatLabelSettingsRow(row);
}

export async function saveLabelSettings(payload = {}, user = {}) {
  const allowedSizes = ['81x12mm', 'custom', '50x12mm', '18x12mm', '16x15mm', '50x25mm', '58x40mm', '75x15mm', '80mm', 'a4'];
  const nextSize = allowedSizes.includes(String(payload.selectedSize)) ? String(payload.selectedSize) : '81x12mm';
  const wMm = Math.round(Math.min(210, Math.max(10, Number(payload.customWidthMm ?? 54) || 54)) * 10) / 10;
  const hMm = Math.round(Math.min(297, Math.max(8, Number(payload.customHeightMm ?? 12) || 12)) * 10) / 10;
  const sLenMm = Math.round(Math.min(80, Math.max(10, Number(payload.stripLengthMm ?? 27) || 27)) * 10) / 10;
  const sWidMm = Math.round(Math.min(8, Math.max(1, Number(payload.stripWidthMm ?? 3) || 3)) * 10) / 10;
  const cRadMm = Math.round(Math.min(4, Math.max(0.5, Number(payload.cornerRadiusMm ?? 2.0) || 2.0)) * 10) / 10;
  const pMarVal = Number(payload.printMarginMm);
  const pMarMm = Number.isFinite(pMarVal) ? Math.round(Math.min(3, Math.max(0, pMarVal)) * 10) / 10 : 0.7;
  const pDens = Math.round(Math.min(140, Math.max(60, Number(payload.printDensity ?? 100) || 100)));
  const cleanShop = String(payload.showroomName ?? 'BANSI JEWELLERS').trim().slice(0, 80) || 'BANSI JEWELLERS';
  const defaultFields = getDefaultLabelFields();
  const cleanFields =
    Array.isArray(payload.fieldsConfig) && payload.fieldsConfig.length > 0
      ? payload.fieldsConfig
          .filter((f) => f && f.key !== 'type')
          .map((f, idx) => ({
            key: String(f.key || defaultFields[idx]?.key || `field_${idx}`).slice(0, 40),
            label: String(f.label ?? '').slice(0, 40),
            enabled: f.enabled !== false,
            displayOrder: Number(f.displayOrder || idx + 1),
            customValue: String(f.customValue ?? '').slice(0, 120),
          }))
      : defaultFields;

  await execute(
    `INSERT INTO ornament_label_settings (
      setting_key, selected_size, custom_width_mm, custom_height_mm, strip_length_mm, strip_width_mm,
      corner_radius_mm, print_margin_mm, print_density, showroom_name, fields_config_json, updated_by, updated_at
    ) VALUES ('default', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
    ON DUPLICATE KEY UPDATE
      selected_size = VALUES(selected_size),
      custom_width_mm = VALUES(custom_width_mm),
      custom_height_mm = VALUES(custom_height_mm),
      strip_length_mm = VALUES(strip_length_mm),
      strip_width_mm = VALUES(strip_width_mm),
      corner_radius_mm = VALUES(corner_radius_mm),
      print_margin_mm = VALUES(print_margin_mm),
      print_density = VALUES(print_density),
      showroom_name = VALUES(showroom_name),
      fields_config_json = VALUES(fields_config_json),
      updated_by = VALUES(updated_by),
      updated_at = NOW()`,
    [nextSize, wMm, hMm, sLenMm, sWidMm, cRadMm, pMarMm, pDens, cleanShop, JSON.stringify(cleanFields), user.fullName || 'Staff']
  );

  await logAudit({
    userId: user.id,
    userName: user.fullName || 'Staff',
    module: 'Ornaments',
    action: 'UPDATE_LABEL_SETTINGS',
    referenceType: 'LabelSettings',
    referenceId: 'default',
    newValue: {
      selectedSize: nextSize,
      customWidthMm: wMm,
      customHeightMm: hMm,
      stripLengthMm: sLenMm,
      stripWidthMm: sWidMm,
      cornerRadiusMm: cRadMm,
      printMarginMm: pMarMm,
      printDensity: pDens,
      showroomName: cleanShop,
    },
  });

  return getLabelSettings();
}

export async function resetLabelSettings(user = {}) {
  const defaultFields = getDefaultLabelFields();
  await execute(
    `INSERT INTO ornament_label_settings (
      setting_key, selected_size, custom_width_mm, custom_height_mm, strip_length_mm, strip_width_mm,
      corner_radius_mm, print_margin_mm, print_density, showroom_name, fields_config_json, updated_by, updated_at
    ) VALUES ('default', '81x12mm', 54, 12, 27, 3, 2.0, 0.7, 100, 'BANSI JEWELLERS', ?, ?, NOW())
    ON DUPLICATE KEY UPDATE
      selected_size = '81x12mm',
      custom_width_mm = 54,
      custom_height_mm = 12,
      strip_length_mm = 27,
      strip_width_mm = 3,
      corner_radius_mm = 2.0,
      print_margin_mm = 0.7,
      print_density = 100,
      showroom_name = 'BANSI JEWELLERS',
      fields_config_json = VALUES(fields_config_json),
      updated_by = VALUES(updated_by),
      updated_at = NOW()`,
    [JSON.stringify(defaultFields), user.fullName || 'Staff']
  );
  return getLabelSettings();
}
