import * as SavingsModel from '../models/savingsModel.js';
import { optionalPositiveInt } from '../middleware/validate.js';
import { round2 } from '../utils/math.js';

export async function listAccounts(req, res) {
  const accounts = await SavingsModel.listAccounts({
    customerId: optionalPositiveInt(req.query.customerId),
    branchId: optionalPositiveInt(req.query.branchId),
    status: req.query.status,
    search: req.query.search,
  });
  res.json({ accounts });
}

export async function createAccount(req, res) {
  const { customerId, newCustomer, targetMonthlyAmount = 0 } = req.body || {};
  const targetAmt = Number(targetMonthlyAmount || 0);
  if (!Number.isFinite(targetAmt) || targetAmt < 0) {
    res.status(400).json({ error: 'Monthly target amount must be a non-negative number' });
    return;
  }
  if (!customerId && (!newCustomer || !newCustomer.fullName || !newCustomer.mobile)) {
    res.status(400).json({ error: 'Select an existing customer or provide new customer name and mobile' });
    return;
  }
  try {
    const account = await SavingsModel.createSavingAccount(req.body, req.user, req.ip);
    res.status(201).json({ account });
  } catch (err) {
    res.status(422).json({ error: err instanceof Error ? err.message : 'Unable to create saving account' });
  }
}

export async function getAccountDetail(req, res) {
  const detail = await SavingsModel.getSavingAccountDetail(Number(req.params.id));
  if (!detail) {
    res.status(404).json({ error: 'Saving account not found' });
    return;
  }
  res.json(detail);
}

export async function recordDeposit(req, res) {
  const accountId = Number(req.params.id);
  const { amount, paymentMode = 'Cash', idempotencyKey } = req.body || {};
  const rawAmt = Number(amount);
  const cleanAmt = Number.isFinite(rawAmt) ? round2(rawAmt) : 0;
  if (!Number.isFinite(rawAmt) || cleanAmt <= 0) {
    res.status(400).json({ error: 'Deposit amount must be a positive finite number' });
    return;
  }
  const mode = String(paymentMode || 'Cash').trim();
  if (!SavingsModel.VALID_PAYMENT_MODES.includes(mode)) {
    res.status(400).json({ error: `Invalid payment mode "${mode}"` });
    return;
  }
  if (idempotencyKey) {
    const existing = await SavingsModel.findTxnByIdempotencyKey(idempotencyKey);
    if (existing) {
      const receipt = await SavingsModel.getReceiptPayload(existing.receipt_no);
      const detail = await SavingsModel.getSavingAccountDetail(existing.account_id);
      res.json({ deduplicated: true, account: detail?.account, transaction: receipt?.transaction, receipt });
      return;
    }
  }
  try {
    const result = await SavingsModel.recordDeposit(accountId, req.body, req.user, req.ip);
    res.status(201).json(result);
  } catch (err) {
    res.status(422).json({ error: err instanceof Error ? err.message : 'Unable to record saving deposit' });
  }
}

export async function getReceipt(req, res) {
  const payload = await SavingsModel.getReceiptPayload(String(req.params.receiptNo));
  if (!payload) {
    res.status(404).json({ error: 'Saving payment receipt not found' });
    return;
  }
  res.json(payload);
}

export async function reverseTransaction(req, res) {
  const txnId = Number(req.params.id);
  const { reason = 'Reversal of erroneous deposit entry' } = req.body || {};
  try {
    const result = await SavingsModel.reverseDepositTransaction(txnId, reason, req.user, req.ip);
    res.json(result);
  } catch (err) {
    res.status(422).json({ error: err instanceof Error ? err.message : 'Unable to reverse transaction' });
  }
}

export async function getCustomerAvailable(req, res) {
  const data = await SavingsModel.getCustomerAvailableSavings(Number(req.params.customerId));
  if (!data) {
    res.status(404).json({ error: 'Customer not found' });
    return;
  }
  res.json(data);
}

export async function getCustomerStatement(req, res) {
  const data = await SavingsModel.getCustomerStatement(Number(req.params.customerId), {
    accountId: req.query.accountId,
    dateFrom: req.query.dateFrom,
    dateTo: req.query.dateTo,
    month: req.query.month,
    year: req.query.year,
  });
  if (!data) {
    res.status(404).json({ error: 'Customer not found' });
    return;
  }
  res.json(data);
}

export async function recordWithdrawal(req, res) {
  const accountId = Number(req.params.id);
  const { amount, paymentMode = 'Cash' } = req.body || {};
  const rawAmt = Number(amount);
  const cleanAmt = Number.isFinite(rawAmt) ? round2(rawAmt) : 0;
  if (!Number.isFinite(rawAmt) || cleanAmt <= 0) {
    res.status(400).json({ error: 'Withdrawal / adjustment amount must be a positive finite number' });
    return;
  }
  const mode = String(paymentMode || 'Cash').trim();
  if (!SavingsModel.VALID_PAYMENT_MODES.includes(mode)) {
    res.status(400).json({ error: `Invalid payment mode "${mode}"` });
    return;
  }
  try {
    const result = await SavingsModel.recordWithdrawal(accountId, req.body, req.user, req.ip);
    res.status(result.deduplicated ? 200 : 201).json(result);
  } catch (err) {
    res.status(422).json({ error: err instanceof Error ? err.message : 'Unable to record withdrawal' });
  }
}

export async function listOrders(req, res) {
  const orders = await SavingsModel.listOrders({
    customerId: optionalPositiveInt(req.query.customerId),
    branchId: optionalPositiveInt(req.query.branchId),
    status: req.query.status,
    search: req.query.search,
  });
  res.json({ orders });
}

export async function getOrderDetail(req, res) {
  const detail = await SavingsModel.getOrderDetail(Number(req.params.id));
  if (!detail) {
    res.status(404).json({ error: 'Jewellery order not found' });
    return;
  }
  res.json(detail);
}

export async function getOrderPaymentReceipt(req, res) {
  const payload = await SavingsModel.getOrderPaymentReceipt(Number(req.params.id));
  if (!payload) {
    res.status(404).json({ error: 'Order payment receipt not found' });
    return;
  }
  res.json(payload);
}

export async function createOrder(req, res) {
  const b = req.body || {};
  const customerId = Number(b.customerId || b.customer_id);
  if (!Number.isInteger(customerId) || customerId <= 0) {
    res.status(400).json({ error: 'Valid customerId is required' });
    return;
  }
  const itemName = String(b.itemName || b.item_name || '').trim();
  if (!itemName) {
    res.status(400).json({ error: 'Jewellery item name is required' });
    return;
  }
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
      res.status(400).json({ error: `${label} must be a valid ${strictPos ? 'positive' : 'non-negative'} number` });
      return;
    }
  }
  if (wastagePercent > 100) {
    res.status(400).json({ error: 'Wastage percentage must be between 0 and 100' });
    return;
  }
  if (wastageChargeRaw !== undefined && wastageChargeRaw !== '' && (!Number.isFinite(Number(wastageChargeRaw)) || Number(wastageChargeRaw) < 0)) {
    res.status(400).json({ error: 'Wastage charge must be a non-negative number' });
    return;
  }
  if (netWeight > grossWeight + 0.0005 && grossWeight > 0) {
    res.status(400).json({ error: 'Net weight cannot exceed gross weight' });
    return;
  }
  const initialStatus = String(b.status || 'Pending').trim();
  if (!SavingsModel.VALID_ORDER_STATUSES.includes(initialStatus) || initialStatus === 'Delivered' || initialStatus === 'Cancelled') {
    res.status(400).json({ error: 'Initial order status must be Pending, Confirmed, In Production, or Ready' });
    return;
  }
  try {
    const detail = await SavingsModel.createOrder(b, req.user, req.ip);
    res.status(201).json(detail);
  } catch (err) {
    res.status(422).json({ error: err instanceof Error ? err.message : 'Unable to create jewellery order' });
  }
}

export async function updateOrder(req, res) {
  try {
    const detail = await SavingsModel.updateOrder(Number(req.params.id), req.body || {}, req.user, req.ip);
    res.json(detail);
  } catch (err) {
    res.status(422).json({ error: err instanceof Error ? err.message : 'Unable to update jewellery order' });
  }
}

export async function uploadOrderPhoto(req, res) {
  if (!req.file) {
    res.status(400).json({ error: 'Order reference photo is required' });
    return;
  }
  const photoUrl = `/uploads/orders/${req.file.filename}`;
  const out = await SavingsModel.updateOrderPhoto(Number(req.params.id), photoUrl, req.user);
  if (!out) {
    res.status(404).json({ error: 'Jewellery order not found' });
    return;
  }
  res.json(out);
}

export async function linkKarigarJob(req, res) {
  const { karigarId, issuedWeight } = req.body || {};
  if (!karigarId || !issuedWeight || Number(issuedWeight) <= 0) {
    res.status(400).json({ error: 'Karigar and positive issued metal weight are required' });
    return;
  }
  try {
    const out = await SavingsModel.linkKarigarJobToOrder(Number(req.params.id), req.body || {}, req.user);
    res.status(201).json(out);
  } catch (err) {
    res.status(422).json({ error: err instanceof Error ? err.message : 'Unable to link Karigar job to order' });
  }
}

export async function addOrderOldGold(req, res) {
  try {
    const detail = await SavingsModel.addOrderOldGold(Number(req.params.id), req.body, req.user, req.ip);
    res.status(201).json(detail);
  } catch (err) {
    res.status(422).json({ error: err instanceof Error ? err.message : 'Unable to record old gold exchange' });
  }
}

export async function addOrderPayment(req, res) {
  try {
    const result = await SavingsModel.addOrderPayment(Number(req.params.id), req.body, req.user, req.ip);
    res.status(result.deduplicated ? 200 : 201).json(result);
  } catch (err) {
    res.status(422).json({ error: err instanceof Error ? err.message : 'Unable to record order payment' });
  }
}

export async function updateOrderStatus(req, res) {
  const nextStatus = String(req.body?.status || '').trim();
  const reason = String(req.body?.reason || 'Order cancelled by showroom').trim();
  if (!SavingsModel.VALID_ORDER_STATUSES.includes(nextStatus)) {
    res.status(400).json({ error: `Invalid order status "${nextStatus}"` });
    return;
  }
  try {
    const detail = await SavingsModel.updateOrderStatus(Number(req.params.id), nextStatus, reason, req.user, req.ip);
    res.json(detail);
  } catch (err) {
    res.status(422).json({ error: err instanceof Error ? err.message : 'Unable to update order status' });
  }
}

export async function generateOrderInvoice(req, res) {
  try {
    const result = await SavingsModel.generateOrderInvoice(Number(req.params.id), req.body, req.user, req.ip);
    res.status(result.deduplicated ? 200 : 201).json(result);
  } catch (err) {
    res.status(422).json({ error: err instanceof Error ? err.message : 'Unable to generate final invoice' });
  }
}
