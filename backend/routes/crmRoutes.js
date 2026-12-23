import { Router } from 'express';
import * as CrmController from '../controllers/crmController.js';
import { requirePermission, requireStaff } from '../middleware/auth.js';
import { createDocumentUploader, createImageUploader } from '../middleware/upload.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
const uploadDoc = createDocumentUploader('customer-docs', 'crm-doc', 8);
const uploadVaultImg = createImageUploader('vault', 'vault', 5);

router.get('/customers', requireStaff, asyncHandler(CrmController.listCustomers));
router.post('/customers', requireStaff, requirePermission('create'), asyncHandler(CrmController.createCustomer));
router.patch('/customers/:id', requireStaff, requirePermission('update'), asyncHandler(CrmController.updateCustomer));
router.get('/customers/:id/360', requireStaff, asyncHandler(CrmController.getCustomer360));
router.post('/customers/:id/documents', requireStaff, requirePermission('create'), uploadDoc.single('file'), asyncHandler(CrmController.uploadCustomerDocument));
router.post('/customers/:id/interactions', requireStaff, requirePermission('create'), asyncHandler(CrmController.createInteraction));
router.patch('/customers/:id/interactions/:interactionId', requireStaff, requirePermission('update'), asyncHandler(CrmController.updateInteraction));

router.get('/vault', requireStaff, asyncHandler(CrmController.listVaultItems));
router.get('/vault/:id', requireStaff, asyncHandler(CrmController.getVaultItemDetail));
router.post('/vault', requireStaff, requirePermission('create'), asyncHandler(CrmController.createVaultItem));
router.patch('/vault/:id', requireStaff, requirePermission('update'), asyncHandler(CrmController.updateVaultItem));
router.post('/vault/:id/photo', requireStaff, requirePermission('update'), uploadVaultImg.single('image'), asyncHandler(CrmController.uploadVaultItemPhoto));
router.post('/vault/:id/transactions', requireStaff, requirePermission('create'), asyncHandler(CrmController.addVaultTransaction));

router.get('/suppliers', requireStaff, asyncHandler(CrmController.listSuppliers));
router.post('/suppliers', requireStaff, requirePermission('create'), asyncHandler(CrmController.createSupplier));
router.patch('/suppliers/:id', requireStaff, requirePermission('update'), asyncHandler(CrmController.updateSupplier));
router.get('/suppliers/:id/ledger', requireStaff, asyncHandler(CrmController.getSupplierLedger));
router.get('/metal-ledger', requireStaff, asyncHandler(CrmController.getMetalLedger));

router.get('/leads', requireStaff, asyncHandler(CrmController.listLeads));
router.post('/leads', requireStaff, requirePermission('create'), asyncHandler(CrmController.createLead));
router.patch('/leads/:id', requireStaff, requirePermission('update'), asyncHandler(CrmController.updateLead));
router.post('/leads/:id/convert', requireStaff, requirePermission('create'), asyncHandler(CrmController.convertLead));

router.get('/appointments', requireStaff, asyncHandler(CrmController.listAppointments));
router.post('/appointments', requireStaff, requirePermission('create'), asyncHandler(CrmController.createAppointment));
router.patch('/appointments/:id', requireStaff, requirePermission('update'), asyncHandler(CrmController.updateAppointment));

router.get('/feedback', requireStaff, asyncHandler(CrmController.listFeedback));
router.post('/feedback', requireStaff, requirePermission('create'), asyncHandler(CrmController.createFeedback));
router.patch('/feedback/:id', requireStaff, requirePermission('update'), asyncHandler(CrmController.updateFeedback));

export default router;
