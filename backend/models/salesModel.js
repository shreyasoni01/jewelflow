import crypto from 'crypto';
import QRCode from 'qrcode';
import {
  ensureSchemaReadyIfPending,
  ensureVaultTablesReady,
  execute,
  query,
  queryOne,
  withTransaction,
} from '../config/database.js';
import { logAudit, postJournalEntry } from '../services/accountingService.js';
import { round2, round3 } from '../utils/math.js';

async function allocateSequenceNo(conn, moduleCode, fallbackPrefix, fallbackPadding, fallbackNext) {
  const seqRow = await queryOne(
    'SELECT prefix, next_number, padding FROM numbering_sequences WHERE module_code = ? LIMIT 1',
    [moduleCode],
    conn
  );

  let prefix = seqRow?.prefix || fallbackPrefix;
  let padding = Math.max(1, Math.min(8, Number(seqRow?.padding ?? fallbackPadding)));
  let nextNum = Math.max(1, Number(seqRow?.next_number ?? fallbackNext));

  if (moduleCode === 'SALES_INVOICE') {
    const prefixRow = await queryOne(`SELECT setting_value FROM system_settings WHERE setting_key = 'invoice_prefix'`, [], conn);
    const nextNumRow = await queryOne(`SELECT setting_value FROM system_settings WHERE setting_key = 'invoice_next_number'`, [], conn);
    const padRow = await queryOne(`SELECT setting_value FROM system_settings WHERE setting_key = 'invoice_padding'`, [], conn);
    if (!seqRow?.prefix && prefixRow?.setting_value) prefix = prefixRow.setting_value;
    if (padRow?.setting_value && !seqRow?.padding) {
      padding = Math.max(1, Math.min(8, Number(padRow.setting_value)));
    }
    if (!seqRow && nextNumRow?.setting_value) {
      nextNum = Math.max(1, Number(nextNumRow.setting_value));
    }
  }

  let code = `${prefix}${String(nextNum).padStart(padding, '0')}`;
  const isTaken = async (candidate) => {
    if (moduleCode === 'SALES_INVOICE') {
      return Boolean(await queryOne('SELECT 1 AS found FROM sales_invoices WHERE invoice_no = ?', [candidate], conn));
    }
    if (moduleCode === 'QUOTATION') {
      return Boolean(await queryOne('SELECT 1 AS found FROM quotations WHERE quotation_no = ?', [candidate], conn));
    }
    return Boolean(
      (await queryOne('SELECT 1 AS found FROM old_gold_exchanges WHERE exchange_no = ?', [candidate], conn)) ||
        (await queryOne('SELECT 1 AS found FROM customer_order_old_gold WHERE exchange_no = ?', [candidate], conn))
    );
  };

  while (await isTaken(code)) {
    nextNum += 1;
    code = `${prefix}${String(nextNum).padStart(padding, '0')}`;
  }

  return { code, prefix, nextNumber: nextNum, padding };
}

async function commitSequenceNo(conn, moduleCode, usedNum) {
  const nextVal = usedNum + 1;
  await execute('UPDATE numbering_sequences SET next_number = ?, updated_at = NOW() WHERE module_code = ?', [nextVal, moduleCode], conn);
  if (moduleCode === 'SALES_INVOICE') {
    await execute(
      `INSERT INTO system_settings (setting_key, setting_group, setting_value, updated_by, updated_at)
       VALUES ('invoice_next_number', 'Invoice', ?, 'System', NOW())
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = NOW()`,
      [String(nextVal)],
      conn
    );
    await execute(
      `INSERT INTO settings (setting_key, setting_group, setting_value, updated_by, updated_at)
       VALUES ('invoice_next_number', 'Invoice', ?, 'System', NOW())
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = NOW()`,
      [String(nextVal)],
      conn
    );
  }
}

export async function listInvoices({ page, limit, offset, filters }) {
  const conds = ['1=1'];
  const params = [];

  if (filters.search) {
    const q = `%${String(filters.search).trim()}%`;
    conds.push('(si.invoice_no LIKE ? OR c.full_name LIKE ? OR c.mobile LIKE ?)');
    params.push(q, q, q);
  }
  if (filters.branchId) {
    conds.push('si.branch_id = ?');
    params.push(Number(filters.branchId));
  }
  if (filters.status) {
    conds.push('si.status = ?');
    params.push(String(filters.status));
  }
  if (filters.dateFrom) {
    conds.push('si.invoice_date >= ?');
    params.push(String(filters.dateFrom));
  }
  if (filters.dateTo) {
    conds.push('si.invoice_date <= ?');
    params.push(String(filters.dateTo));
  }

  const whereSql = conds.join(' AND ');
  const countRow = await queryOne(
    `SELECT COUNT(*) AS cnt FROM sales_invoices si JOIN customers c ON c.id = si.customer_id WHERE ${whereSql}`,
    params
  );
  const total = Number(countRow?.cnt || 0);

  const safeLimit = Math.max(1, Math.min(500, Number.parseInt(limit, 10) || 20));
  const safeOffset = Math.max(0, Number.parseInt(offset, 10) || 0);

  const rows = await query(
    `SELECT si.*, c.full_name AS customer_name, c.mobile AS customer_mobile, c.customer_code,
            b.name AS branch_name, u.full_name AS salesperson_name
     FROM sales_invoices si
     JOIN customers c ON c.id = si.customer_id
     JOIN branches b ON b.id = si.branch_id
     LEFT JOIN users u ON u.id = si.salesperson_id
     WHERE ${whereSql}
     ORDER BY si.id DESC
     LIMIT ${safeLimit} OFFSET ${safeOffset}`,
    params
  );

  return {
    data: rows,
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
}

export async function getInvoiceDetail(id) {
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
  if (!invoice) return null;

  const [company, items, payments, oldGoldExchanges, savingAdjustments, nonStockOrders, journals, stockMovements, certificates] = await Promise.all([
    queryOne('SELECT * FROM companies LIMIT 1'),
    query(
      `SELECT sii.*,
              COALESCE(NULLIF(TRIM(sii.category_name), ''), cat.name) AS category_name,
              COALESCE(NULLIF(TRIM(sii.huid), ''), o.huid) AS huid,
              COALESCE(NULLIF(TRIM(sii.hsn_code), ''), cat.hsn_code, CASE WHEN LOWER(COALESCE(sii.metal_name, '')) = 'silver' THEN '7114' ELSE '7113' END) AS hsn_code,
              (SELECT file_path FROM ornament_images oi WHERE oi.ornament_id = sii.ornament_id ORDER BY oi.is_primary DESC LIMIT 1) AS image_url
       FROM sales_invoice_items sii
       LEFT JOIN ornaments o ON o.id = sii.ornament_id
       LEFT JOIN categories cat ON cat.id = o.category_id
       WHERE sii.invoice_id = ?`,
      [id]
    ),
    query(`SELECT * FROM payments WHERE reference_type = 'SalesInvoice' AND reference_id = ? ORDER BY id ASC`, [id]),
    query(`SELECT * FROM old_gold_exchanges WHERE invoice_id = ?`, [id]),
    query(
      `SELECT isa.*, csa.account_no, csa.scheme_name
       FROM invoice_saving_adjustments isa
       JOIN customer_saving_accounts csa ON csa.id = isa.saving_account_id
       WHERE isa.invoice_id = ?
       ORDER BY isa.id ASC`,
      [id]
    ),
    query(
      `SELECT nso.*, o.ornament_code AS linked_ornament_code, o.name AS linked_ornament_name
       FROM non_stock_orders nso
       LEFT JOIN ornaments o ON o.id = nso.linked_ornament_id
       WHERE nso.invoice_id = ?
       ORDER BY nso.id ASC`,
      [id]
    ),
    query(`SELECT * FROM journal_entries WHERE reference_type = 'SalesInvoice' AND reference_id = ?`, [String(id)]),
    query(`SELECT * FROM stock_transactions WHERE reference_type = 'SalesInvoice' AND reference_id = ?`, [String(invoice.invoice_no)]),
    query(
      `SELECT dc.*, o.name AS ornament_name, o.ornament_code, o.design_number, o.gross_weight, o.net_weight, o.huid
       FROM digital_certificates dc
       JOIN ornaments o ON o.id = dc.ornament_id
       WHERE dc.invoice_id = ?`,
      [id]
    ),
  ]);

  const journalItems = await Promise.all(
    journals.map(async (j) => ({
      ...j,
      lines: await query('SELECT * FROM journal_entry_items WHERE entry_id = ?', [j.id]),
    }))
  );

  const certsWithQr = await Promise.all(
    certificates.map(async (c) => ({
      ...c,
      qrDataUrl: await QRCode.toDataURL(String(c.qr_payload)),
    }))
  );

  return {
    company,
    invoice,
    items,
    payments,
    oldGoldExchanges,
    savingAdjustments,
    nonStockOrders,
    accountingEntries: journalItems,
    stockMovements,
    certificates: certsWithQr,
  };
}

export async function reprintInvoice(id, user, ipAddress) {
  const existing = await queryOne('SELECT id, invoice_no, reprint_count FROM sales_invoices WHERE id = ?', [id]);
  if (!existing) return null;

  await execute('UPDATE sales_invoices SET reprint_count = COALESCE(reprint_count, 0) + 1 WHERE id = ?', [id]);
  await logAudit({
    userId: user?.id,
    userName: user?.fullName || 'Staff',
    module: 'Sales',
    action: 'REPRINT_INVOICE',
    referenceType: 'SalesInvoice',
    referenceId: existing.invoice_no,
    newValue: { reprintCount: Number(existing.reprint_count || 0) + 1 },
    ipAddress,
  });

  const detail = await getInvoiceDetail(id);
  return { isReprint: true, ...detail };
}

export async function findInvoiceByOfflineClientId(offlineClientId) {
  return queryOne('SELECT * FROM sales_invoices WHERE offline_client_id = ?', [String(offlineClientId)]);
}

export async function createPosInvoice(payload, user, ipAddress) {
  const {
    customerId,
    branchId,
    calcMethod = 'METHOD_A',
    items = [],
    payments = [],
    oldGold,
    discountAmount = 0,
    quotationId,
    offlineClientId,
    pricingMode = 'exclusive',
    isInterstate = false,
    savingAdjustments = [],
    savingAdjustmentAmount = 0,
    useSavingBalance = false,
    remarks,
  } = payload;

  const default24kOgRate = 0;
  if (oldGold && oldGold.grossWeight !== undefined && Number(oldGold.grossWeight) > 0) {
    const ogG = Number(oldGold.grossWeight);
    const ogS = Number(oldGold.stoneWeight ?? oldGold.stoneDeductionWt ?? 0);
    const ogRate = Number(oldGold.purchaseRate ?? oldGold.applicableRate ?? default24kOgRate);
    const ogDed = Number(oldGold.testingDeduction ?? oldGold.deductionAmount ?? 0);
    const hasExplicitNet = oldGold.netWeight !== undefined && oldGold.netWeight !== '' && oldGold.netWeight !== null;
    const ogNetCheck = hasExplicitNet ? Number(oldGold.netWeight) : ogG - ogS;
    if (
      !Number.isFinite(ogG) ||
      !Number.isFinite(ogS) ||
      ogS < 0 ||
      ogG <= ogS ||
      !Number.isFinite(ogNetCheck) ||
      ogNetCheck <= 0 ||
      ogNetCheck > ogG ||
      !Number.isFinite(ogRate) ||
      ogRate <= 0 ||
      !Number.isFinite(ogDed) ||
      ogDed < 0
    ) {
      return { validationError: 'Invalid old gold exchange weights or purchase rate' };
    }
  }

  const runInvoiceTx = () =>
    withTransaction(async (conn) => {
      const customer = await queryOne('SELECT * FROM customers WHERE id = ? FOR UPDATE', [Number(customerId)], conn);
    if (!customer) throw new Error('Selected customer not found');

    const bId = Number(branchId || user?.branchId || 1);
    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    const allocatedInv = await allocateSequenceNo(conn, 'SALES_INVOICE', 'INV-2026-', 3, 102);
    const invNum = allocatedInv.nextNumber;
    const invoiceNo = allocatedInv.code;

    let totalBaseSum = 0;
    let totalItemTaxable = 0;
    let totalItemGst = 0;
    let totalMakingIncome = 0;
    let hasCustomGstRate = false;

    const taxRow = await queryOne(`SELECT * FROM tax_configs WHERE hsn_code = '7113' AND is_active = 1 ORDER BY effective_from DESC LIMIT 1`, [], conn);
    const defaultGstPercent = taxRow ? Number(taxRow.cgst_rate) + Number(taxRow.sgst_rate) : 3;

    const preparedItems = [];
    let customSeq = 0;
    for (const item of items) {
      const isNonStock = Boolean(item?.isNonStock);
      if (!isNonStock) {
        const orn = await queryOne(
          `SELECT o.*, m.name AS metal_name, p.code AS purity_code, c.hsn_code, c.name AS category_name
           FROM ornaments o
           JOIN metals m ON m.id = o.metal_id
           JOIN purities p ON p.id = o.purity_id
           JOIN categories c ON c.id = o.category_id
           WHERE o.id = ? FOR UPDATE`,
          [Number(item.ornamentId)],
          conn
        );

        if (!orn) throw new Error(`Ornament ID ${item.ornamentId} not found`);
        if (!['Available', 'Reserved'].includes(orn.status)) {
          throw new Error(`Ornament ${orn.ornament_code} is currently "${orn.status}" and cannot be billed`);
        }

        const quantity = Math.max(1, Math.round(Number(item.quantity ?? orn.quantity ?? 1)));
        const effGrossWeight =
          item.grossWeight !== undefined && item.grossWeight !== null && item.grossWeight !== ''
            ? round3(Number(item.grossWeight))
            : round3(Number(orn.gross_weight));
        const effNetWeight =
          item.netWeight !== undefined && item.netWeight !== null && item.netWeight !== ''
            ? round3(Number(item.netWeight))
            : round3(Number(orn.net_weight));
        if (!Number.isFinite(effGrossWeight) || effGrossWeight <= 0 || !Number.isFinite(effNetWeight) || effNetWeight <= 0) {
          throw new Error(`Item "${orn.name}" requires positive gross and net weight`);
        }
        if (effNetWeight > effGrossWeight + 0.001) {
          throw new Error(`Item "${orn.name}": net weight cannot exceed gross weight`);
        }
        const effStoneWeight =
          item.stoneWeight !== undefined && item.stoneWeight !== null && item.stoneWeight !== ''
            ? round3(Math.max(0, Number(item.stoneWeight)))
            : (item.grossWeight !== undefined || item.netWeight !== undefined
              ? round3(Math.max(0, effGrossWeight - effNetWeight))
              : round3(Number(orn.stone_weight)));
        const effMetalName = String(item.metalName || orn.metal_name || 'Gold').trim() || orn.metal_name;
        const effPurityName = String(item.purityName || orn.purity_code || '22K').trim() || orn.purity_code;
        const effItemName = String(item.itemName || item.ornamentName || orn.name).trim() || orn.name;
        const effCategoryName = String(item.categoryName || orn.category_name || '').trim() || null;
        const effHsnCode = String(item.hsnCode || orn.hsn_code || (effMetalName.toLowerCase() === 'silver' ? '7114' : '7113')).trim();

        const savedOrnRate = Number(orn.metal_rate || 0) > 0 ? Number(orn.metal_rate) : null;
        const explicitMetalVal = item.metalValue ?? item.rateRs;
        const hasExplicitMetal = explicitMetalVal !== undefined && explicitMetalVal !== null && explicitMetalVal !== '';
        const lockedRate = round2(
          item.lockedRate !== undefined && item.lockedRate !== null && item.lockedRate !== ''
            ? Number(item.lockedRate)
            : hasExplicitMetal && effNetWeight * quantity > 0
              ? Number(explicitMetalVal) / (effNetWeight * quantity)
              : savedOrnRate ?? 0
        );
        const metalValue = hasExplicitMetal
          ? round2(Number(explicitMetalVal))
          : round2(effNetWeight * quantity * lockedRate);
        const explicitMakingPerGm =
          item.makingPerGm !== undefined && item.makingPerGm !== null && item.makingPerGm !== ''
            ? round2(Number(item.makingPerGm))
            : null;
        const makingPerGm = round2(explicitMakingPerGm ?? Number(orn.making_per_gm ?? 0));
        const hasExplicitMaking =
          item.makingCharge !== undefined && item.makingCharge !== null && item.makingCharge !== '' && (Number(item.makingCharge) > 0 || makingPerGm <= 0);
        const makingCharge = hasExplicitMaking
          ? round2(Number(item.makingCharge))
          : makingPerGm > 0
            ? round2(effNetWeight * quantity * makingPerGm)
            : round2(Number(orn.making_cost ?? 0));
        const wastagePercent = Number(item.wastagePercent ?? orn.wastage_percent ?? 0);
        const wastageCharge = round2(Number(item.wastageCharge ?? (metalValue * wastagePercent) / 100));
        const stoneValue = round2(Number(item.stoneValue ?? orn.stone_cost ?? 0));
        const hallmarkCharge = round2(Number(item.hallmarkCharge ?? orn.hallmark_charge ?? 0));
        const otherCharges = round2(Number(item.otherCharges ?? item.extraCharges ?? orn.other_cost ?? 0));
        const itemDisc = round2(Number(item.discountAmount ?? orn.item_discount ?? 0));
        const itemGstRate = item.gstRate !== undefined && item.gstRate !== '' ? Number(item.gstRate) : defaultGstPercent;
        if (Math.abs(itemGstRate - defaultGstPercent) > 0.001) hasCustomGstRate = true;

        const baseBeforeGst = round2(Math.max(0, metalValue + makingCharge + wastageCharge + stoneValue + hallmarkCharge + otherCharges - itemDisc));
        const taxableValue = pricingMode === 'inclusive' ? round2(baseBeforeGst / (1 + itemGstRate / 100)) : baseBeforeGst;
        const gstAmount = pricingMode === 'inclusive' ? round2(baseBeforeGst - taxableValue) : round2((taxableValue * itemGstRate) / 100);
        const lineTotal = round2(taxableValue + gstAmount);
        const grossProfit = round2(taxableValue - Number(orn.total_cost));

        totalBaseSum = round2(totalBaseSum + baseBeforeGst);
        totalItemTaxable = round2(totalItemTaxable + taxableValue);
        totalItemGst = round2(totalItemGst + gstAmount);
        totalMakingIncome = round2(totalMakingIncome + makingCharge);

        preparedItems.push({
          ornamentId: orn.id,
          ornamentCode: orn.ornament_code,
          ornamentName: effItemName,
          categoryName: effCategoryName,
          hsnCode: effHsnCode,
          metalName: effMetalName,
          purityName: effPurityName,
          huid: orn.huid,
          size: item.size !== undefined ? (String(item.size).trim() || null) : (orn.size ? String(orn.size).trim() : null),
          grossWeight: effGrossWeight,
          stoneWeight: effStoneWeight,
          netWeight: effNetWeight,
          quantity,
          lockedRate,
          metalValue,
          makingPerGm,
          makingCharge,
          wastagePercent,
          wastageCharge,
          stoneValue,
          hallmarkCharge,
          otherCharges,
          itemDiscount: itemDisc,
          taxableValue,
          gstRate: itemGstRate,
          gstAmount,
          lineTotal,
          costPrice: Number(orn.total_cost),
          grossProfit,
          fineWeight: Number(orn.fine_weight),
          prevStatus: orn.status,
          isNonStock: false,
          itemSourceType: 'StockItem',
          remarks: item.remarks !== undefined ? (String(item.remarks).trim() || null) : (orn.remarks ? String(orn.remarks).trim() : null),
          orderStatus: null,
        });
      } else {
        customSeq += 1;
        let templateOrn = null;
        if (item.ornamentId && Number(item.ornamentId) > 0) {
          templateOrn = await queryOne(
            `SELECT o.*, m.name AS metal_name, p.code AS purity_code, c.hsn_code, c.name AS category_name
             FROM ornaments o
             JOIN metals m ON m.id = o.metal_id
             JOIN purities p ON p.id = o.purity_id
             JOIN categories c ON c.id = o.category_id
             WHERE o.id = ?`,
            [Number(item.ornamentId)],
            conn
          );
        }

        const itemName = String(item.itemName || item.ornamentName || templateOrn?.name || 'Custom Jewellery Item').trim();
        const categoryName = String(item.categoryName || templateOrn?.category_name || 'Custom / Made to Order').trim();
        const metalName = String(item.metalName || templateOrn?.metal_name || 'Gold').trim();
        const purityName = String(item.purityName || templateOrn?.purity_code || (metalName === 'Silver' ? '999S' : '22K')).trim();
        const quantity = Math.max(1, Math.round(Number(item.quantity ?? 1)));
        const grossWeight = round3(Number(item.grossWeight ?? templateOrn?.gross_weight ?? item.netWeight ?? 0));
        const stoneWeight = round3(Number(item.stoneWeight ?? templateOrn?.stone_weight ?? 0));
        const netWeight = round3(
          item.netWeight !== undefined && Number(item.netWeight) > 0
            ? Number(item.netWeight)
            : Math.max(0, grossWeight - stoneWeight) || Number(templateOrn?.net_weight || 0)
        );
        if (netWeight <= 0 && grossWeight <= 0) {
          throw new Error(`Non-stock item "${itemName}" requires positive net/gross weight`);
        }

        const fallbackRate = Number(templateOrn?.metal_rate || 0) > 0 ? Number(templateOrn?.metal_rate) : 0;
        const explicitMetalVal = item.metalValue ?? item.rateRs;
        const hasExplicitMetal = explicitMetalVal !== undefined && explicitMetalVal !== null && explicitMetalVal !== '';
        const lockedRate = round2(
          item.lockedRate !== undefined && item.lockedRate !== null && item.lockedRate !== ''
            ? Number(item.lockedRate)
            : hasExplicitMetal && netWeight * quantity > 0
              ? Number(explicitMetalVal) / (netWeight * quantity)
              : fallbackRate
        );
        const metalValue = hasExplicitMetal
          ? round2(Number(explicitMetalVal))
          : round2(netWeight * quantity * lockedRate);
        const explicitMakingPerGm =
          item.makingPerGm !== undefined && item.makingPerGm !== null && item.makingPerGm !== ''
            ? round2(Number(item.makingPerGm))
            : null;
        const makingPerGm = round2(explicitMakingPerGm ?? Number(templateOrn?.making_per_gm ?? 0));
        const hasExplicitMaking =
          item.makingCharge !== undefined && item.makingCharge !== null && item.makingCharge !== '' && (Number(item.makingCharge) > 0 || makingPerGm <= 0);
        const makingCharge = hasExplicitMaking
          ? round2(Number(item.makingCharge))
          : makingPerGm > 0
            ? round2(netWeight * quantity * makingPerGm)
            : round2(Number(templateOrn?.making_cost ?? 0));
        const wastagePercent = Number(item.wastagePercent ?? 0);
        const wastageCharge = round2(
          item.wastageCharge !== undefined ? Number(item.wastageCharge) : (metalValue * wastagePercent) / 100
        );
        const stoneValue = round2(Number(item.stoneValue ?? templateOrn?.stone_cost ?? 0));
        const hallmarkCharge = round2(Number(item.hallmarkCharge ?? templateOrn?.hallmark_charge ?? 0));
        const otherCharges = round2(Number(item.otherCharges ?? item.extraCharges ?? templateOrn?.other_cost ?? 0));
        const itemDisc = round2(Number(item.discountAmount ?? templateOrn?.item_discount ?? 0));
        const itemGstRate = item.gstRate !== undefined && item.gstRate !== '' ? Number(item.gstRate) : defaultGstPercent;
        if (Math.abs(itemGstRate - defaultGstPercent) > 0.001) hasCustomGstRate = true;

        const baseBeforeGst = round2(Math.max(0, metalValue + makingCharge + wastageCharge + stoneValue + hallmarkCharge + otherCharges - itemDisc));
        const taxableValue = pricingMode === 'inclusive' ? round2(baseBeforeGst / (1 + itemGstRate / 100)) : baseBeforeGst;
        const gstAmount = pricingMode === 'inclusive' ? round2(baseBeforeGst - taxableValue) : round2((taxableValue * itemGstRate) / 100);
        const lineTotal = round2(taxableValue + gstAmount);
        const orderStatus = ['Pending', 'Ordered', 'In Production', 'Ready', 'Delivered'].includes(String(item.orderStatus || ''))
          ? String(item.orderStatus)
          : 'Pending';

        totalBaseSum = round2(totalBaseSum + baseBeforeGst);
        totalItemTaxable = round2(totalItemTaxable + taxableValue);
        totalItemGst = round2(totalItemGst + gstAmount);
        totalMakingIncome = round2(totalMakingIncome + makingCharge);

        preparedItems.push({
          ornamentId: templateOrn ? Number(templateOrn.id) : null,
          ornamentCode: templateOrn ? `${templateOrn.ornament_code} (NS)` : `NONSTK-${customSeq}`,
          ornamentName: itemName,
          categoryName,
          hsnCode: String(item.hsnCode || templateOrn?.hsn_code || (metalName === 'Silver' ? '7114' : '7113')),
          metalName,
          purityName,
          huid: item.huid ? String(item.huid).trim().toUpperCase() : (templateOrn?.huid ? String(templateOrn.huid).trim().toUpperCase() : null),
          size: item.size !== undefined ? (String(item.size).trim() || null) : (templateOrn?.size ? String(templateOrn.size).trim() : null),
          grossWeight,
          stoneWeight,
          netWeight,
          quantity,
          lockedRate,
          metalValue,
          makingPerGm,
          makingCharge,
          wastagePercent,
          wastageCharge,
          stoneValue,
          hallmarkCharge,
          otherCharges,
          itemDiscount: itemDisc,
          taxableValue,
          gstRate: itemGstRate,
          gstAmount,
          lineTotal,
          costPrice: 0,
          grossProfit: taxableValue,
          fineWeight: netWeight,
          prevStatus: 'NonStock',
          isNonStock: true,
          itemSourceType: templateOrn ? 'TemplateProduct' : 'CustomNonStock',
          remarks: String(item.remarks || 'Made to Order — Non-Stock Item').trim(),
          orderStatus,
        });
      }
    }

    const invoiceDisc = round2(Number(discountAmount || 0));
    let adjustedTaxable = 0;
    let adjustedGst = 0;
    if (!hasCustomGstRate) {
      const afterDisc = round2(Math.max(0, totalBaseSum - invoiceDisc));
      adjustedTaxable = pricingMode === 'inclusive' ? round2(afterDisc / (1 + defaultGstPercent / 100)) : afterDisc;
      adjustedGst = pricingMode === 'inclusive' ? round2(afterDisc - adjustedTaxable) : round2((adjustedTaxable * defaultGstPercent) / 100);
    } else {
      const ratio = totalBaseSum > 0 ? Math.max(0, (totalBaseSum - invoiceDisc) / totalBaseSum) : 0;
      adjustedTaxable = round2(totalItemTaxable * ratio);
      adjustedGst = round2(totalItemGst * ratio);
    }
    const cgst = isInterstate ? 0 : round2(adjustedGst / 2);
    const sgst = isInterstate ? 0 : round2(adjustedGst - cgst);
    const igst = isInterstate ? adjustedGst : 0;
    const grandTotal = round2(adjustedTaxable + adjustedGst);

    let oldGoldValue = 0;
    let oldGoldId = null;
    let ogResolvedDetails = null;
    if (oldGold && Number(oldGold.grossWeight) > 0) {
      const ogDesc = String(oldGold.itemDescription || oldGold.description || 'Old Gold Exchange').trim() || 'Old Gold Exchange';
      const ogMetalType = String(oldGold.metalType || oldGold.metal_type || 'Gold').trim() || 'Gold';
      const ogGross = round3(Number(oldGold.grossWeight));
      const ogStone = round3(Number(oldGold.stoneWeight ?? oldGold.stoneDeductionWt ?? 0));
      const hasExplicitNet =
        oldGold.netWeight !== undefined && oldGold.netWeight !== '' && oldGold.netWeight !== null && Number.isFinite(Number(oldGold.netWeight));
      const ogNet = round3(hasExplicitNet ? Math.min(ogGross, Math.max(0, Number(oldGold.netWeight))) : Math.max(0, ogGross - ogStone));
      const ogPurityLabel = String(oldGold.purityLabel || '22K').trim() || '22K';
      const ogPurityPct = Number(oldGold.purityPercent || 91.6);
      const ogMeltPct = Number(oldGold.meltingLossPercent ?? 2.0);
      const ogFine = round3(ogNet * (ogPurityPct / 100) * (1 - ogMeltPct / 100));
      const ogRate = Number(oldGold.purchaseRate ?? oldGold.applicableRate ?? default24kOgRate);
      const ogTestingDed = round2(Number(oldGold.testingDeduction ?? oldGold.deductionAmount ?? 0));
      const ogExplicitVal = oldGold.finalExchangeAmount ?? oldGold.finalValue;
      oldGoldValue =
        ogExplicitVal !== undefined && ogExplicitVal !== '' && ogExplicitVal !== null && Number.isFinite(Number(ogExplicitVal)) && Number(ogExplicitVal) >= 0
          ? round2(Number(ogExplicitVal))
          : round2(Math.max(0, ogFine * ogRate - ogTestingDed));

      ogResolvedDetails = {
        description: ogDesc,
        metalType: ogMetalType,
        purityLabel: ogPurityLabel,
        purityPct: ogPurityPct,
        gross: ogGross,
        stone: ogStone,
        net: ogNet,
        meltPct: ogMeltPct,
        testingDed: ogTestingDed,
        fine: ogFine,
        rate: ogRate,
      };

      const allocOg = await allocateSequenceNo(conn, 'OLD_GOLD', 'OGE-2026-', 3, 2);
      const exNo = allocOg.code;
      const ogRes = await execute(
        `INSERT INTO old_gold_exchanges (
           exchange_no, branch_id, customer_id, item_description, metal_type, gross_weight, stone_weight, net_weight,
           purity_label, purity_percent, melting_loss_percent, fine_gold_gm, purchase_rate, deduction_amount, testing_deduction,
           final_value, status, approved_by, notes
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Approved', ?, ?)`,
        [
          exNo,
          bId,
          customer.id,
          ogDesc,
          ogMetalType,
          ogGross,
          ogStone,
          ogNet,
          ogPurityLabel,
          ogPurityPct,
          ogMeltPct,
          ogFine,
          ogRate,
          ogTestingDed,
          ogTestingDed,
          oldGoldValue,
          user?.fullName || 'Staff',
          oldGold.notes ? String(oldGold.notes).trim() : 'Adjusted at POS',
        ],
        conn
      );
      oldGoldId = Number(ogRes.insertId);
      await commitSequenceNo(conn, 'OLD_GOLD', allocOg.nextNumber);
    }

    // Customer Saving Balance Adjustment
    const savingAccounts = await query(
      `SELECT * FROM customer_saving_accounts
       WHERE customer_id = ? AND available_balance > 0
       ORDER BY id ASC FOR UPDATE`,
      [customer.id],
      conn
    );
    const totalAvailableSavings = round2(savingAccounts.reduce((s, a) => s + Number(a.available_balance || 0), 0));
    const maxSavingApplicable = round2(Math.max(0, grandTotal - oldGoldValue));

    const savingAllocations = [];
    if (Array.isArray(savingAdjustments) && savingAdjustments.length > 0) {
      for (const reqAdj of savingAdjustments) {
        const accId = Number(reqAdj?.accountId);
        const amt = round2(Number(reqAdj?.amount || 0));
        if (amt <= 0) continue;
        const acc = savingAccounts.find((a) => Number(a.id) === accId);
        if (!acc) throw new Error(`Saving account ID ${accId} not found or has zero balance`);
        if (amt > Number(acc.available_balance) + 0.01) {
          throw new Error(`Requested saving adjustment ₹${amt} exceeds account ${acc.account_no} balance ₹${acc.available_balance}`);
        }
        savingAllocations.push({ accountId: accId, amount: amt });
      }
    } else if (Number(savingAdjustmentAmount || 0) > 0 || useSavingBalance) {
      const targetSaving = Number(savingAdjustmentAmount || 0) > 0
        ? round2(Number(savingAdjustmentAmount))
        : round2(Math.min(totalAvailableSavings, maxSavingApplicable));

      if (targetSaving > totalAvailableSavings + 0.01) {
        throw new Error(`Saving adjustment ₹${targetSaving} exceeds customer saving balance ₹${totalAvailableSavings}`);
      }
      let remainingNeed = targetSaving;
      for (const acc of savingAccounts) {
        if (remainingNeed <= 0) break;
        const take = round2(Math.min(remainingNeed, Number(acc.available_balance)));
        if (take > 0) {
          savingAllocations.push({ accountId: Number(acc.id), amount: take });
          remainingNeed = round2(remainingNeed - take);
        }
      }
    }

    const savingApplied = round2(savingAllocations.reduce((s, x) => s + x.amount, 0));
    if (savingApplied > maxSavingApplicable + 0.01) {
      throw new Error(`Saving adjustment ₹${savingApplied} exceeds remaining payable after old gold (₹${maxSavingApplicable})`);
    }

    let cashPaid = 0;
    let bankPaid = 0;
    let advanceUsed = 0;

    for (const p of payments) {
      const amt = round2(Number(p.amount || 0));
      if (amt <= 0) continue;
      if (p.mode === 'Cash') cashPaid = round2(cashPaid + amt);
      else if (['UPI', 'Card', 'Bank', 'Bank Transfer', 'NEFT', 'RTGS', 'Cheque'].includes(p.mode)) bankPaid = round2(bankPaid + amt);
      else if (p.mode === 'Advance') advanceUsed = round2(advanceUsed + amt);
    }

    if (advanceUsed > Number(customer.advance_balance) + 0.01) {
      throw new Error(`Advance adjustment ₹${advanceUsed} exceeds customer advance balance ₹${customer.advance_balance}`);
    }

    const totalPaid = round2(cashPaid + bankPaid + advanceUsed + savingApplied + oldGoldValue);
    if (totalPaid > grandTotal + 0.5) {
      throw new Error(`Total payment + adjustments (₹${totalPaid}) exceeds invoice total (₹${grandTotal})`);
    }
    const balanceAmount = round2(Math.max(0, grandTotal - totalPaid));

    const invInfo = await execute(
      `INSERT INTO sales_invoices (
         invoice_no, branch_id, customer_id, quotation_id, invoice_date, salesperson_id, calc_method,
         taxable_amount, discount_amount, cgst_amount, sgst_amount, igst_amount, gst_amount,
         old_gold_adjustment, saving_adjustment, advance_adjustment, round_off, total_amount, paid_amount, balance_amount,
         reprint_count, remarks, status, offline_client_id
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 0, ?, 'Finalized', ?)`,
      [
        invoiceNo,
        bId,
        customer.id,
        quotationId ? Number(quotationId) : null,
        today,
        user?.id || null,
        calcMethod,
        adjustedTaxable,
        invoiceDisc,
        cgst,
        sgst,
        igst,
        adjustedGst,
        oldGoldValue,
        savingApplied,
        advanceUsed,
        grandTotal,
        totalPaid,
        balanceAmount,
        remarks ? String(remarks).trim() : null,
        offlineClientId || null,
      ],
      conn
    );
    const invoiceId = Number(invInfo.insertId);
    await commitSequenceNo(conn, 'SALES_INVOICE', invNum);

    if (oldGoldId) {
      await execute('UPDATE old_gold_exchanges SET invoice_id = ? WHERE id = ?', [invoiceId, oldGoldId], conn);
    }

    const actorName = user?.fullName || 'Staff';
    if (savingAllocations.length > 0) {
      const txnTime = now.toTimeString().slice(0, 8);
      const depMonth = now.getMonth() + 1;
      const depYear = now.getFullYear();
      const savSeqRow = await queryOne('SELECT COALESCE(MAX(id), 0) + 1 AS nxt FROM customer_saving_transactions', [], conn);
      let savSeq = Number(savSeqRow?.nxt || 1);

      for (const alloc of savingAllocations) {
        const acc = await queryOne('SELECT id, available_balance FROM customer_saving_accounts WHERE id = ? FOR UPDATE', [alloc.accountId], conn);
        const balBefore = round2(Number(acc?.available_balance || 0));
        if (balBefore + 0.001 < alloc.amount) {
          throw new Error('Insufficient saving balance during allocation');
        }
        const balAfter = round2(balBefore - alloc.amount);
        let txnNo = `STX-2026-${String(savSeq).padStart(5, '0')}`;
        while (await queryOne('SELECT 1 AS found FROM customer_saving_transactions WHERE txn_no = ?', [txnNo], conn)) {
          savSeq += 1;
          txnNo = `STX-2026-${String(savSeq).padStart(5, '0')}`;
        }
        savSeq += 1;

        const stRes = await execute(
          `INSERT INTO customer_saving_transactions (
             txn_no, receipt_no, account_id, customer_id, branch_id, txn_type, txn_date, txn_time,
             deposit_month, deposit_year, amount, balance_before, balance_after, payment_mode,
             reference_no, invoice_id, remarks, created_by
           ) VALUES (?, ?, ?, ?, ?, 'Adjustment', ?, ?, ?, ?, ?, ?, ?, 'Saving Adjustment', ?, ?, ?, ?)`,
          [
            txnNo, `ADJ-${txnNo}`, alloc.accountId, customer.id, bId, today, txnTime, depMonth, depYear,
            alloc.amount, balBefore, balAfter, invoiceNo, invoiceId, `Adjusted against Invoice ${invoiceNo}`, actorName,
          ],
          conn
        );
        const savingTxnId = Number(stRes.insertId);

        await execute(
          `UPDATE customer_saving_accounts
           SET total_adjusted = ROUND(total_adjusted + ?, 2),
               available_balance = ROUND(available_balance - ?, 2),
               updated_at = NOW()
           WHERE id = ?`,
          [alloc.amount, alloc.amount, alloc.accountId],
          conn
        );

        await execute(
          `INSERT INTO invoice_saving_adjustments (
             invoice_id, saving_account_id, customer_id, saving_txn_id, adjusted_amount, reversed_amount, status, created_by
           ) VALUES (?, ?, ?, ?, ?, 0, 'Applied', ?)`,
          [invoiceId, alloc.accountId, customer.id, savingTxnId, alloc.amount, actorName],
          conn
        );
      }
    }

    const halfGst = isInterstate ? 0 : round2(defaultGstPercent / 2);
    await execute(
      `INSERT INTO invoice_tax_details (invoice_id, hsn_code, taxable_amount, cgst_rate, cgst_amount, sgst_rate, sgst_amount, igst_rate, igst_amount, total_tax)
       VALUES (?, '7113', ?, ?, ?, ?, ?, ?, ?, ?)`,
      [invoiceId, adjustedTaxable, halfGst, cgst, halfGst, sgst, isInterstate ? defaultGstPercent : 0, igst, adjustedGst],
      conn
    );

    if (oldGoldId && ogResolvedDetails) {
      const ogTxnInfo = await execute(
        `INSERT INTO old_gold_transactions (transaction_no, branch_id, customer_id, invoice_id, transaction_date, total_gross_weight, total_net_weight, total_fine_weight, total_valuation, status, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Approved', ?)`,
        [`OGT-${invoiceId}`, bId, customer.id, invoiceId, today, ogResolvedDetails.gross, ogResolvedDetails.net, ogResolvedDetails.fine, oldGoldValue, actorName],
        conn
      );
      const ogTxnId = Number(ogTxnInfo.insertId);
      await execute(
        `INSERT INTO old_gold_items (transaction_id, item_description, metal_type, gross_weight, stone_weight, net_weight, purity_label, purity_percent, melting_loss_percent, fine_gold_gm, rate_per_gm, testing_deduction, final_value)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          ogTxnId,
          ogResolvedDetails.description,
          ogResolvedDetails.metalType,
          ogResolvedDetails.gross,
          ogResolvedDetails.stone,
          ogResolvedDetails.net,
          ogResolvedDetails.purityLabel,
          ogResolvedDetails.purityPct,
          ogResolvedDetails.meltPct,
          ogResolvedDetails.fine,
          ogResolvedDetails.rate,
          ogResolvedDetails.testingDed,
          oldGoldValue,
        ],
        conn
      );
      await execute(
        `INSERT INTO exchange_transactions (exchange_ref, old_gold_txn_id, invoice_id, customer_id, exchange_value, exchange_date, notes)
         VALUES (?, ?, ?, ?, ?, ?, 'Adjusted on POS Sales Invoice')`,
        [`EX-${invoiceId}`, ogTxnId, invoiceId, customer.id, oldGoldValue, today],
        conn
      );
    }

    const mtoSeqRow = await queryOne('SELECT COALESCE(MAX(id), 0) + 1 AS nxt FROM non_stock_orders', [], conn);
    let mtoSeq = Number(mtoSeqRow?.nxt || 1);

    for (const it of preparedItems) {
      const itemRes = await execute(
        `INSERT INTO sales_invoice_items (
           invoice_id, ornament_id, ornament_code, ornament_name, category_name, hsn_code, metal_name, purity_name, huid, size,
           gross_weight, stone_weight, net_weight, quantity, locked_rate_per_gm, metal_value, making_per_gm, making_charge, wastage_percent, wastage_charge,
           stone_value, hallmark_charge, other_charges, discount_amount, taxable_value, gst_rate, gst_amount,
           line_total, cost_price, gross_profit, is_non_stock, item_source_type, remarks, order_status, stock_deducted
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          invoiceId, it.ornamentId, it.ornamentCode, it.ornamentName, it.categoryName, it.hsnCode, it.metalName, it.purityName,
          it.huid, it.size, it.grossWeight, it.stoneWeight, it.netWeight, it.quantity, it.lockedRate, it.metalValue, it.makingPerGm, it.makingCharge,
          it.wastagePercent, it.wastageCharge, it.stoneValue, it.hallmarkCharge, it.otherCharges, it.itemDiscount, it.taxableValue,
          it.gstRate, it.gstAmount, it.lineTotal, it.costPrice, it.grossProfit,
          it.isNonStock ? 1 : 0, it.itemSourceType, it.remarks, it.orderStatus, it.isNonStock ? 0 : 1,
        ],
        conn
      );
      const invoiceItemId = Number(itemRes.insertId);

      if (!it.isNonStock && it.ornamentId) {
        await execute(`UPDATE ornaments SET status = 'Sold', updated_at = NOW() WHERE id = ?`, [it.ornamentId], conn);
        await execute(
          `INSERT INTO ornament_status_history (ornament_id, from_status, to_status, reason, reference_type, reference_id, changed_by)
           VALUES (?, ?, 'Sold', ?, 'SalesInvoice', ?, ?)`,
          [it.ornamentId, it.prevStatus, `Sold on invoice ${invoiceNo}`, invoiceNo, actorName],
          conn
        );

        await execute(
          `INSERT INTO stock_transactions (branch_id, layer_type, item_ref_id, item_name, txn_type, qty_delta, weight_delta, fine_weight_delta, value_delta, reference_type, reference_id, notes, created_by)
           VALUES (?, 'Piece', ?, ?, 'OUT_SALE', -1, ?, ?, ?, 'SalesInvoice', ?, ?, ?)`,
          [bId, it.ornamentId, it.ornamentName, -it.grossWeight, -it.fineWeight, -it.lineTotal, invoiceNo, `Sold to ${customer.full_name}`, actorName],
          conn
        );

        await execute(
          `INSERT INTO ornament_timeline (ornament_id, event_type, title, description, branch_id, reference_type, reference_id, created_by)
           VALUES (?, 'Sold', ?, ?, ?, 'SalesInvoice', ?, ?)`,
          [it.ornamentId, `Sold to ${customer.full_name}`, `Billed on ${invoiceNo} at locked rate ₹${it.lockedRate}/gm`, bId, invoiceNo, actorName],
          conn
        );

        const certNo = `CERT-JF-${invoiceId}-${it.ornamentId}`;
        const certHash = crypto.createHash('sha256').update(`${certNo}:${it.ornamentCode}:${it.huid || ''}`).digest('hex').slice(0, 16);
        await execute(
          `INSERT INTO digital_certificates (certificate_no, ornament_id, invoice_id, customer_id, issued_date, verification_hash, qr_payload, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'Active')`,
          [certNo, it.ornamentId, invoiceId, customer.id, today, certHash, `JF-CERT:${certNo}:HUID:${it.huid || 'NA'}`],
          conn
        );
        await execute(`UPDATE ornaments SET certificate_no = ? WHERE id = ?`, [certNo, it.ornamentId], conn);

        await execute(
          `INSERT INTO customer_jewellery (customer_id, ornament_id, invoice_id, certificate_no, acquired_date, purchase_value, current_estimated_value, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'Owned')`,
          [customer.id, it.ornamentId, invoiceId, certNo, today, it.lineTotal, it.lineTotal],
          conn
        );

        const ornMeta = await queryOne(
          `SELECT o.size, c.name AS category_name, m.name AS metal_name, p.code AS purity_code,
                  (SELECT oi.file_path FROM ornament_images oi WHERE oi.ornament_id = o.id ORDER BY oi.is_primary DESC, oi.sort_order ASC LIMIT 1) AS photo_url
           FROM ornaments o
           LEFT JOIN categories c ON c.id = o.category_id
           LEFT JOIN metals m ON m.id = o.metal_id
           LEFT JOIN purities p ON p.id = o.purity_id
           WHERE o.id = ?`,
          [it.ornamentId],
          conn
        );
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
             purchase_date, purchase_value, ownership_status, source_type, source_ornament_id, notes,
             is_demo, created_by
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'In Customer Vault', 'Showroom Purchase', ?, ?, 0, ?)`,
          [
            vaultCode,
            customer.id,
            it.ornamentName,
            it.categoryName || ornMeta?.category_name || 'Ornament',
            it.metalName || ornMeta?.metal_name || 'Gold',
            it.purityName || ornMeta?.purity_code || '22K',
            it.huid || null,
            it.size || ornMeta?.size || null,
            it.grossWeight,
            it.netWeight,
            it.stoneWeight,
            ornMeta?.photo_url || null,
            invoiceId,
            invoiceNo,
            today,
            it.lineTotal,
            it.ornamentId,
            `Certificate: ${certNo}`,
            actorName,
          ],
          conn
        );
        await execute(
          `INSERT INTO customer_vault_transactions (
             vault_item_id, customer_id, event_type, event_date, reference_no, amount, notes, created_by
           ) VALUES (?, ?, 'Purchase', ?, ?, ?, ?, ?)`,
          [Number(cvIns.insertId), customer.id, today, invoiceNo, it.lineTotal, `Purchased on Invoice ${invoiceNo}`, actorName],
          conn
        );
      } else if (it.isNonStock) {
        let orderNo = `MTO-2026-${String(mtoSeq).padStart(4, '0')}`;
        while (await queryOne('SELECT 1 AS found FROM non_stock_orders WHERE order_no = ?', [orderNo], conn)) {
          mtoSeq += 1;
          orderNo = `MTO-2026-${String(mtoSeq).padStart(4, '0')}`;
        }
        mtoSeq += 1;
        const initHist = JSON.stringify([{ status: it.orderStatus || 'Pending', changedAt: new Date().toISOString(), changedBy: actorName, remarks: it.remarks || 'Created from POS' }]);
        await execute(
          `INSERT INTO non_stock_orders (
             order_no, invoice_id, invoice_item_id, branch_id, customer_id, ornament_id, item_name, category_name, hsn_code,
             metal_name, purity_name, size, gross_weight, stone_weight, net_weight, quantity, rate_per_gm, metal_amount, making_per_gm, making_charge,
             wastage_charge, stone_value, hallmark_charge, other_charges, discount_amount, gst_rate, gst_amount, final_amount, remarks, item_source_type,
             status, stock_deducted, status_history_json, created_by
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
          [
            orderNo, invoiceId, invoiceItemId, bId, customer.id, it.ornamentId, it.ornamentName, it.categoryName || 'Custom / Made to Order', it.hsnCode,
            it.metalName, it.purityName, it.size, it.grossWeight, it.stoneWeight, it.netWeight, it.quantity, it.lockedRate, it.metalValue, it.makingPerGm, it.makingCharge,
            it.wastageCharge, it.stoneValue, it.hallmarkCharge, it.otherCharges, it.itemDiscount, it.gstRate, it.gstAmount, it.lineTotal, it.remarks || 'Made to Order',
            it.itemSourceType, it.orderStatus || 'Pending', initHist, actorName,
          ],
          conn
        );
      }
    }

    const paySeqRow = await queryOne('SELECT COALESCE(MAX(id), 0) AS nxt FROM payments', [], conn);
    let paySeq = Number(paySeqRow?.nxt || 0);
    for (const p of payments) {
      const amt = round2(Number(p.amount || 0));
      if (amt <= 0 || p.mode === 'Credit') continue;
      paySeq += 1;
      const vNo = `RCP-2026-${String(paySeq).padStart(3, '0')}`;
      const pInfo = await execute(
        `INSERT INTO payments (voucher_no, branch_id, party_type, party_id, party_name, reference_type, reference_id, payment_direction, payment_date, payment_mode, amount, reference_no, notes, created_by)
         VALUES (?, ?, 'Customer', ?, ?, 'SalesInvoice', ?, 'In', ?, ?, ?, ?, ?, ?)`,
        [vNo, bId, customer.id, customer.full_name, invoiceId, today, p.mode, amt, p.referenceNo || '', `POS split payment (${p.mode})`, actorName],
        conn
      );
      const paymentId = Number(pInfo.insertId);
      await execute(
        `INSERT INTO payment_allocations (payment_id, reference_type, reference_id, allocated_amount)
         VALUES (?, 'SalesInvoice', ?, ?)`,
        [paymentId, invoiceId, amt],
        conn
      );

      if (p.mode !== 'Advance') {
        const rInfo = await execute(
          `INSERT INTO receipts (receipt_no, branch_id, customer_id, receipt_date, payment_mode, amount, reference_no, notes, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [vNo, bId, customer.id, today, p.mode, amt, p.referenceNo || '', `POS receipt for ${invoiceNo}`, actorName],
          conn
        );
        await execute(
          `INSERT INTO receipt_allocations (receipt_id, invoice_id, allocated_amount) VALUES (?, ?, ?)`,
          [Number(rInfo.insertId), invoiceId, amt],
          conn
        );
      }
    }

    const newLoyalty = Number(customer.loyalty_points || 0) + Math.floor(grandTotal / 500);
    await execute(
      `UPDATE customers
       SET advance_balance = ROUND(advance_balance - ?, 2),
           outstanding_balance = ROUND(outstanding_balance + ?, 2),
           loyalty_points = ?
       WHERE id = ?`,
      [advanceUsed, balanceAmount, newLoyalty, customer.id],
      conn
    );

    if (quotationId) {
      await execute(`UPDATE quotations SET status = 'Converted' WHERE id = ?`, [Number(quotationId)], conn);
    }

    const salesCore = round2(Math.max(0, adjustedTaxable - totalMakingIncome));
    await postJournalEntry(
      {
        voucherNo: `JV-SAL-${invoiceId}`,
        voucherType: 'Sales Invoice',
        branchId: bId,
        entryDate: today,
        narration: `Sales Invoice ${invoiceNo} — ${customer.full_name}`,
        referenceType: 'SalesInvoice',
        referenceId: String(invoiceId),
        createdBy: actorName,
        lines: [
          { accountCode: '1006', debit: grandTotal, partyType: 'Customer', partyId: customer.id },
          { accountCode: '4001', credit: salesCore },
          ...(totalMakingIncome > 0 ? [{ accountCode: '4002', credit: round2(Math.min(totalMakingIncome, adjustedTaxable)) }] : []),
          ...(adjustedGst > 0 ? [{ accountCode: '2003', credit: adjustedGst }] : []),
        ],
      },
      conn
    );

    const totalAdvAndSaving = round2(advanceUsed + savingApplied);
    if (totalPaid > 0) {
      await postJournalEntry(
        {
          voucherNo: `JV-RCP-${invoiceId}`,
          voucherType: 'Receipt',
          branchId: bId,
          entryDate: today,
          narration: `Payment receipt against ${invoiceNo}${savingApplied > 0 ? ` (incl. Saving Adjustment ₹${savingApplied})` : ''}`,
          referenceType: 'SalesInvoice',
          referenceId: String(invoiceId),
          createdBy: actorName,
          lines: [
            ...(cashPaid > 0 ? [{ accountCode: '1001', debit: cashPaid }] : []),
            ...(bankPaid > 0 ? [{ accountCode: '1002', debit: bankPaid }] : []),
            ...(totalAdvAndSaving > 0 ? [{ accountCode: '2002', debit: totalAdvAndSaving, partyType: 'Customer', partyId: customer.id }] : []),
            ...(oldGoldValue > 0 ? [{ accountCode: '1003', debit: oldGoldValue }] : []),
            { accountCode: '1006', credit: totalPaid, partyType: 'Customer', partyId: customer.id },
          ],
        },
        conn
      );
    }

    await logAudit(
      {
        userId: user?.id,
        userName: actorName,
        module: 'Sales',
        action: 'CREATE_INVOICE',
        referenceType: 'SalesInvoice',
        referenceId: invoiceNo,
        newValue: {
          invoiceNo,
          grandTotal,
          totalPaid,
          savingApplied,
          balanceAmount,
          itemCount: preparedItems.length,
          nonStockCount: preparedItems.filter((x) => x.isNonStock).length,
        },
        ipAddress,
      },
      conn
    );

      return { invoiceId };
    });

  await ensureSchemaReadyIfPending().catch(() => {});
  let result;
  try {
    result = await runInvoiceTx();
  } catch (err) {
    if (err?.code === 'ER_NO_SUCH_TABLE' || err?.code === 'ER_BAD_FIELD_ERROR') {
      await ensureSchemaReadyIfPending().catch(() => {});
      await ensureVaultTablesReady();
      result = await runInvoiceTx();
    } else {
      throw err;
    }
  }

  return { invoice: await queryOne('SELECT * FROM sales_invoices WHERE id = ?', [result.invoiceId]) };
}

export async function cancelInvoice(id, { reason, user, ipAddress }) {
  const inv = await queryOne('SELECT * FROM sales_invoices WHERE id = ?', [id]);
  if (!inv) return { notFound: true };
  if (inv.status === 'Cancelled' || inv.status === 'Returned') {
    return { alreadyFinal: true, status: inv.status, alreadyCancelled: inv.status === 'Cancelled' };
  }

  await withTransaction(async (conn) => {
    const actor = user?.fullName || 'Manager';
    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    const txnTime = now.toTimeString().slice(0, 8);

    await execute(
      `UPDATE sales_invoices SET status = 'Cancelled', cancellation_reason = ?, cancelled_by = ? WHERE id = ?`,
      [String(reason), actor, id],
      conn
    );

    const items = await query(
      `SELECT sii.id, sii.ornament_id, sii.ornament_name, sii.gross_weight, COALESCE(o.fine_weight, sii.net_weight) AS fine_weight,
              sii.line_total, sii.is_non_stock, sii.stock_deducted, sii.linked_ornament_id
       FROM sales_invoice_items sii
       LEFT JOIN ornaments o ON o.id = sii.ornament_id
       WHERE sii.invoice_id = ?`,
      [id],
      conn
    );

    for (const it of items) {
      const restoreOrnId = !it.is_non_stock
        ? it.ornament_id
        : Number(it.stock_deducted) === 1 && it.linked_ornament_id
          ? it.linked_ornament_id
          : null;

      if (restoreOrnId) {
        await execute(`UPDATE ornaments SET status = 'Available', updated_at = NOW() WHERE id = ?`, [restoreOrnId], conn);
        await execute(
          `INSERT INTO ornament_status_history (ornament_id, from_status, to_status, reason, reference_type, reference_id, changed_by)
           VALUES (?, 'Sold', 'Available', ?, 'SalesInvoice', ?, ?)`,
          [restoreOrnId, `Invoice cancelled: ${reason}`, inv.invoice_no, actor],
          conn
        );
        await execute(
          `INSERT INTO stock_transactions (branch_id, layer_type, item_ref_id, item_name, txn_type, qty_delta, weight_delta, fine_weight_delta, value_delta, reference_type, reference_id, notes, created_by)
           VALUES (?, 'Piece', ?, ?, 'IN_CANCEL_REVERSAL', 1, ?, ?, ?, 'SalesInvoice', ?, ?, ?)`,
          [inv.branch_id, restoreOrnId, it.ornament_name, it.gross_weight, it.fine_weight, it.line_total, inv.invoice_no, `Cancelled: ${reason}`, actor],
          conn
        );
      }
      if (it.is_non_stock) {
        await execute(`UPDATE sales_invoice_items SET order_status = 'Cancelled' WHERE id = ?`, [it.id], conn);
      }
    }

    await execute(`UPDATE non_stock_orders SET status = 'Cancelled', updated_at = NOW() WHERE invoice_id = ?`, [id], conn);

    const activeSavingAdj = await query(
      `SELECT * FROM invoice_saving_adjustments WHERE invoice_id = ? AND status = 'Applied' FOR UPDATE`,
      [id],
      conn
    );

    let savingRestoredTotal = 0;
    const savSeqRow = await queryOne('SELECT COALESCE(MAX(id), 0) + 1 AS nxt FROM customer_saving_transactions', [], conn);
    let savSeq = Number(savSeqRow?.nxt || 1);

    for (const adj of activeSavingAdj) {
      const adjAmt = round2(Number(adj.adjusted_amount || 0));
      if (adjAmt <= 0) continue;
      const acc = await queryOne('SELECT available_balance FROM customer_saving_accounts WHERE id = ? FOR UPDATE', [adj.saving_account_id], conn);
      const balBefore = round2(Number(acc?.available_balance || 0));
      const balAfter = round2(balBefore + adjAmt);

      let txnNo = `STX-2026-${String(savSeq).padStart(5, '0')}`;
      while (await queryOne('SELECT 1 AS found FROM customer_saving_transactions WHERE txn_no = ?', [txnNo], conn)) {
        savSeq += 1;
        txnNo = `STX-2026-${String(savSeq).padStart(5, '0')}`;
      }
      savSeq += 1;

      await execute(
        `INSERT INTO customer_saving_transactions (
           txn_no, receipt_no, account_id, customer_id, branch_id, txn_type, txn_date, txn_time,
           deposit_month, deposit_year, amount, balance_before, balance_after, payment_mode,
           reference_no, invoice_id, reversed_txn_id, remarks, created_by
         ) VALUES (?, ?, ?, ?, ?, 'Reversal', ?, ?, ?, ?, ?, ?, ?, 'Saving Reversal', ?, ?, ?, ?, ?)`,
        [
          txnNo, `REV-${txnNo}`, adj.saving_account_id, adj.customer_id, inv.branch_id,
          today, txnTime, now.getMonth() + 1, now.getFullYear(),
          adjAmt, balBefore, balAfter, inv.invoice_no, id, adj.saving_txn_id,
          `Invoice ${inv.invoice_no} cancelled — saving balance restored: ${reason}`, actor,
        ],
        conn
      );

      await execute(
        `UPDATE customer_saving_accounts
         SET total_adjusted = GREATEST(0, ROUND(total_adjusted - ?, 2)),
             available_balance = ROUND(available_balance + ?, 2),
             updated_at = NOW()
         WHERE id = ?`,
        [adjAmt, adjAmt, adj.saving_account_id],
        conn
      );

      await execute(
        `UPDATE invoice_saving_adjustments
         SET status = 'Reversed', reversed_amount = ?, reversed_at = NOW()
         WHERE id = ?`,
        [adjAmt, adj.id],
        conn
      );

      savingRestoredTotal = round2(savingRestoredTotal + adjAmt);
    }

    const fullInv = await queryOne('SELECT taxable_amount, gst_amount, paid_amount FROM sales_invoices WHERE id = ?', [id], conn);
    const nonSavingPaid = round2(Math.max(0, Number(fullInv.paid_amount || 0) - savingRestoredTotal));
    await execute(
      `UPDATE customers
       SET outstanding_balance = GREATEST(0, ROUND(outstanding_balance - ?, 2)),
           advance_balance = ROUND(advance_balance + ?, 2)
       WHERE id = ?`,
      [inv.balance_amount, nonSavingPaid, inv.customer_id],
      conn
    );

    await postJournalEntry(
      {
        voucherNo: `JV-CXL-${inv.id}`,
        voucherType: 'Journal',
        branchId: inv.branch_id,
        entryDate: today,
        narration: `Cancellation reversal for ${inv.invoice_no}: ${reason}`,
        referenceType: 'SalesInvoice',
        referenceId: String(inv.id),
        createdBy: actor,
        lines: [
          { accountCode: '4001', debit: Number(fullInv.taxable_amount) },
          ...(Number(fullInv.gst_amount) > 0 ? [{ accountCode: '2003', debit: Number(fullInv.gst_amount) }] : []),
          ...(Number(inv.balance_amount) > 0 ? [{ accountCode: '1006', credit: Number(inv.balance_amount), partyType: 'Customer', partyId: inv.customer_id }] : []),
          ...(Number(fullInv.paid_amount) > 0 ? [{ accountCode: '2002', credit: Number(fullInv.paid_amount), partyType: 'Customer', partyId: inv.customer_id }] : []),
        ],
      },
      conn
    );

    await logAudit(
      {
        userId: user?.id,
        userName: actor,
        module: 'Sales',
        action: 'CANCEL_INVOICE',
        referenceType: 'SalesInvoice',
        referenceId: inv.invoice_no,
        oldValue: { status: inv.status },
        newValue: { status: 'Cancelled', reason, savingRestoredTotal },
        ipAddress,
      },
      conn
    );
  });

  return { invoice: await queryOne('SELECT * FROM sales_invoices WHERE id = ?', [id]) };
}

export async function returnInvoice(id, { reason, user, ipAddress }) {
  const inv = await queryOne('SELECT * FROM sales_invoices WHERE id = ?', [id]);
  if (!inv) return { notFound: true };
  if (inv.status === 'Cancelled' || inv.status === 'Returned') {
    return { alreadyFinal: true, status: inv.status };
  }

  await withTransaction(async (conn) => {
    const actor = user?.fullName || 'Manager';
    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    const txnTime = now.toTimeString().slice(0, 8);

    await execute(
      `UPDATE sales_invoices SET status = 'Returned', cancellation_reason = ?, cancelled_by = ? WHERE id = ?`,
      [String(reason), actor, id],
      conn
    );

    const items = await query(
      `SELECT sii.id, sii.ornament_id, sii.ornament_name, sii.gross_weight, COALESCE(o.fine_weight, sii.net_weight) AS fine_weight,
              sii.line_total, sii.is_non_stock, sii.stock_deducted, sii.linked_ornament_id
       FROM sales_invoice_items sii
       LEFT JOIN ornaments o ON o.id = sii.ornament_id
       WHERE sii.invoice_id = ?`,
      [id],
      conn
    );

    const retNo = `RET-${inv.id}`;
    const retInfo = await execute(
      `INSERT IGNORE INTO sales_returns (return_no, invoice_id, branch_id, customer_id, return_date, return_amount, reason, refund_mode, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'Credit Note', ?)`,
      [retNo, id, inv.branch_id, inv.customer_id, today, inv.total_amount, String(reason), actor],
      conn
    );
    const returnId = retInfo.affectedRows > 0 && retInfo.insertId > 0 ? Number(retInfo.insertId) : 0;

    for (const it of items) {
      const restoreOrnId = !it.is_non_stock
        ? it.ornament_id
        : Number(it.stock_deducted) === 1 && it.linked_ornament_id
          ? it.linked_ornament_id
          : null;

      if (restoreOrnId) {
        await execute(`UPDATE ornaments SET status = 'Available', updated_at = NOW() WHERE id = ?`, [restoreOrnId], conn);
        await execute(
          `INSERT INTO ornament_status_history (ornament_id, from_status, to_status, reason, reference_type, reference_id, changed_by)
           VALUES (?, 'Sold', 'Available', ?, 'SalesReturn', ?, ?)`,
          [restoreOrnId, `Sales Return: ${reason}`, retNo, actor],
          conn
        );
        if (returnId > 0) {
          await execute(
            `INSERT INTO sales_return_items (return_id, ornament_id, ornament_name, net_weight, refund_amount) VALUES (?, ?, ?, ?, ?)`,
            [returnId, restoreOrnId, it.ornament_name, it.gross_weight, it.line_total],
            conn
          );
        }
        await execute(
          `INSERT INTO stock_transactions (branch_id, layer_type, item_ref_id, item_name, txn_type, qty_delta, weight_delta, fine_weight_delta, value_delta, reference_type, reference_id, notes, created_by)
           VALUES (?, 'Piece', ?, ?, 'IN_SALES_RETURN', 1, ?, ?, ?, 'SalesInvoice', ?, ?, ?)`,
          [inv.branch_id, restoreOrnId, it.ornament_name, it.gross_weight, it.fine_weight, it.line_total, inv.invoice_no, `Sales Return: ${reason}`, actor],
          conn
        );
        await execute(
          `INSERT INTO ornament_timeline (ornament_id, event_type, title, description, branch_id, reference_type, reference_id, created_by)
           VALUES (?, 'Return', 'Returned to Showroom Stock', ?, ?, 'SalesInvoice', ?, ?)`,
          [restoreOrnId, `Sales return on ${inv.invoice_no}: ${reason}`, inv.branch_id, inv.invoice_no, actor],
          conn
        );
      }
      if (it.is_non_stock) {
        await execute(`UPDATE sales_invoice_items SET order_status = 'Returned' WHERE id = ?`, [it.id], conn);
      }
    }

    await execute(`UPDATE non_stock_orders SET status = 'Returned', updated_at = NOW() WHERE invoice_id = ?`, [id], conn);

    const activeSavingAdj = await query(
      `SELECT * FROM invoice_saving_adjustments WHERE invoice_id = ? AND status = 'Applied' FOR UPDATE`,
      [id],
      conn
    );

    let savingRestoredTotal = 0;
    const savSeqRow = await queryOne('SELECT COALESCE(MAX(id), 0) + 1 AS nxt FROM customer_saving_transactions', [], conn);
    let savSeq = Number(savSeqRow?.nxt || 1);

    for (const adj of activeSavingAdj) {
      const adjAmt = round2(Number(adj.adjusted_amount || 0));
      if (adjAmt <= 0) continue;
      const acc = await queryOne('SELECT available_balance FROM customer_saving_accounts WHERE id = ? FOR UPDATE', [adj.saving_account_id], conn);
      const balBefore = round2(Number(acc?.available_balance || 0));
      const balAfter = round2(balBefore + adjAmt);

      let txnNo = `STX-2026-${String(savSeq).padStart(5, '0')}`;
      while (await queryOne('SELECT 1 AS found FROM customer_saving_transactions WHERE txn_no = ?', [txnNo], conn)) {
        savSeq += 1;
        txnNo = `STX-2026-${String(savSeq).padStart(5, '0')}`;
      }
      savSeq += 1;

      await execute(
        `INSERT INTO customer_saving_transactions (
           txn_no, receipt_no, account_id, customer_id, branch_id, txn_type, txn_date, txn_time,
           deposit_month, deposit_year, amount, balance_before, balance_after, payment_mode,
           reference_no, invoice_id, reversed_txn_id, remarks, created_by
         ) VALUES (?, ?, ?, ?, ?, 'Reversal', ?, ?, ?, ?, ?, ?, ?, 'Saving Reversal', ?, ?, ?, ?, ?)`,
        [
          txnNo, `REV-${txnNo}`, adj.saving_account_id, adj.customer_id, inv.branch_id,
          today, txnTime, now.getMonth() + 1, now.getFullYear(),
          adjAmt, balBefore, balAfter, inv.invoice_no, id, adj.saving_txn_id,
          `Sales return on ${inv.invoice_no} — saving balance restored: ${reason}`, actor,
        ],
        conn
      );

      await execute(
        `UPDATE customer_saving_accounts
         SET total_adjusted = GREATEST(0, ROUND(total_adjusted - ?, 2)),
             available_balance = ROUND(available_balance + ?, 2),
             updated_at = NOW()
         WHERE id = ?`,
        [adjAmt, adjAmt, adj.saving_account_id],
        conn
      );

      await execute(
        `UPDATE invoice_saving_adjustments
         SET status = 'Reversed', reversed_amount = ?, reversed_at = NOW()
         WHERE id = ?`,
        [adjAmt, adj.id],
        conn
      );

      savingRestoredTotal = round2(savingRestoredTotal + adjAmt);
    }

    const nonSavingPaid = round2(Math.max(0, Number(inv.paid_amount || 0) - savingRestoredTotal));
    await execute(
      `UPDATE customers
       SET outstanding_balance = GREATEST(0, ROUND(outstanding_balance - ?, 2)),
           advance_balance = ROUND(advance_balance + ?, 2)
       WHERE id = ?`,
      [inv.balance_amount, nonSavingPaid, inv.customer_id],
      conn
    );

    await postJournalEntry(
      {
        voucherNo: `JV-RET-${inv.id}`,
        voucherType: 'Journal',
        branchId: inv.branch_id,
        entryDate: today,
        narration: `Sales Return reversal for ${inv.invoice_no}`,
        referenceType: 'SalesInvoice',
        referenceId: String(inv.id),
        createdBy: actor,
        lines: [
          { accountCode: '4001', debit: Number(inv.taxable_amount) },
          ...(Number(inv.gst_amount) > 0 ? [{ accountCode: '2003', debit: Number(inv.gst_amount) }] : []),
          ...(Number(inv.balance_amount) > 0 ? [{ accountCode: '1006', credit: Number(inv.balance_amount), partyType: 'Customer', partyId: inv.customer_id }] : []),
          ...(Number(inv.paid_amount) > 0 ? [{ accountCode: '2002', credit: Number(inv.paid_amount), partyType: 'Customer', partyId: inv.customer_id }] : []),
        ],
      },
      conn
    );

    await logAudit(
      {
        userId: user?.id,
        userName: actor,
        module: 'Sales',
        action: 'SALES_RETURN',
        referenceType: 'SalesInvoice',
        referenceId: inv.invoice_no,
        oldValue: { status: inv.status },
        newValue: { status: 'Returned', reason, savingRestoredTotal },
        ipAddress,
      },
      conn
    );
  });

  return { invoice: await queryOne('SELECT * FROM sales_invoices WHERE id = ?', [id]) };
}

export async function listNonStockOrders(filters = {}) {
  const conds = ['1=1'];
  const params = [];
  if (filters.status) {
    conds.push('nso.status = ?');
    params.push(String(filters.status));
  }
  if (filters.branchId) {
    conds.push('nso.branch_id = ?');
    params.push(Number(filters.branchId));
  }
  if (filters.customerId) {
    conds.push('nso.customer_id = ?');
    params.push(Number(filters.customerId));
  }
  if (filters.search) {
    const q = `%${String(filters.search).trim()}%`;
    conds.push('(nso.order_no LIKE ? OR nso.item_name LIKE ? OR si.invoice_no LIKE ? OR c.full_name LIKE ?)');
    params.push(q, q, q, q);
  }
  return query(
    `SELECT nso.*,
            COALESCE(NULLIF(nso.gst_rate, 0), sii.gst_rate, 3) AS gst_rate,
            sii.taxable_value, sii.ornament_code,
            COALESCE(sii.line_total, nso.final_amount) AS line_total,
            si.invoice_no, si.invoice_date, si.status AS invoice_status,
            c.full_name AS customer_name, c.mobile AS customer_mobile,
            b.name AS branch_name,
            lo.ornament_code AS linked_ornament_code, lo.name AS linked_ornament_name, lo.status AS linked_ornament_status
     FROM non_stock_orders nso
     JOIN sales_invoices si ON si.id = nso.invoice_id
     JOIN customers c ON c.id = nso.customer_id
     JOIN branches b ON b.id = nso.branch_id
     LEFT JOIN sales_invoice_items sii ON sii.id = nso.invoice_item_id
     LEFT JOIN ornaments lo ON lo.id = nso.linked_ornament_id
     WHERE ${conds.join(' AND ')}
     ORDER BY nso.id DESC`,
    params
  );
}

export async function updateNonStockOrderStatus(id, { status, remarks }, user, ipAddress) {
  const order = await queryOne('SELECT * FROM non_stock_orders WHERE id = ?', [id]);
  if (!order) return null;

  let hist = [];
  try {
    hist = order.status_history_json ? JSON.parse(order.status_history_json) : [];
  } catch {
    hist = [];
  }
  const actor = user?.fullName || 'Staff';
  hist.push({ status, changedAt: new Date().toISOString(), changedBy: actor, remarks: remarks || '' });

  await withTransaction(async (conn) => {
    await execute(
      `UPDATE non_stock_orders SET status = ?, status_history_json = ?, updated_at = NOW() WHERE id = ?`,
      [status, JSON.stringify(hist), id],
      conn
    );
    await execute(`UPDATE sales_invoice_items SET order_status = ? WHERE id = ?`, [status, order.invoice_item_id], conn);
    await logAudit(
      {
        userId: user?.id,
        userName: actor,
        module: 'NonStockOrders',
        action: 'UPDATE_ORDER_STATUS',
        referenceType: 'NonStockOrder',
        referenceId: order.order_no,
        oldValue: { status: order.status },
        newValue: { status, remarks },
        ipAddress,
      },
      conn
    );
  });

  return queryOne('SELECT * FROM non_stock_orders WHERE id = ?', [id]);
}

export async function linkNonStockOrderStock(id, ornamentId, user, ipAddress) {
  return withTransaction(async (conn) => {
    const order = await queryOne(
      `SELECT nso.*, si.invoice_no, c.full_name AS customer_name
       FROM non_stock_orders nso
       JOIN sales_invoices si ON si.id = nso.invoice_id
       JOIN customers c ON c.id = nso.customer_id
       WHERE nso.id = ? FOR UPDATE`,
      [id],
      conn
    );
    if (!order) return { notFound: true };
    if (Number(order.stock_deducted) === 1 || order.linked_ornament_id) {
      throw new Error('Stock has already been linked and deducted for this non-stock order (duplicate deduction prevented)');
    }
    if (order.status === 'Cancelled' || order.status === 'Returned') {
      throw new Error(`Cannot link stock to a ${order.status} order`);
    }

    const orn = await queryOne('SELECT * FROM ornaments WHERE id = ? FOR UPDATE', [Number(ornamentId)], conn);
    if (!orn) throw new Error(`Ornament ID ${ornamentId} not found`);
    if (orn.status !== 'Available') {
      throw new Error(`Ornament ${orn.ornament_code} is "${orn.status}" and cannot be linked`);
    }

    const actor = user?.fullName || 'Staff';
    const nextStatus = ['Pending', 'Ordered', 'In Production'].includes(order.status) ? 'Ready' : order.status;

    await execute(`UPDATE ornaments SET status = 'Sold', updated_at = NOW() WHERE id = ?`, [orn.id], conn);
    await execute(
      `INSERT INTO ornament_status_history (ornament_id, from_status, to_status, reason, reference_type, reference_id, changed_by)
       VALUES (?, 'Available', 'Sold', ?, 'NonStockOrder', ?, ?)`,
      [orn.id, `Linked to non-stock order ${order.order_no} (${order.invoice_no})`, order.order_no, actor],
      conn
    );
    await execute(
      `INSERT INTO stock_transactions (branch_id, layer_type, item_ref_id, item_name, txn_type, qty_delta, weight_delta, fine_weight_delta, value_delta, reference_type, reference_id, notes, created_by)
       VALUES (?, 'Piece', ?, ?, 'OUT_SALE', -1, ?, ?, ?, 'SalesInvoice', ?, ?, ?)`,
      [
        order.branch_id,
        orn.id,
        orn.name,
        -Number(orn.gross_weight),
        -Number(orn.fine_weight),
        -Number(order.final_amount),
        order.invoice_no,
        `Received stock linked to Non-Stock Order ${order.order_no} for ${order.customer_name}`,
        actor,
      ],
      conn
    );
    await execute(
      `UPDATE non_stock_orders SET linked_ornament_id = ?, stock_deducted = 1, linked_at = NOW(), status = ?, updated_at = NOW() WHERE id = ?`,
      [orn.id, nextStatus, order.id],
      conn
    );
    await execute(
      `UPDATE sales_invoice_items SET linked_ornament_id = ?, stock_deducted = 1, stock_linked_at = NOW(), order_status = ? WHERE id = ?`,
      [orn.id, nextStatus, order.invoice_item_id],
      conn
    );
    await logAudit(
      {
        userId: user?.id,
        userName: actor,
        module: 'NonStockOrders',
        action: 'LINK_RECEIVED_STOCK',
        referenceType: 'NonStockOrder',
        referenceId: order.order_no,
        newValue: { linkedOrnamentId: orn.id, ornamentCode: orn.ornament_code, status: nextStatus },
        ipAddress,
      },
      conn
    );

    const updated = await queryOne('SELECT * FROM non_stock_orders WHERE id = ?', [order.id], conn);
    return { order: updated };
  });
}

export async function listQuotations() {
  const rows = await query(
    `SELECT q.*, c.full_name AS customer_name, c.mobile AS customer_mobile, b.name AS branch_name
     FROM quotations q
     JOIN customers c ON c.id = q.customer_id
     JOIN branches b ON b.id = q.branch_id
     ORDER BY q.id DESC`
  );
  return Promise.all(
    rows.map(async (q) => ({
      ...q,
      items: await query('SELECT * FROM quotation_items WHERE quotation_id = ?', [q.id]),
    }))
  );
}

export async function updateQuotationStatus(id, status, user) {
  const existing = await queryOne('SELECT * FROM quotations WHERE id = ?', [id]);
  if (!existing) return null;
  await execute('UPDATE quotations SET status = ? WHERE id = ?', [status, id]);
  await logAudit({
    userId: user?.id,
    userName: user?.fullName || 'Staff',
    module: 'Quotations',
    action: 'UPDATE_STATUS',
    referenceType: 'Quotation',
    referenceId: existing.quotation_no,
    oldValue: { status: existing.status },
    newValue: { status },
  });
  return queryOne('SELECT * FROM quotations WHERE id = ?', [id]);
}

export async function createQuotation({ customerId, branchId, ornamentId, items, calcMethod = 'METHOD_A', validUntil, notes }, user) {
  const normalizedInputs = Array.isArray(items) && items.length > 0
    ? items
    : ornamentId
      ? [{ ornamentId }]
      : [];

  if (normalizedInputs.length === 0) return null;

  const preparedItems = [];
  for (const rawItem of normalizedInputs) {
    const isCustom = Boolean(rawItem?.isNonStock) || !rawItem?.ornamentId;
    if (!isCustom && rawItem?.ornamentId) {
      const orn = await queryOne(
        `SELECT o.*, m.name AS metal_name, p.code AS purity_code
         FROM ornaments o
         JOIN metals m ON m.id = o.metal_id
         JOIN purities p ON p.id = o.purity_id
         WHERE o.id = ?`,
        [Number(rawItem.ornamentId)]
      );
      if (!orn) return null;
      const rate = Number(rawItem.lockedRate ?? rawItem.ratePerGram ?? orn.metal_rate ?? 0);
      const grossWt = round3(Number(rawItem.grossWeight ?? orn.gross_weight ?? 0));
      const stoneWt = round3(Number(rawItem.stoneWeight ?? orn.stone_weight ?? 0));
      const netWt = round3(Number(rawItem.netWeight ?? orn.net_weight ?? Math.max(0, grossWt - stoneWt)));
      const metalVal = round2(netWt * rate);
      const explicitMakingPerGm =
        rawItem.makingPerGm !== undefined && rawItem.makingPerGm !== null && rawItem.makingPerGm !== ''
          ? round2(Number(rawItem.makingPerGm))
          : null;
      const makingPerGm = round2(explicitMakingPerGm ?? Number(orn.making_per_gm ?? 0));
      const hasExplicitMaking =
        rawItem.makingCharge !== undefined && rawItem.makingCharge !== null && rawItem.makingCharge !== '';
      const makingCharge = hasExplicitMaking
        ? round2(Number(rawItem.makingCharge))
        : explicitMakingPerGm !== null
          ? round2(netWt * explicitMakingPerGm)
          : round2(Number(orn.making_cost ?? 0) || round2(netWt * makingPerGm));
      const wastageCharge = round2(
        rawItem.wastageCharge !== undefined
          ? Number(rawItem.wastageCharge)
          : (metalVal * Number(orn.wastage_percent ?? 2)) / 100
      );
      const stoneValue = round2(Number(rawItem.stoneValue ?? orn.stone_cost ?? 0));
      const otherCharges = round2(Number(rawItem.hallmarkCharge ?? 45) + Number(rawItem.otherCharges ?? 0));
      const lineTotal = round2(metalVal + makingCharge + wastageCharge + stoneValue + otherCharges);

      preparedItems.push({
        ornamentId: orn.id,
        description: String(rawItem.itemName || orn.name),
        metalName: String(rawItem.metalName || orn.metal_name || 'Gold'),
        purityName: String(rawItem.purityCode || orn.purity_code || '22K'),
        size: rawItem.size !== undefined ? (String(rawItem.size).trim() || null) : (orn.size ? String(orn.size).trim() : null),
        grossWeight: grossWt,
        netWeight: netWt,
        stoneWeight: stoneWt,
        lockedRate: rate,
        makingPerGm,
        makingCharge,
        wastageCharge,
        stoneValue,
        otherCharges,
        lineTotal,
      });
    } else {
      const itemName = String(rawItem?.itemName || rawItem?.description || '').trim();
      if (!itemName) {
        throw new Error('Custom quotation items require an item name');
      }
      const grossWt = round3(Number(rawItem?.grossWeight ?? rawItem?.netWeight ?? 0));
      const stoneWt = round3(Number(rawItem?.stoneWeight ?? 0));
      const netWt = round3(Number(rawItem?.netWeight ?? Math.max(0, grossWt - stoneWt)));
      if (netWt <= 0 && grossWt <= 0) {
        throw new Error(`Custom item "${itemName}" requires weight greater than 0`);
      }
      const metalName = String(rawItem?.metalName || 'Gold');
      const purityCode = String(rawItem?.purityCode || (metalName.toLowerCase() === 'silver' ? '925S' : '22K'));
      const rate = Number(rawItem?.lockedRate ?? rawItem?.ratePerGram ?? 0);
      const metalVal = round2(netWt * rate);
      const makingPerGm = round2(Number(rawItem?.makingPerGm ?? 0));
      const hasExplicitMaking =
        rawItem?.makingCharge !== undefined && rawItem?.makingCharge !== null && rawItem?.makingCharge !== '';
      const makingCharge = hasExplicitMaking ? round2(Number(rawItem.makingCharge)) : round2(netWt * makingPerGm);
      const wastageCharge = round2(
        rawItem?.wastageCharge !== undefined
          ? Number(rawItem.wastageCharge)
          : (metalVal * Number(rawItem?.wastagePercent ?? 0)) / 100
      );
      const stoneValue = round2(Number(rawItem?.stoneValue ?? 0));
      const otherCharges = round2(Number(rawItem?.hallmarkCharge ?? 0) + Number(rawItem?.otherCharges ?? 0));
      const discount = round2(Number(rawItem?.discountAmount ?? 0));
      const lineTotal = round2(
        rawItem?.lineTotal !== undefined
          ? Number(rawItem.lineTotal)
          : Math.max(0, metalVal + makingCharge + wastageCharge + stoneValue + otherCharges - discount)
      );

      preparedItems.push({
        ornamentId: null,
        description: `${itemName} [Made-to-Order]`,
        metalName,
        purityName: purityCode,
        size: rawItem?.size ? String(rawItem.size).trim() : null,
        grossWeight: grossWt,
        netWeight: netWt,
        stoneWeight: stoneWt,
        lockedRate: rate,
        makingPerGm,
        makingCharge,
        wastageCharge,
        stoneValue,
        otherCharges,
        lineTotal,
      });
    }
  }

  const subtotal = round2(preparedItems.reduce((s, it) => s + Number(it.lineTotal || 0), 0));
  const gstAmount = round2(subtotal * 0.03);
  const totalAmount = round2(subtotal + gstAmount);
  const today = new Date().toISOString().slice(0, 10);
  const valid = validUntil || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);

  const runQuotationTx = () =>
    withTransaction(async (conn) => {
      const allocQ = await allocateSequenceNo(conn, 'QUOTATION', 'QTN-2026-', 3, 102);
      const qNo = allocQ.code;
      const info = await execute(
        `INSERT INTO quotations (quotation_no, branch_id, customer_id, quotation_date, valid_until, calc_method, subtotal, gst_amount, total_amount, status, notes, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Open', ?, ?)`,
        [qNo, Number(branchId || user?.branchId || 1), Number(customerId), today, valid, String(calcMethod || 'METHOD_A'), subtotal, gstAmount, totalAmount, notes || '', user?.fullName || 'Staff'],
        conn
      );
      await commitSequenceNo(conn, 'QUOTATION', allocQ.nextNumber);
      const newQId = Number(info.insertId);
      for (const item of preparedItems) {
        await execute(
          `INSERT INTO quotation_items (quotation_id, ornament_id, description, metal_name, purity_name, size, gross_weight, net_weight, stone_weight, locked_rate, making_per_gm, making_charge, wastage_charge, stone_value, other_charges, line_total)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            newQId,
            item.ornamentId,
            item.description,
            item.metalName,
            item.purityName,
            item.size || null,
            item.grossWeight,
            item.netWeight,
            item.stoneWeight,
            item.lockedRate,
            item.makingPerGm,
            item.makingCharge,
            item.wastageCharge,
            item.stoneValue,
            item.otherCharges,
            item.lineTotal,
          ],
          conn
        );
      }
      return newQId;
    });

  await ensureSchemaReadyIfPending().catch(() => {});
  let qId;
  try {
    qId = await runQuotationTx();
  } catch (err) {
    if (err?.code === 'ER_NO_SUCH_TABLE' || err?.code === 'ER_BAD_FIELD_ERROR') {
      await ensureSchemaReadyIfPending().catch(() => {});
      await ensureVaultTablesReady();
      qId = await runQuotationTx();
    } else {
      throw err;
    }
  }

  const quotation = await queryOne('SELECT * FROM quotations WHERE id = ?', [qId]);
  const savedItems = await query('SELECT * FROM quotation_items WHERE quotation_id = ?', [qId]);
  return { ...quotation, items: savedItems };
}

export async function listOldGold() {
  return query(
    `SELECT oge.*, c.full_name AS customer_name, c.mobile AS customer_mobile, b.name AS branch_name
     FROM old_gold_exchanges oge
     JOIN customers c ON c.id = oge.customer_id
     JOIN branches b ON b.id = oge.branch_id
     ORDER BY oge.id DESC`
  );
}

export async function createOldGold(payload, user) {
  const defaultOgRate = 0;
  const {
    customerId,
    branchId,
    itemDescription,
    metalType = 'Gold',
    grossWeight,
    stoneWeight = 0,
    netWeight,
    purityLabel = '22K',
    purityPercent = 91.6,
    meltingLossPercent = 2.0,
    purchaseRate = defaultOgRate,
    applicableRate,
    deductionAmount = 0,
    testingDeduction,
    finalValue: explicitFinalValue,
    finalExchangeAmount,
    notes,
  } = payload;

  const resolvedMetalType = String(metalType || 'Gold').trim() || 'Gold';
  const gw = round3(Number(grossWeight));
  const sw = round3(Number(stoneWeight || 0));
  const hasExplicitNet = netWeight !== undefined && netWeight !== '' && netWeight !== null && Number.isFinite(Number(netWeight));
  const nw = round3(hasExplicitNet ? Math.min(gw, Math.max(0, Number(netWeight))) : Math.max(0, gw - sw));
  if (!Number.isFinite(gw) || gw <= 0 || !Number.isFinite(sw) || sw < 0 || nw <= 0) {
    throw new Error('Invalid gross, stone, or net weight');
  }
  const rate = Number(applicableRate ?? purchaseRate ?? defaultOgRate);
  const testingDed = round2(Number(testingDeduction ?? deductionAmount ?? 0));
  const fine = round3(nw * (Number(purityPercent) / 100) * (1 - Number(meltingLossPercent) / 100));
  const overrideFinal = finalExchangeAmount ?? explicitFinalValue;
  const finalValue =
    overrideFinal !== undefined && overrideFinal !== '' && overrideFinal !== null && Number.isFinite(Number(overrideFinal)) && Number(overrideFinal) >= 0
      ? round2(Number(overrideFinal))
      : round2(Math.max(0, fine * rate - testingDed));
  const bId = Number(branchId || user?.branchId || 1);
  const today = new Date().toISOString().slice(0, 10);

  const exId = await withTransaction(async (conn) => {
    const cust = await queryOne('SELECT id, full_name, metal_balance_gm FROM customers WHERE id = ? FOR UPDATE', [Number(customerId)], conn);
    if (!cust) throw new Error('Customer not found');

    const allocOg = await allocateSequenceNo(conn, 'OLD_GOLD', 'OGE-2026-', 3, 2);
    const exNo = allocOg.code;

    const info = await execute(
      `INSERT INTO old_gold_exchanges (exchange_no, branch_id, customer_id, item_description, metal_type, gross_weight, stone_weight, net_weight, purity_label, purity_percent, melting_loss_percent, fine_gold_gm, purchase_rate, deduction_amount, testing_deduction, final_value, status, approved_by, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Approved', ?, ?)`,
      [exNo, bId, cust.id, itemDescription, resolvedMetalType, gw, sw, nw, purityLabel, Number(purityPercent), Number(meltingLossPercent), fine, rate, testingDed, testingDed, finalValue, user?.fullName || 'Staff', notes || ''],
      conn
    );
    await commitSequenceNo(conn, 'OLD_GOLD', allocOg.nextNumber);

    const ogTxnInfo = await execute(
      `INSERT INTO old_gold_transactions (transaction_no, branch_id, customer_id, transaction_date, total_gross_weight, total_net_weight, total_fine_weight, total_valuation, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Approved', ?)`,
      [exNo, bId, cust.id, today, gw, nw, fine, finalValue, user?.fullName || 'Staff'],
      conn
    );
    await execute(
      `INSERT INTO old_gold_items (transaction_id, item_description, metal_type, gross_weight, stone_weight, net_weight, purity_label, purity_percent, melting_loss_percent, fine_gold_gm, rate_per_gm, testing_deduction, final_value)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [Number(ogTxnInfo.insertId), itemDescription, resolvedMetalType, gw, sw, nw, purityLabel, Number(purityPercent), Number(meltingLossPercent), fine, rate, testingDed, finalValue],
      conn
    );

    await execute(`UPDATE customers SET advance_balance = ROUND(advance_balance + ?, 2) WHERE id = ?`, [finalValue, cust.id], conn);

    const existingMi = await queryOne('SELECT id FROM metal_inventory WHERE branch_id = ? AND metal_id = 1 AND purity_id = 1', [bId], conn);
    if (existingMi) {
      await execute(`UPDATE metal_inventory SET gross_weight = ROUND(gross_weight + ?, 3), fine_weight = ROUND(fine_weight + ?, 3), updated_at = NOW() WHERE id = ?`, [nw, fine, existingMi.id], conn);
    } else {
      await execute('INSERT INTO metal_inventory (branch_id, metal_id, purity_id, gross_weight, fine_weight, avg_cost_per_gm) VALUES (?, 1, 1, ?, ?, ?)', [bId, nw, fine, Number(purchaseRate)], conn);
    }

    await execute(
      `INSERT INTO metal_ledger (entity_type, entity_id, entity_name, branch_id, metal_id, purity_id, txn_date, particular, gross_weight, fine_weight_in, fine_weight_out, fine_balance, reference_type, reference_id)
       VALUES ('Customer', ?, ?, ?, 1, 2, ?, ?, ?, ?, 0, ?, 'OldGoldExchange', ?)`,
      [cust.id, cust.full_name, bId, today, `Old Gold Exchange: ${itemDescription}`, gw, fine, round3(Number(cust.metal_balance_gm)), exNo],
      conn
    );

    if (finalValue > 0) {
      await postJournalEntry(
        {
          voucherNo: `JV-OGE-${info.insertId}`,
          voucherType: 'Journal',
          branchId: bId,
          entryDate: today,
          narration: `Old Gold Exchange ${exNo} from ${cust.full_name}`,
          referenceType: 'OldGoldExchange',
          referenceId: String(info.insertId),
          createdBy: user?.fullName || 'Staff',
          lines: [
            { accountCode: '1003', debit: finalValue },
            { accountCode: '2002', credit: finalValue, partyType: 'Customer', partyId: cust.id },
          ],
        },
        conn
      );
    }

    return Number(info.insertId);
  });

  return queryOne('SELECT * FROM old_gold_exchanges WHERE id = ?', [exId]);
}

export async function listPayments() {
  return query(
    `SELECT p.*, b.name AS branch_name
     FROM payments p
     JOIN branches b ON b.id = p.branch_id
     ORDER BY p.id DESC`
  );
}

export async function recordPayment(payload, user) {
  const { partyType = 'Customer', partyId, invoiceId, paymentDirection = 'In', paymentMode = 'UPI', amount, referenceNo, notes, branchId } = payload;
  const amt = round2(Number(amount));
  const bId = Number(branchId || user?.branchId || 1);
  const today = new Date().toISOString().slice(0, 10);

  const payId = await withTransaction(async (conn) => {
    let partyName = 'Party';
    if (partyType === 'Customer') {
      const c = await queryOne('SELECT full_name FROM customers WHERE id = ? FOR UPDATE', [Number(partyId)], conn);
      if (!c) throw new Error('Customer not found');
      partyName = c.full_name;
      if (invoiceId) {
        const inv = await queryOne(
          'SELECT id, customer_id, paid_amount, balance_amount, total_amount, status FROM sales_invoices WHERE id = ? FOR UPDATE',
          [Number(invoiceId)],
          conn
        );
        if (!inv) throw new Error('Referenced invoice not found');
        if (Number(inv.customer_id) !== Number(partyId)) throw new Error('Invoice does not belong to selected customer');
        if (inv.status === 'Cancelled') throw new Error('Cannot record payment against a cancelled invoice');
        if (amt > Number(inv.balance_amount) + 0.01) {
          throw new Error(`Payment ₹${amt} exceeds invoice remaining balance ₹${inv.balance_amount}`);
        }
        const apply = round2(Math.min(amt, Number(inv.balance_amount)));
        await execute(
          'UPDATE sales_invoices SET paid_amount = ROUND(paid_amount + ?, 2), balance_amount = GREATEST(0, ROUND(balance_amount - ?, 2)) WHERE id = ?',
          [apply, apply, inv.id],
          conn
        );
      }
      await execute('UPDATE customers SET outstanding_balance = GREATEST(0, ROUND(outstanding_balance - ?, 2)) WHERE id = ?', [amt, Number(partyId)], conn);
    } else if (partyType === 'Supplier') {
      const s = await queryOne('SELECT name FROM suppliers WHERE id = ? FOR UPDATE', [Number(partyId)], conn);
      if (!s) throw new Error('Supplier not found');
      partyName = s.name;
      await execute('UPDATE suppliers SET payable_balance = GREATEST(0, ROUND(payable_balance - ?, 2)) WHERE id = ?', [amt, Number(partyId)], conn);
    }

    const seqRow = await queryOne('SELECT COALESCE(MAX(id), 0) + 1 AS nxt FROM payments', [], conn);
    const vNo = `${paymentDirection === 'In' ? 'RCP' : 'PAY'}-2026-${String(Number(seqRow?.nxt || 1)).padStart(3, '0')}`;
    const info = await execute(
      `INSERT INTO payments (voucher_no, branch_id, party_type, party_id, party_name, reference_type, reference_id, payment_direction, payment_date, payment_mode, amount, reference_no, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        vNo,
        bId,
        partyType,
        Number(partyId),
        partyName,
        invoiceId ? 'SalesInvoice' : null,
        invoiceId ? Number(invoiceId) : null,
        paymentDirection,
        today,
        paymentMode,
        amt,
        referenceNo || '',
        notes || '',
        user?.fullName || 'Staff',
      ],
      conn
    );
    const newPayId = Number(info.insertId);

    if (invoiceId) {
      await execute(
        `INSERT INTO payment_allocations (payment_id, reference_type, reference_id, allocated_amount) VALUES (?, 'SalesInvoice', ?, ?)`,
        [newPayId, Number(invoiceId), amt],
        conn
      );
    }
    if (paymentDirection === 'In' && partyType === 'Customer') {
      const rInfo = await execute(
        `INSERT INTO receipts (receipt_no, branch_id, customer_id, receipt_date, payment_mode, amount, reference_no, notes, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [vNo, bId, Number(partyId), today, paymentMode, amt, referenceNo || '', notes || '', user?.fullName || 'Staff'],
        conn
      );
      if (invoiceId) {
        await execute(
          `INSERT INTO receipt_allocations (receipt_id, invoice_id, allocated_amount) VALUES (?, ?, ?)`,
          [Number(rInfo.insertId), Number(invoiceId), amt],
          conn
        );
      }
    }

    const cashOrBankAcc = paymentMode === 'Cash' ? '1001' : '1002';
    if (paymentDirection === 'In' && partyType === 'Customer') {
      await postJournalEntry(
        {
          voucherNo: `JV-${vNo}`,
          voucherType: 'Receipt',
          branchId: bId,
          entryDate: today,
          narration: `Customer receipt ${vNo} from ${partyName}`,
          referenceType: 'Payment',
          referenceId: String(newPayId),
          createdBy: user?.fullName || 'Staff',
          lines: [
            { accountCode: cashOrBankAcc, debit: amt },
            { accountCode: '1006', credit: amt, partyType: 'Customer', partyId: Number(partyId) },
          ],
        },
        conn
      );
    } else if (paymentDirection === 'Out' && partyType === 'Supplier') {
      await postJournalEntry(
        {
          voucherNo: `JV-${vNo}`,
          voucherType: 'Payment',
          branchId: bId,
          entryDate: today,
          narration: `Supplier payment ${vNo} to ${partyName}`,
          referenceType: 'Payment',
          referenceId: String(newPayId),
          createdBy: user?.fullName || 'Staff',
          lines: [
            { accountCode: '2001', debit: amt, partyType: 'Supplier', partyId: Number(partyId) },
            { accountCode: cashOrBankAcc, credit: amt },
          ],
        },
        conn
      );
    }

    return newPayId;
  });

  return queryOne('SELECT * FROM payments WHERE id = ?', [payId]);
}
