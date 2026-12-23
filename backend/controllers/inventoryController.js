import * as InventoryModel from '../models/inventoryModel.js';
import { optionalPositiveInt } from '../middleware/validate.js';

export async function getLayers(req, res) {
  const branchId = optionalPositiveInt(req.query.branchId);
  res.json(await InventoryModel.getInventoryLayers(branchId));
}

export async function getValuation(req, res) {
  const method = String(req.query.method || 'current_rate');
  res.json(await InventoryModel.getStockValuation(method));
}

export async function createTransfer(req, res) {
  const { fromBranchId, toBranchId, ornamentIds, notes } = req.body || {};
  if (!fromBranchId || !toBranchId || Number(fromBranchId) === Number(toBranchId)) {
    res.status(400).json({ error: 'Valid different source and destination branches are required' });
    return;
  }
  if (!Array.isArray(ornamentIds) || ornamentIds.length === 0) {
    res.status(400).json({ error: 'Select at least one available ornament to transfer' });
    return;
  }

  try {
    const created = await InventoryModel.createStockTransfer({
      fromBranchId,
      toBranchId,
      ornamentIds,
      notes,
      user: req.user,
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(422).json({ error: err instanceof Error ? err.message : 'Transfer creation failed' });
  }
}

export async function advanceTransfer(req, res) {
  const transferId = Number(req.params.id);
  const { nextStatus } = req.body || {};
  const result = await InventoryModel.advanceStockTransfer({ transferId, nextStatus, user: req.user });
  if (result.notFound) {
    res.status(404).json({ error: 'Transfer not found' });
    return;
  }
  if (result.invalidTransition) {
    res.status(422).json({ error: `Cannot transition transfer from ${result.currentStatus} to ${nextStatus}` });
    return;
  }
  res.json(result.transfer);
}

export async function createAudit(req, res) {
  const { branchId, metalId, physicalWeight, notes } = req.body || {};
  const physRaw = Number(physicalWeight);
  if (!branchId || !metalId || physicalWeight === undefined || !Number.isFinite(physRaw) || physRaw < 0) {
    res.status(400).json({ error: 'Branch, metal, and non-negative physical count weight are required' });
    return;
  }
  const audit = await InventoryModel.createStockAudit({
    branchId,
    metalId,
    physicalWeight: physRaw,
    notes,
    user: req.user,
  });
  res.status(201).json(audit);
}

export async function getReports(req, res) {
  const branchId = optionalPositiveInt(req.query.branchId);
  res.json(await InventoryModel.getInventoryReports(branchId));
}

export async function createAdjustment(req, res) {
  const { layerType = 'Piece', ornamentId, metalInventoryId, stoneInventoryId, looseMaterialId, actionType, weightDelta = 0, reason } = req.body || {};
  if (!reason) {
    res.status(400).json({ error: 'Adjustment reason is required for audit trail' });
    return;
  }

  try {
    const result = await InventoryModel.adjustInventory({
      layerType,
      ornamentId,
      metalInventoryId,
      stoneInventoryId,
      looseMaterialId,
      actionType,
      weightDelta,
      reason,
      user: req.user,
    });
    res.json(result);
  } catch (err) {
    res.status(422).json({ error: err instanceof Error ? err.message : 'Stock adjustment failed' });
  }
}

export async function createStockEntry(req, res) {
  try {
    const out = await InventoryModel.addStockEntry(req.body || {}, req.user);
    res.status(201).json(out);
  } catch (err) {
    res.status(422).json({ error: err instanceof Error ? err.message : 'Stock entry failed' });
  }
}
