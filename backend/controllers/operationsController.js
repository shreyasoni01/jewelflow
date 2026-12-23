import * as OperationsModel from '../models/operationsModel.js';

// ---------------- PURCHASES ----------------
export async function listPurchases(_req, res) {
  res.json({ purchases: await OperationsModel.listPurchases() });
}

export async function createPurchase(req, res) {
  try {
    const result = await OperationsModel.createPurchase(req.body || {}, req.user);
    if (result.error) {
      res.status(result.status || 400).json({ error: result.error });
      return;
    }
    res.status(201).json(result.purchase);
  } catch (err) {
    res.status(422).json({ error: err instanceof Error ? err.message : 'Unable to create purchase' });
  }
}

export async function createPurchaseOrder(req, res) {
  try {
    const result = await OperationsModel.createPurchaseOrder(req.body || {}, req.user);
    if (result.error) {
      res.status(result.status || 400).json({ error: result.error });
      return;
    }
    res.status(201).json(result.purchase);
  } catch (err) {
    res.status(422).json({ error: err instanceof Error ? err.message : 'Unable to create purchase order' });
  }
}

export async function receiveGrnQc(req, res) {
  const id = Number(req.params.id);
  const result = await OperationsModel.receiveGrnQc(id, req.body || {}, req.user);
  if (result.notFound) {
    res.status(404).json({ error: 'Purchase order not found' });
    return;
  }
  if (result.invalidState) {
    res.status(422).json({ error: `Purchase is already in "${result.currentStatus}" state` });
    return;
  }
  res.json(result.purchase);
}

export async function getPurchase(req, res) {
  const id = Number(req.params.id);
  const detail = await OperationsModel.getPurchaseDetail(id);
  if (!detail) {
    res.status(404).json({ error: 'Purchase not found' });
    return;
  }
  res.json(detail);
}

export async function returnPurchase(req, res) {
  const id = Number(req.params.id);
  try {
    const result = await OperationsModel.returnPurchase(id, req.body || {}, req.user);
    if (result.notFound) {
      res.status(404).json({ error: 'Purchase not found' });
      return;
    }
    if (result.invalidState) {
      res.status(422).json({
        error: result.status === 'Returned'
          ? 'Purchase already returned'
          : `Only Received purchases can be returned (current status: ${result.status})`,
      });
      return;
    }
    res.json(result.purchase);
  } catch (err) {
    res.status(422).json({ error: err instanceof Error ? err.message : 'Purchase return failed' });
  }
}

// ---------------- KARIGAR / JOB WORK ----------------
export async function listKarigars(_req, res) {
  res.json(await OperationsModel.listKarigarsAndJobs());
}

export async function createKarigar(req, res) {
  const { name, mobile } = req.body || {};
  if (!name || !mobile) {
    res.status(400).json({ error: 'Karigar name and mobile number are required' });
    return;
  }
  res.status(201).json(await OperationsModel.createKarigar(req.body, req.user));
}

export async function payKarigar(req, res) {
  const id = Number(req.params.id);
  const { amount } = req.body || {};
  if (!amount || Number(amount) <= 0) {
    res.status(400).json({ error: 'Positive settlement amount is required' });
    return;
  }
  const result = await OperationsModel.payKarigarLabour(id, req.body, req.user);
  if (result.notFound) {
    res.status(404).json({ error: 'Karigar not found' });
    return;
  }
  if (result.exceedsOutstanding) {
    res.status(422).json({ error: `Settlement ₹${Number(amount)} exceeds Karigar outstanding ₹${result.outstanding}` });
    return;
  }
  res.json(result.karigar);
}

export async function createKarigarJob(req, res) {
  const { karigarId, designName, issuedWeight, expectedLossPercent = 1.5, labourCharges = 0 } = req.body || {};
  if (!karigarId || !designName || !issuedWeight || Number(issuedWeight) <= 0) {
    res.status(400).json({ error: 'Karigar, design name, and positive issued gold weight are required' });
    return;
  }
  const expLossPct = Number(expectedLossPercent);
  const labourNum = Number(labourCharges);
  if (!Number.isFinite(expLossPct) || expLossPct < 0 || expLossPct > 100) {
    res.status(400).json({ error: 'Wastage (%) must be between 0 and 100' });
    return;
  }
  if (!Number.isFinite(labourNum) || labourNum < 0) {
    res.status(400).json({ error: 'Labour charges must be a non-negative number' });
    return;
  }
  try {
    res.status(201).json(await OperationsModel.createKarigarJob(req.body, req.user));
  } catch (err) {
    res.status(422).json({ error: err instanceof Error ? err.message : 'Unable to create karigar job' });
  }
}

export async function returnKarigarJob(req, res) {
  const jobId = Number(req.params.id);
  const { actualReturnWeight } = req.body || {};
  if (actualReturnWeight === undefined || Number(actualReturnWeight) <= 0) {
    res.status(400).json({ error: 'Actual return weight is required' });
    return;
  }
  const result = await OperationsModel.returnKarigarJob(jobId, req.body, req.user);
  if (result.notFound) {
    res.status(404).json({ error: 'Karigar job not found' });
    return;
  }
  if (result.alreadyCompleted) {
    res.status(422).json({ error: 'Job already completed' });
    return;
  }
  res.json(result.job);
}

// ---------------- REPAIRS ----------------
export async function listRepairs(_req, res) {
  res.json({ repairs: await OperationsModel.listRepairs() });
}

export async function uploadRepairImage(req, res) {
  const repairId = Number(req.params.id);
  if (!req.file) {
    res.status(400).json({ error: 'Repair image file is required' });
    return;
  }
  const stage = req.body?.stage === 'After' ? 'After' : 'Before';
  const caption = req.body?.caption || '';
  const filePath = `/uploads/repairs/${req.file.filename}`;

  const created = await OperationsModel.addRepairImage(repairId, { stage, filePath, caption }, req.user);
  if (!created) {
    res.status(404).json({ error: 'Repair ticket not found' });
    return;
  }
  res.status(201).json(created);
}

export async function createRepair(req, res) {
  const { customerId, ornamentName, problemDescription, receivedWeight, estimatedCost = 0 } = req.body || {};
  const rw = Number(receivedWeight);
  const ec = Number(estimatedCost);
  if (!customerId || !ornamentName || !problemDescription || !Number.isFinite(rw) || rw <= 0 || !Number.isFinite(ec) || ec < 0) {
    res.status(400).json({
      error: 'Customer, ornament name, problem description, positive received weight, and valid estimated cost are required',
    });
    return;
  }
  res.status(201).json(await OperationsModel.createRepair(req.body, req.user));
}

export async function updateRepairStatus(req, res) {
  const id = Number(req.params.id);
  const { status } = req.body || {};
  const valid = ['Received', 'Inspection', 'Estimate', 'Approved', 'In Repair', 'Quality Check', 'Ready', 'Delivered', 'Cancelled'];
  if (!valid.includes(status)) {
    res.status(400).json({ error: 'Invalid repair status' });
    return;
  }
  const updated = await OperationsModel.updateRepairStatus(id, req.body, req.user);
  if (!updated) {
    res.status(404).json({ error: 'Repair ticket not found' });
    return;
  }
  res.json(updated);
}

// ---------------- HALLMARK / HUID ----------------
export async function listHallmark(_req, res) {
  res.json({ requests: await OperationsModel.listHallmarkRequests() });
}

export async function createHallmark(req, res) {
  const { ornamentIds = [] } = req.body || {};
  if (!Array.isArray(ornamentIds) || ornamentIds.length === 0) {
    res.status(400).json({ error: 'Select at least one ornament for hallmarking' });
    return;
  }
  res.status(201).json(await OperationsModel.createHallmarkRequest(req.body, req.user));
}

export async function verifyHallmark(req, res) {
  const itemId = Number(req.params.itemId);
  const { huid } = req.body || {};
  if (!huid || String(huid).trim().length !== 6) {
    res.status(400).json({ error: 'Valid 6-character BIS HUID code is required' });
    return;
  }
  const updated = await OperationsModel.verifyHallmarkItem(itemId, huid, req.user);
  if (!updated) {
    res.status(404).json({ error: 'Hallmark item not found' });
    return;
  }
  res.json(updated);
}

// ---------------- SCHEMES ----------------
export async function listSchemes(_req, res) {
  res.json(await OperationsModel.listSchemes());
}

export async function createScheme(req, res) {
  const { name, durationMonths, minMonthlyAmount } = req.body || {};
  if (!name || !durationMonths || !minMonthlyAmount) {
    res.status(400).json({ error: 'Scheme name, duration months, and minimum monthly amount are required' });
    return;
  }
  res.status(201).json(await OperationsModel.createScheme(req.body));
}

export async function enrollScheme(req, res) {
  const { customerId, schemeId, monthlyAmount } = req.body || {};
  if (!customerId || !schemeId || !monthlyAmount) {
    res.status(400).json({ error: 'Customer, scheme, and monthly amount are required' });
    return;
  }
  const result = await OperationsModel.enrollScheme(req.body, req.user);
  if (result.notFound) {
    res.status(404).json({ error: 'Scheme not found' });
    return;
  }
  if (result.belowMin) {
    res.status(422).json({ error: `Minimum monthly installment is ₹${result.minAmount}` });
    return;
  }
  res.status(201).json(result.enrollment);
}

export async function paySchemeInstallment(req, res) {
  const instId = Number(req.params.id);
  const updated = await OperationsModel.paySchemeInstallment(instId, req.body || {}, req.user);
  if (!updated) {
    res.status(422).json({ error: 'Installment not found or already paid' });
    return;
  }
  res.json(updated);
}

export async function redeemScheme(req, res) {
  const id = Number(req.params.id);
  const result = await OperationsModel.redeemSchemeEnrollment(id, req.user);
  if (result.notFound) {
    res.status(404).json({ error: 'Scheme enrollment not found' });
    return;
  }
  if (result.alreadyFinal) {
    res.status(422).json({ error: `Enrollment is already ${result.status}` });
    return;
  }
  res.json(result.enrollment);
}

// ---------------- EXPENSES ----------------
export async function listExpenses(_req, res) {
  res.json({ expenses: await OperationsModel.listExpenses() });
}

export async function createExpense(req, res) {
  const { categoryId, baseAmount } = req.body || {};
  if (!categoryId || !baseAmount || Number(baseAmount) <= 0) {
    res.status(400).json({ error: 'Expense category and positive base amount are required' });
    return;
  }
  const created = await OperationsModel.createExpense(req.body, req.user);
  if (!created) {
    res.status(404).json({ error: 'Expense category not found' });
    return;
  }
  res.status(201).json(created);
}
