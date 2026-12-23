import QRCode from 'qrcode';
import * as PortalModel from '../models/portalModel.js';
import { PanValidationError } from '../utils/customerPrivacy.js';

function resolveCustomerId(req, bodyOrQuery = 'query') {
  if (req.user?.accountType === 'customer') return req.user.id;
  const source = bodyOrQuery === 'body' ? req.body : req.query;
  return Number(source?.customerId || 1);
}

export async function verifyCertificate(req, res) {
  const certNo = String(req.params.certNo).trim();
  const data = await PortalModel.verifyCertificateByCode(certNo);
  if (!data) {
    res.status(404).json({ error: 'Certificate not found or invalid verification code' });
    return;
  }
  const qrDataUrl = await QRCode.toDataURL(`JF-CERT:${data.cert.certificate_no}:HUID:${data.cert.huid || 'NA'}`);
  res.json({ company: data.company, certificate: data.cert, qrDataUrl });
}

export async function getVault(req, res) {
  const isCustomer = req.user?.accountType === 'customer';
  const requestedId = Number(req.query?.customerId || 0);
  const customerId = isCustomer
    ? req.user.id
    : requestedId > 0
      ? requestedId
      : await PortalModel.getFirstCustomerId();

  const data = customerId > 0 ? await PortalModel.getCustomerVaultData(customerId) : null;
  if (!data) {
    if (!isCustomer) {
      const company = await PortalModel.getPrimaryCompany();
      res.json({
        empty: true,
        company,
        profile: null,
        jewellery: [],
        vaultItems: [],
        invoices: [],
        payments: [],
        oldGoldExchanges: [],
        quotations: [],
        ledger: [],
        metalLedger: [],
        schemes: [],
        savingAccounts: [],
        jewelleryOrders: [],
        repairs: [],
        certificates: [],
        wishlist: [],
        showroomCatalog: [],
        documents: [],
        appointments: [],
        feedback: [],
        notifications: [],
        summary: {
          totalItems: 0,
          totalGoldGm: 0,
          totalVaultValue: 0,
          activeSchemes: 0,
          activeRepairs: 0,
          unreadNotifications: 0,
          savingAvailableBalance: 0,
          activeOrders: 0,
        },
      });
      return;
    }
    res.status(404).json({ error: 'Customer profile not found' });
    return;
  }

  const certificates = await Promise.all(
    data.certificatesRaw.map(async (c) => ({
      ...c,
      qrDataUrl: await QRCode.toDataURL(String(c.qr_payload)),
    }))
  );

  const vaultOrJewellery = (data.vaultItems || []).length > 0 ? data.vaultItems : data.jewellery;

  res.json({
    company: data.company,
    profile: data.profile,
    summary: {
      totalItems: vaultOrJewellery.length,
      totalGoldGm: vaultOrJewellery
        .filter((j) => j.metal_name === 'Gold')
        .reduce((s, j) => s + Number(j.net_weight || 0), 0),
      totalVaultValue: vaultOrJewellery.reduce((s, j) => s + Number(j.purchase_value || 0), 0),
      activeSchemes: data.schemesWithInst.length + (data.savingAccounts || []).filter((sa) => sa.status === 'Active').length,
      activeRepairs: data.repairs.filter((r) => r.status !== 'Delivered' && r.status !== 'Cancelled').length,
      unreadNotifications: data.notifications.filter((n) => !n.is_read).length,
      savingAvailableBalance: (data.savingAccounts || []).reduce((s, sa) => s + Number(sa.available_balance || 0), 0),
      activeOrders: (data.jewelleryOrders || []).filter((o) => o.status !== 'Delivered' && o.status !== 'Cancelled').length,
    },
    jewellery: data.jewellery,
    vaultItems: data.vaultItems || [],
    invoices: data.invoices,
    payments: data.payments,
    oldGoldExchanges: data.oldGoldExchanges,
    quotations: data.quotations,
    ledger: data.ledger,
    metalLedger: data.metalLedger,
    schemes: data.schemesWithInst,
    savingAccounts: data.savingAccounts || [],
    jewelleryOrders: data.jewelleryOrders || [],
    repairs: data.repairs,
    certificates,
    wishlist: data.wishlist,
    showroomCatalog: data.showroomCatalog,
    documents: data.documents,
    appointments: data.appointments,
    feedback: data.feedback,
    notifications: data.notifications,
  });
}

export async function getInvoice(req, res) {
  const customerId = resolveCustomerId(req, 'query');
  const invId = Number(req.params.id);
  const data = await PortalModel.getCustomerInvoiceById(invId, customerId);
  if (!data) {
    res.status(404).json({ error: 'Invoice not found for this customer account' });
    return;
  }
  res.json(data);
}

export async function updateProfile(req, res) {
  const customerId = resolveCustomerId(req, 'body');
  try {
    const updated = await PortalModel.updateCustomerProfile(customerId, req.body || {});
    if (!updated) {
      res.status(404).json({ error: 'Customer profile not found' });
      return;
    }
    res.json(updated);
  } catch (err) {
    if (err instanceof PanValidationError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    throw err;
  }
}

export async function markNotificationRead(req, res) {
  const customerId = resolveCustomerId(req, 'query');
  await PortalModel.markCustomerNotificationRead(Number(req.params.id), customerId);
  res.json({ ok: true });
}

export async function readAllNotifications(req, res) {
  const customerId = resolveCustomerId(req, 'body');
  await PortalModel.markAllCustomerNotificationsRead(customerId);
  res.json({ ok: true });
}

export async function toggleWishlist(req, res) {
  const customerId = resolveCustomerId(req, 'body');
  const { ornamentId, notes } = req.body || {};
  if (!ornamentId) {
    res.status(400).json({ error: 'Ornament ID is required' });
    return;
  }
  res.json(await PortalModel.toggleWishlistItem(customerId, Number(ornamentId), notes));
}

export async function uploadDocument(req, res) {
  const customerId = resolveCustomerId(req, 'body');
  const { docType = 'PAN Card', docNumber = '' } = req.body || {};
  if (!req.file) {
    res.status(400).json({ error: 'Document file is required' });
    return;
  }
  const filePath = `/uploads/customer-docs/${req.file.filename}`;
  res.status(201).json(await PortalModel.addCustomerDocument(customerId, { docType, docNumber, filePath }));
}

export async function submitFeedback(req, res) {
  const customerId = resolveCustomerId(req, 'body');
  const { rating = 5, category = 'Showroom Experience', comments } = req.body || {};
  if (!comments || !String(comments).trim()) {
    res.status(400).json({ error: 'Feedback comment is required' });
    return;
  }
  res.status(201).json(await PortalModel.submitCustomerFeedback(customerId, { rating, category, comments: String(comments).trim() }));
}
