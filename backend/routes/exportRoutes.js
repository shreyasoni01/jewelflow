import { Router } from 'express';
import * as ExportController from '../controllers/exportController.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.get('/invoices/:id/pdf', requireAuth, asyncHandler(ExportController.exportInvoicePdf));
router.get('/savings/receipts/:receiptNo/pdf', requireAuth, asyncHandler(ExportController.exportSavingReceiptPdf));
router.get('/savings/order-payments/:id/pdf', requireAuth, asyncHandler(ExportController.exportOrderPaymentReceiptPdf));
router.get('/savings/customers/:customerId/statement/pdf', requireAuth, asyncHandler(ExportController.exportSavingStatementPdf));
router.get('/certificates/:certNo/pdf', requireAuth, asyncHandler(ExportController.exportCertificatePdf));

export default router;
