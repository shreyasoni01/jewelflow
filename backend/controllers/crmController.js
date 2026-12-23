import * as CrmModel from '../models/crmModel.js';
import { clampPagination } from '../middleware/validate.js';

export async function listCustomers(req, res) {
  const { page, limit, offset } = clampPagination(req.query.limit || 100, req.query.page || 1, 100, 200);
  const result = await CrmModel.listCustomers({
    search: req.query.search,
    city: req.query.city,
    balanceType: req.query.balanceType,
    page,
    limit,
    offset,
  });
  res.json(result);
}

export async function createCustomer(req, res) {
  const { fullName, mobile } = req.body || {};
  if (!fullName || !mobile) {
    res.status(400).json({ error: 'Customer name and mobile number are required' });
    return;
  }
  const result = await CrmModel.createCustomer(req.body, req.user);
  if (result.invalidValidation || result.invalidAadhaar) {
    res.status(400).json({ error: result.invalidValidation || result.invalidAadhaar });
    return;
  }
  if (result.duplicate) {
    res.status(409).json({ error: 'Customer with this mobile number already exists' });
    return;
  }
  if (result.duplicateAadhaar) {
    res.status(409).json({ error: 'Customer with this Aadhaar number already exists' });
    return;
  }
  if (result.duplicatePan) {
    res.status(409).json({ error: 'Customer with this PAN Card Number already exists' });
    return;
  }
  res.status(201).json(result.customer);
}

export async function updateCustomer(req, res) {
  const id = Number(req.params.id);
  const result = await CrmModel.updateCustomer(id, req.body || {}, req.user);
  if (result.notFound) {
    res.status(404).json({ error: 'Customer not found' });
    return;
  }
  if (result.invalidValidation || result.invalidAadhaar) {
    res.status(400).json({ error: result.invalidValidation || result.invalidAadhaar });
    return;
  }
  if (result.duplicate) {
    res.status(409).json({ error: 'Another customer already uses this mobile number' });
    return;
  }
  if (result.duplicateAadhaar) {
    res.status(409).json({ error: 'Another customer already uses this Aadhaar number' });
    return;
  }
  if (result.duplicatePan) {
    res.status(409).json({ error: 'Another customer already uses this PAN Card Number' });
    return;
  }
  res.json(result.customer);
}

export async function getCustomer360(req, res) {
  const id = Number(req.params.id);
  const data = await CrmModel.getCustomer360(id, req.user);
  if (!data) {
    res.status(404).json({ error: 'Customer not found' });
    return;
  }
  res.json(data);
}

export async function uploadCustomerDocument(req, res) {
  const customerId = Number(req.params.id);
  if (!req.file) {
    res.status(400).json({ error: 'Document file is required' });
    return;
  }
  const { docType = 'PAN Card', docNumber = '', status = 'Verified' } = req.body || {};
  const filePath = `/uploads/customer-docs/${req.file.filename}`;
  const result = await CrmModel.addCustomerDocument({
    customerId,
    docType,
    docNumber,
    status,
    filePath,
    user: req.user,
  });
  if (result.notFound) {
    res.status(404).json({ error: 'Customer not found' });
    return;
  }
  res.status(201).json(result.document);
}

export async function createInteraction(req, res) {
  const customerId = Number(req.params.id);
  const { interactionType = 'Call', subject, notes, followUpDate, followUpTime } = req.body || {};
  if (!subject || !String(subject).trim()) {
    res.status(400).json({ error: 'Interaction subject is required' });
    return;
  }
  const created = await CrmModel.addCustomerInteraction({
    customerId,
    interactionType,
    subject,
    notes,
    followUpDate,
    followUpTime,
    user: req.user,
  });
  if (!created) {
    res.status(404).json({ error: 'Customer not found' });
    return;
  }
  res.status(201).json(created);
}

export async function updateInteraction(req, res) {
  const customerId = Number(req.params.id);
  const interactionId = Number(req.params.interactionId);
  const result = await CrmModel.updateCustomerInteraction({
    customerId,
    interactionId,
    ...req.body,
    user: req.user,
  });
  if (result.notFound) {
    res.status(404).json({ error: 'Interaction note not found' });
    return;
  }
  if (result.invalid) {
    res.status(400).json({ error: result.invalid });
    return;
  }
  res.json(result.interaction);
}

export async function listSuppliers(_req, res) {
  res.json({ suppliers: await CrmModel.listSuppliers() });
}

export async function createSupplier(req, res) {
  const { name, mobile } = req.body || {};
  if (!name || !mobile) {
    res.status(400).json({ error: 'Supplier name and mobile are required' });
    return;
  }
  res.status(201).json(await CrmModel.createSupplier(req.body, req.user));
}

export async function updateSupplier(req, res) {
  const id = Number(req.params.id);
  const updated = await CrmModel.updateSupplier(id, req.body || {}, req.user);
  if (!updated) {
    res.status(404).json({ error: 'Supplier not found' });
    return;
  }
  res.json(updated);
}

export async function getSupplierLedger(req, res) {
  const id = Number(req.params.id);
  const data = await CrmModel.getSupplierLedger(id);
  if (!data) {
    res.status(404).json({ error: 'Supplier not found' });
    return;
  }
  res.json(data);
}

export async function getMetalLedger(req, res) {
  const entityType = req.query.entityType ? String(req.query.entityType) : null;
  res.json({ entries: await CrmModel.getMetalLedger(entityType) });
}

export async function listLeads(req, res) {
  const status = req.query.status ? String(req.query.status) : null;
  res.json({ leads: await CrmModel.listLeads(status) });
}

export async function createLead(req, res) {
  const { fullName, mobile } = req.body || {};
  if (!fullName || !mobile) {
    res.status(400).json({ error: 'Lead full name and mobile number are required' });
    return;
  }
  res.status(201).json(await CrmModel.createLead(req.body, req.user));
}

export async function updateLead(req, res) {
  const id = Number(req.params.id);
  const updated = await CrmModel.updateLead(id, req.body || {});
  if (!updated) {
    res.status(404).json({ error: 'Lead not found' });
    return;
  }
  res.json(updated);
}

export async function convertLead(req, res) {
  const id = Number(req.params.id);
  const result = await CrmModel.convertLead(id, req.user);
  if (!result) {
    res.status(404).json({ error: 'Lead not found' });
    return;
  }
  res.json(result);
}

export async function listAppointments(_req, res) {
  res.json({ appointments: await CrmModel.listAppointments() });
}

export async function createAppointment(req, res) {
  const result = await CrmModel.createAppointment(req.body || {}, req.user);
  if (result.invalid) {
    res.status(400).json({ error: 'Visitor name, mobile, and appointment date are required' });
    return;
  }
  res.status(201).json(result.appointment);
}

export async function updateAppointment(req, res) {
  const id = Number(req.params.id);
  const updated = await CrmModel.updateAppointment(id, req.body || {});
  if (!updated) {
    res.status(404).json({ error: 'Appointment not found' });
    return;
  }
  res.json(updated);
}

export async function listFeedback(_req, res) {
  res.json({ feedback: await CrmModel.listFeedback() });
}

export async function createFeedback(req, res) {
  const { customerId, comments } = req.body || {};
  if (!customerId || !comments) {
    res.status(400).json({ error: 'Customer and feedback comments are required' });
    return;
  }
  res.status(201).json(await CrmModel.createFeedback(req.body, req.user));
}

export async function updateFeedback(req, res) {
  const id = Number(req.params.id);
  res.json(await CrmModel.updateFeedback(id, req.body || {}));
}

export async function listVaultItems(req, res) {
  res.json(
    await CrmModel.listVaultItems({
      customerId: req.query.customerId,
      ownershipStatus: req.query.ownershipStatus,
      metal: req.query.metal,
      q: req.query.q,
    })
  );
}

export async function getVaultItemDetail(req, res) {
  const detail = await CrmModel.getVaultItemDetail(Number(req.params.id));
  if (!detail) {
    res.status(404).json({ error: 'Customer vault item not found' });
    return;
  }
  res.json(detail);
}

export async function createVaultItem(req, res) {
  const b = req.body || {};
  const customerId = Number(b.customerId || b.customer_id);
  const itemName = String(b.itemName || b.item_name || '').trim();
  if (!Number.isInteger(customerId) || customerId <= 0 || !itemName) {
    res.status(400).json({ error: 'Customer ID and jewellery item name are required' });
    return;
  }
  const result = await CrmModel.createVaultItem(b, req.user);
  if (result.notFound) {
    res.status(404).json({ error: result.notFound });
    return;
  }
  if (result.invalid) {
    res.status(400).json({ error: result.invalid });
    return;
  }
  res.status(201).json(result);
}

export async function updateVaultItem(req, res) {
  const detail = await CrmModel.updateVaultItem(Number(req.params.id), req.body || {});
  if (!detail) {
    res.status(404).json({ error: 'Customer vault item not found' });
    return;
  }
  res.json(detail);
}

export async function uploadVaultItemPhoto(req, res) {
  if (!req.file) {
    res.status(400).json({ error: 'Image file is required' });
    return;
  }
  const result = await CrmModel.updateVaultItemPhoto(Number(req.params.id), `/uploads/vault/${req.file.filename}`);
  if (!result) {
    res.status(404).json({ error: 'Customer vault item not found' });
    return;
  }
  res.json(result);
}

export async function addVaultTransaction(req, res) {
  const { eventType } = req.body || {};
  if (!eventType || !String(eventType).trim()) {
    res.status(400).json({ error: 'Event type is required' });
    return;
  }
  const detail = await CrmModel.addVaultTransaction(Number(req.params.id), req.body || {}, req.user);
  if (!detail) {
    res.status(404).json({ error: 'Customer vault item not found' });
    return;
  }
  res.status(201).json(detail);
}
