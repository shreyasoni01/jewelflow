import QRCode from 'qrcode';
import * as OrnamentsModel from '../models/ornamentsModel.js';
import { clampPagination, optionalPositiveInt } from '../middleware/validate.js';
import { round2, round3 } from '../utils/math.js';

export async function list(req, res) {
  const { page, limit, offset } = clampPagination(req.query.limit || 20, req.query.page || 1, 20, 100);
  const result = await OrnamentsModel.listOrnaments({
    page,
    limit,
    offset,
    filters: {
      search: req.query.search,
      categoryId: optionalPositiveInt(req.query.categoryId),
      metalId: optionalPositiveInt(req.query.metalId),
      purityId: optionalPositiveInt(req.query.purityId),
      branchId: optionalPositiveInt(req.query.branchId),
      status: req.query.status,
      maxPrice: req.query.maxPrice,
      minPrice: req.query.minPrice,
    },
  });
  res.json(result);
}

export async function lookup(req, res) {
  const code = String(req.params.code).trim();
  const data = await OrnamentsModel.lookupOrnament(code);
  if (!data) {
    res.status(404).json({ error: `No ornament found matching "${code}"` });
    return;
  }
  const qrDataUrl = await QRCode.toDataURL(`JEWELFLOW:ORN:${data.orn.ornament_code}:HUID:${data.orn.huid || 'PENDING'}`);
  res.json({ ornament: data.orn, images: data.images, components: data.components, timeline: data.timeline, barcodeRecord: data.barcodeRecord, qrDataUrl });
}

export async function visualSearch(req, res) {
  const { categoryId, metalId, purityId, keyword } = req.body || {};
  const matches = await OrnamentsModel.visualSearchOrnaments({ categoryId, metalId, purityId, keyword });
  res.json({
    uploadedFile: req.file ? `/uploads/ornaments/${req.file.filename}` : null,
    matchingMode: 'Metadata & Catalog Filter',
    aiEmbeddingConfigured: false,
    note: 'Matches are filtered by selected jewellery attributes (category, metal, purity, design keywords). Visual vector embedding similarity can be connected via a vision embedding provider.',
    matches,
  });
}

export async function getById(req, res) {
  const id = Number(req.params.id);
  const data = await OrnamentsModel.getOrnamentDetail(id);
  if (!data) {
    res.status(404).json({ error: 'Ornament not found' });
    return;
  }
  const qrDataUrl = await QRCode.toDataURL(`JEWELFLOW:ORN:${data.orn.ornament_code}:HUID:${data.orn.huid || 'PENDING'}`);
  res.json({
    ornament: data.orn,
    components: data.components,
    images: data.images,
    documents: data.documents,
    timeline: data.timeline,
    statusHistory: data.statusHistory,
    locationHistory: data.locationHistory,
    barcodeRecord: data.barcodeRecord,
    qrDataUrl,
  });
}

export async function create(req, res) {
  const body = req.body || {};
  const qty = Math.max(1, Number(body.quantity ?? 1));
  const gw = round3(Number(body.grossWeight));
  const ow = round3(Number(body.otherWeight ?? 0));
  const explicitNw = body.netWeight !== undefined && body.netWeight !== '' && body.netWeight !== null ? round3(Number(body.netWeight)) : null;
  const sw = explicitNw !== null ? round3(Math.max(0, gw - explicitNw - ow)) : round3(Number(body.stoneWeight ?? 0));
  const wp = Number(body.wastagePercent ?? 0);
  const mp = Number(body.makingPerGm ?? 0);
  const mc = Number(body.makingCost ?? 0);
  const sc = Number(body.stoneCost ?? 0);
  const hc = Number(body.hallmarkCharge ?? 0);
  const oc = Number(body.otherCost ?? body.extraCharge ?? 0);
  const disc = Number(body.itemDiscount ?? 0);
  const mr = body.metalRate !== undefined && body.metalRate !== '' && body.metalRate !== null ? Number(body.metalRate) : null;
  const ma = body.metalAmount !== undefined && body.metalAmount !== '' && body.metalAmount !== null ? Number(body.metalAmount) : null;
  const sp = body.sellingPrice !== undefined && body.sellingPrice !== '' && body.sellingPrice !== null ? Number(body.sellingPrice) : null;

  if (!body.name || !body.categoryId || !body.metalId || !body.purityId || !Number.isFinite(gw) || gw <= 0) {
    res.status(400).json({ error: 'Item name, category, metal type, purity, and positive gross weight are required' });
    return;
  }
  if (!Number.isFinite(qty) || qty < 1) {
    res.status(400).json({ error: 'Quantity must be at least 1' });
    return;
  }
  if ([sw, ow, wp, mp, mc, sc, hc, oc, disc].some((n) => !Number.isFinite(n) || n < 0)) {
    res.status(400).json({ error: 'Weights, charges, wastage %, and discount fields must be finite non-negative numbers' });
    return;
  }
  if (mr !== null && (!Number.isFinite(mr) || mr < 0)) {
    res.status(400).json({ error: 'Metal rate must be a finite non-negative number' });
    return;
  }
  if (ma !== null && (!Number.isFinite(ma) || ma < 0)) {
    res.status(400).json({ error: 'Metal amount must be a finite non-negative number' });
    return;
  }
  const nw = explicitNw !== null ? explicitNw : round3(gw - sw - ow);
  if (!Number.isFinite(nw) || nw <= 0) {
    res.status(400).json({ error: 'Net weight must be greater than 0' });
    return;
  }
  if (nw > gw + 0.001) {
    res.status(400).json({ error: 'Net weight cannot exceed gross weight' });
    return;
  }
  if (sp !== null && (!Number.isFinite(sp) || sp < 0)) {
    res.status(400).json({ error: 'Selling price must be a non-negative number' });
    return;
  }

  const created = await OrnamentsModel.createOrnamentWithBom({ body, user: req.user, ipAddress: req.ip });
  if (created?.conflictError) {
    res.status(409).json({ error: created.conflictError });
    return;
  }
  if (created?.invalidPurity) {
    res.status(400).json({ error: 'Invalid purity selected' });
    return;
  }
  res.status(201).json(created);
}

export async function uploadImage(req, res) {
  const ornId = Number(req.params.id);
  if (!req.file) {
    res.status(400).json({ error: 'Image file is required' });
    return;
  }
  const filePath = `/uploads/ornaments/${req.file.filename}`;
  const created = await OrnamentsModel.addOrnamentImage(ornId, {
    imageType: req.body.imageType || 'Gallery',
    filePath,
    isPrimary: req.body.isPrimary === 'true',
  });
  if (!created) {
    res.status(404).json({ error: 'Ornament not found' });
    return;
  }
  res.status(201).json(created);
}

export async function setPrimaryImage(req, res) {
  const ornId = Number(req.params.id);
  const imageId = Number(req.params.imageId);
  const result = await OrnamentsModel.setPrimaryOrnamentImage(ornId, imageId);
  if (!result) {
    res.status(404).json({ error: 'Ornament image not found' });
    return;
  }
  res.json(result);
}

export async function deleteImage(req, res) {
  const ornId = Number(req.params.id);
  const imageId = Number(req.params.imageId);
  const result = await OrnamentsModel.deleteOrnamentImage(ornId, imageId);
  if (!result) {
    res.status(404).json({ error: 'Ornament image not found' });
    return;
  }
  res.json(result);
}

export async function uploadDocument(req, res) {
  const ornId = Number(req.params.id);
  const filePath = req.file ? `/uploads/ornaments/${req.file.filename}` : String(req.body?.filePath || '');
  if (!filePath) {
    res.status(400).json({ error: 'Document file or filePath is required' });
    return;
  }
  const created = await OrnamentsModel.addOrnamentDocument(ornId, {
    docType: req.body?.docType || 'Certificate',
    docTitle: req.body?.docTitle || req.file?.originalname || 'Ornament Document',
    filePath,
    uploadedBy: req.user?.fullName || 'Staff',
  });
  if (!created) {
    res.status(404).json({ error: 'Ornament not found' });
    return;
  }
  res.status(201).json(created);
}

export async function addComponent(req, res) {
  const ornId = Number(req.params.id);
  const { materialType = 'Material', materialName, quantity = 1, weight = 0, unit = 'gm', rate = 0, amount, notes = '' } = req.body || {};
  if (!materialName) {
    res.status(400).json({ error: 'Material name is required' });
    return;
  }
  const computedAmt = round2(
    amount !== undefined && amount !== ''
      ? Number(amount)
      : Number(weight) > 0
      ? Number(weight) * Number(rate)
      : Number(quantity) * Number(rate)
  );
  const result = await OrnamentsModel.addBomComponent(ornId, {
    materialType,
    materialName: String(materialName).trim(),
    quantity,
    weight,
    unit,
    rate,
    computedAmt,
    notes,
    actor: req.user?.fullName || 'Staff',
  });
  if (!result) {
    res.status(404).json({ error: 'Ornament not found' });
    return;
  }
  res.status(201).json(result);
}

export async function update(req, res) {
  const ornId = Number(req.params.id);
  const body = req.body || {};
  const resolvedExtra = body.otherCost !== undefined ? body.otherCost : body.extraCharge;
  for (const [label, val] of [
    ['wastagePercent', body.wastagePercent],
    ['makingPerGm', body.makingPerGm],
    ['makingCost', body.makingCost],
    ['stoneCost', body.stoneCost],
    ['hallmarkCharge', body.hallmarkCharge],
    ['otherCost', resolvedExtra],
    ['itemDiscount', body.itemDiscount],
    ['metalRate', body.metalRate],
    ['metalAmount', body.metalAmount],
  ]) {
    if (val !== undefined && val !== '' && (!Number.isFinite(Number(val)) || Number(val) < 0)) {
      res.status(400).json({ error: `${label} must be a non-negative finite number` });
      return;
    }
  }
  if (body.quantity !== undefined && (!Number.isFinite(Number(body.quantity)) || Number(body.quantity) < 1)) {
    res.status(400).json({ error: 'quantity must be at least 1' });
    return;
  }
  if (body.grossWeight !== undefined && (!Number.isFinite(Number(body.grossWeight)) || Number(body.grossWeight) <= 0)) {
    res.status(400).json({ error: 'grossWeight must be a positive finite number' });
    return;
  }
  if (body.netWeight !== undefined && (!Number.isFinite(Number(body.netWeight)) || Number(body.netWeight) <= 0)) {
    res.status(400).json({ error: 'netWeight must be a positive finite number' });
    return;
  }
  if (body.sellingPrice !== undefined && body.sellingPrice !== '' && (!Number.isFinite(Number(body.sellingPrice)) || Number(body.sellingPrice) < 0)) {
    res.status(400).json({ error: 'sellingPrice must be a non-negative finite number' });
    return;
  }
  const updated = await OrnamentsModel.updateOrnamentMetadata(ornId, body, req.user);
  if (updated?.conflictError) {
    res.status(409).json({ error: updated.conflictError });
    return;
  }
  if (updated?.validationError) {
    res.status(400).json({ error: updated.validationError });
    return;
  }
  if (!updated) {
    res.status(404).json({ error: 'Ornament not found' });
    return;
  }
  res.json(updated);
}

export async function updateStatus(req, res) {
  const ornId = Number(req.params.id);
  const { status, notes } = req.body || {};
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
  if (!allowedStatuses.includes(status)) {
    res.status(400).json({ error: `Status must be one of: ${allowedStatuses.join(', ')}` });
    return;
  }
  const updated = await OrnamentsModel.updateOrnamentStatus(ornId, { status, notes, user: req.user });
  if (!updated) {
    res.status(404).json({ error: 'Ornament not found' });
    return;
  }
  res.json(updated);
}

export async function recordBarcodePrint(req, res) {
  const ornId = Number(req.params.id);
  const { labelType = 'barcode', labelSize = '50x25mm' } = req.body || {};
  const result = await OrnamentsModel.recordBarcodePrint(ornId, { labelType, labelSize }, req.user, req.ip);
  if (!result) {
    res.status(404).json({ error: 'Ornament not found' });
    return;
  }
  if (result.invalidHuidError) {
    res.status(422).json({ error: result.invalidHuidError });
    return;
  }
  res.json(result);
}

export async function getUsage(req, res) {
  const ornId = Number(req.params.id);
  if (!Number.isInteger(ornId) || ornId <= 0) {
    res.status(400).json({ error: 'Invalid ornament ID' });
    return;
  }
  const usage = await OrnamentsModel.getOrnamentUsageSummary(ornId);
  if (!usage) {
    res.status(404).json({ error: 'Ornament not found' });
    return;
  }
  res.json(usage);
}

export async function archive(req, res) {
  const ornId = Number(req.params.id);
  if (!Number.isInteger(ornId) || ornId <= 0) {
    res.status(400).json({ error: 'Invalid ornament ID' });
    return;
  }
  const result = await OrnamentsModel.archiveOrnament(ornId, {
    reason: req.body?.reason,
    user: req.user,
    ipAddress: req.ip,
  });
  if (!result) {
    res.status(404).json({ error: 'Ornament not found' });
    return;
  }
  res.json(result);
}

export async function remove(req, res) {
  const ornId = Number(req.params.id);
  if (!Number.isInteger(ornId) || ornId <= 0) {
    res.status(400).json({ error: 'Invalid ornament ID' });
    return;
  }
  const result = await OrnamentsModel.deleteUnusedOrnament(ornId, {
    user: req.user,
    ipAddress: req.ip,
  });
  if (result?.notFound) {
    res.status(404).json({ error: 'Ornament not found' });
    return;
  }
  if (result?.linkedError) {
    res.status(409).json(result.linkedError);
    return;
  }
  res.json(result);
}

export async function getNextBarcode(_req, res) {
  res.json(await OrnamentsModel.getThreeDigitBarcodeAllocation());
}

export async function getLabelSettings(_req, res) {
  res.json(await OrnamentsModel.getLabelSettings());
}

export async function saveLabelSettings(req, res) {
  res.json(await OrnamentsModel.saveLabelSettings(req.body || {}, req.user));
}

export async function resetLabelSettings(req, res) {
  res.json(await OrnamentsModel.resetLabelSettings(req.user));
}
