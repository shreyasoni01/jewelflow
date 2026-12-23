import * as SalesModel from '../models/salesModel.js';
import { clampPagination, optionalPositiveInt } from '../middleware/validate.js';
import { round2 } from '../utils/math.js';

export async function listInvoices(req, res) {
  const { page, limit, offset } = clampPagination(req.query.limit || 20, req.query.page || 1, 20, 100);
  const result = await SalesModel.listInvoices({
    page,
    limit,
    offset,
    filters: {
      search: req.query.search,
      branchId: optionalPositiveInt(req.query.branchId),
      status: req.query.status,
      dateFrom: req.query.dateFrom,
      dateTo: req.query.dateTo,
    },
  });
  res.json(result);
}

export async function getInvoice(req, res) {
  const id = Number(req.params.id);
  const detail = await SalesModel.getInvoiceDetail(id);
  if (!detail) {
    res.status(404).json({ error: 'Invoice not found' });
    return;
  }
  res.json(detail);
}

export async function createInvoice(req, res) {
  const { customerId, items = [], discountAmount = 0, offlineClientId, savingAdjustmentAmount = 0 } = req.body || {};

  if (!customerId || !Array.isArray(items) || items.length === 0) {
    res.status(400).json({ error: 'Customer and at least one jewellery item are required' });
    return;
  }

  if (offlineClientId) {
    const existingOffline = await SalesModel.findInvoiceByOfflineClientId(offlineClientId);
    if (existingOffline) {
      res.json({ ...existingOffline, invoice: existingOffline, deduplicated: true });
      return;
    }
  }

  const invoiceDiscCheck = Number(discountAmount || 0);
  if (!Number.isFinite(invoiceDiscCheck) || invoiceDiscCheck < 0) {
    res.status(400).json({ error: 'Invoice discount must be a non-negative number' });
    return;
  }
  const reqSavingAmtCheck = Number(savingAdjustmentAmount || 0);
  if (!Number.isFinite(reqSavingAmtCheck) || reqSavingAmtCheck < 0) {
    res.status(400).json({ error: 'Saving adjustment amount must be non-negative' });
    return;
  }

  const seenOrnIds = new Set();
  for (const it of items) {
    const isNonStock = Boolean(it?.isNonStock);
    if (!isNonStock) {
      const oid = Number(it?.ornamentId);
      if (!Number.isInteger(oid) || oid <= 0) {
        res.status(400).json({ error: 'Each stocked cart item must reference a valid ornamentId' });
        return;
      }
      if (seenOrnIds.has(oid)) {
        res.status(400).json({ error: `Duplicate ornament ID ${oid} in invoice cart` });
        return;
      }
      seenOrnIds.add(oid);
    } else {
      const itemName = String(it?.itemName || it?.ornamentName || '').trim();
      const hasTemplate = Number.isInteger(Number(it?.ornamentId)) && Number(it?.ornamentId) > 0;
      if (!itemName && !hasTemplate) {
        res.status(400).json({ error: 'Custom / Non-stock items must specify an item name or template ornament' });
        return;
      }
      const qty = Number(it?.quantity ?? 1);
      const netW = Number(it?.netWeight ?? 0);
      const grossW = Number(it?.grossWeight ?? netW);
      if (!Number.isFinite(qty) || qty < 1) {
        res.status(400).json({ error: 'Non-stock item quantity must be at least 1' });
        return;
      }
      if (!Number.isFinite(grossW) || grossW < 0 || !Number.isFinite(netW) || netW < 0 || (!hasTemplate && netW <= 0 && grossW <= 0)) {
        res.status(400).json({ error: 'Non-stock items require positive weight' });
        return;
      }
    }
    if (it.grossWeight !== undefined && it.grossWeight !== '' && (!Number.isFinite(Number(it.grossWeight)) || Number(it.grossWeight) <= 0)) {
      res.status(400).json({ error: 'Item gross weight must be a positive number' });
      return;
    }
    if (it.netWeight !== undefined && it.netWeight !== '' && (!Number.isFinite(Number(it.netWeight)) || Number(it.netWeight) <= 0)) {
      res.status(400).json({ error: 'Item net weight must be a positive number' });
      return;
    }
    for (const numField of [it.lockedRate, it.metalValue, it.rateRs, it.makingPerGm, it.makingCharge, it.wastageCharge, it.wastagePercent, it.stoneValue, it.hallmarkCharge, it.otherCharges, it.extraCharges, it.discountAmount, it.gstRate]) {
      if (numField !== undefined && numField !== null && numField !== '' && (!Number.isFinite(Number(numField)) || Number(numField) < 0)) {
        res.status(400).json({ error: 'Item rates, charges, GST%, and discounts must be non-negative numbers' });
        return;
      }
    }
    if (it.quantity !== undefined && (!Number.isFinite(Number(it.quantity)) || Number(it.quantity) < 1)) {
      res.status(400).json({ error: 'Item quantity must be at least 1' });
      return;
    }
  }

  try {
    const result = await SalesModel.createPosInvoice(req.body, req.user, req.ip);
    if (result.validationError) {
      res.status(400).json({ error: result.validationError });
      return;
    }
    res.status(201).json(result.invoice);
  } catch (err) {
    res.status(422).json({ error: err instanceof Error ? err.message : 'Unable to create invoice' });
  }
}

export async function reprintInvoice(req, res) {
  const id = Number(req.params.id);
  const result = await SalesModel.reprintInvoice(id, req.user, req.ip);
  if (!result) {
    res.status(404).json({ error: 'Invoice not found' });
    return;
  }
  res.json(result);
}

export async function cancelInvoice(req, res) {
  const id = Number(req.params.id);
  const { reason } = req.body || {};
  if (!reason) {
    res.status(400).json({ error: 'Cancellation reason is mandatory for audit trail' });
    return;
  }
  const result = await SalesModel.cancelInvoice(id, { reason, user: req.user, ipAddress: req.ip });
  if (result.notFound) {
    res.status(404).json({ error: 'Invoice not found' });
    return;
  }
  if (result.alreadyCancelled || result.alreadyFinal) {
    res.status(422).json({ error: `Invoice is already ${result.status || 'Cancelled'}` });
    return;
  }
  res.json(result.invoice);
}

export async function returnInvoice(req, res) {
  const id = Number(req.params.id);
  const { reason = 'Customer Return / Exchange' } = req.body || {};
  const result = await SalesModel.returnInvoice(id, { reason, user: req.user, ipAddress: req.ip });
  if (result.notFound) {
    res.status(404).json({ error: 'Invoice not found' });
    return;
  }
  if (result.alreadyFinal) {
    res.status(422).json({ error: `Invoice is already ${result.status}` });
    return;
  }
  res.json(result.invoice);
}

export async function listNonStockOrders(req, res) {
  const orders = await SalesModel.listNonStockOrders({
    status: req.query.status,
    branchId: optionalPositiveInt(req.query.branchId),
    customerId: optionalPositiveInt(req.query.customerId),
    search: req.query.search,
  });
  res.json({ orders });
}

export async function updateNonStockOrderStatus(req, res) {
  const id = Number(req.params.id);
  const { status, remarks } = req.body || {};
  const valid = ['Pending', 'Ordered', 'In Production', 'Ready', 'Delivered', 'Cancelled'];
  if (!valid.includes(status)) {
    res.status(400).json({ error: 'Invalid non-stock order status' });
    return;
  }
  const updated = await SalesModel.updateNonStockOrderStatus(id, { status, remarks }, req.user, req.ip);
  if (!updated) {
    res.status(404).json({ error: 'Non-stock order not found' });
    return;
  }
  res.json(updated);
}

export async function linkNonStockOrderStock(req, res) {
  const id = Number(req.params.id);
  const oid = Number(req.body?.ornamentId);
  if (!Number.isInteger(oid) || oid <= 0) {
    res.status(400).json({ error: 'Valid ornamentId is required to link received stock' });
    return;
  }
  try {
    const result = await SalesModel.linkNonStockOrderStock(id, oid, req.user, req.ip);
    if (result.notFound) {
      res.status(404).json({ error: 'Non-stock order not found' });
      return;
    }
    res.json(result.order);
  } catch (err) {
    res.status(422).json({ error: err instanceof Error ? err.message : 'Unable to link stock' });
  }
}

export async function listQuotations(_req, res) {
  res.json({ quotations: await SalesModel.listQuotations() });
}

export async function updateQuotationStatus(req, res) {
  const id = Number(req.params.id);
  const { status } = req.body || {};
  const valid = ['Open', 'Approved', 'Order Confirmed', 'Ready', 'Converted', 'Rejected'];
  if (!valid.includes(status)) {
    res.status(400).json({ error: 'Invalid quotation status' });
    return;
  }
  const updated = await SalesModel.updateQuotationStatus(id, status, req.user);
  if (!updated) {
    res.status(404).json({ error: 'Quotation not found' });
    return;
  }
  res.json(updated);
}

export async function createQuotation(req, res) {
  const { customerId, ornamentId, items } = req.body || {};
  const hasItems = Array.isArray(items) && items.length > 0;
  if (!customerId || (!hasItems && !ornamentId)) {
    res.status(400).json({ error: 'Customer and at least one ornament or custom item are required for quotation' });
    return;
  }
  try {
    const created = await SalesModel.createQuotation(req.body, req.user);
    if (!created) {
      res.status(404).json({ error: 'Ornament not found' });
      return;
    }
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create quotation' });
  }
}

export async function listOldGold(_req, res) {
  res.json({ exchanges: await SalesModel.listOldGold() });
}

export async function createOldGold(req, res) {
  const { customerId, itemDescription, grossWeight } = req.body || {};
  if (!customerId || !itemDescription || !grossWeight) {
    res.status(400).json({ error: 'Customer, description, and gross weight are required' });
    return;
  }
  try {
    res.status(201).json(await SalesModel.createOldGold(req.body, req.user));
  } catch (err) {
    res.status(422).json({ error: err instanceof Error ? err.message : 'Unable to process old gold exchange' });
  }
}

export async function listPayments(_req, res) {
  res.json({ payments: await SalesModel.listPayments() });
}

export async function createPayment(req, res) {
  const { partyType = 'Customer', partyId, paymentDirection = 'In', amount } = req.body || {};
  const rawAmt = Number(amount);
  const amt = Number.isFinite(rawAmt) ? round2(rawAmt) : 0;

  if (!['Customer', 'Supplier'].includes(String(partyType)) || !['In', 'Out'].includes(String(paymentDirection))) {
    res.status(400).json({ error: 'Invalid partyType or paymentDirection' });
    return;
  }
  if (!partyId || !Number.isFinite(rawAmt) || amt <= 0) {
    res.status(400).json({ error: 'Party and positive finite payment amount are required' });
    return;
  }

  try {
    res.status(201).json(await SalesModel.recordPayment(req.body, req.user));
  } catch (err) {
    res.status(422).json({ error: err instanceof Error ? err.message : 'Unable to record payment' });
  }
}
