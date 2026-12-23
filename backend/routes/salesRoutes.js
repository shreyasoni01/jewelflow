import { Router } from 'express';
import * as SalesController from '../controllers/salesController.js';
import { requirePermission, requireStaff } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.get('/invoices', requireStaff, asyncHandler(SalesController.listInvoices));
router.get('/invoices/:id', requireStaff, asyncHandler(SalesController.getInvoice));
router.post('/invoices', requireStaff, requirePermission('create'), asyncHandler(SalesController.createInvoice));
router.post('/invoices/:id/reprint', requireStaff, asyncHandler(SalesController.reprintInvoice));
router.post('/invoices/:id/cancel', requireStaff, requirePermission('approve'), asyncHandler(SalesController.cancelInvoice));
router.post('/invoices/:id/return', requireStaff, requirePermission('approve'), asyncHandler(SalesController.returnInvoice));

router.get('/non-stock-orders', requireStaff, asyncHandler(SalesController.listNonStockOrders));
router.patch('/non-stock-orders/:id/status', requireStaff, requirePermission('update'), asyncHandler(SalesController.updateNonStockOrderStatus));
router.post('/non-stock-orders/:id/link-stock', requireStaff, requirePermission('update'), asyncHandler(SalesController.linkNonStockOrderStock));

router.get('/quotations', requireStaff, asyncHandler(SalesController.listQuotations));
router.post('/quotations', requireStaff, requirePermission('create'), asyncHandler(SalesController.createQuotation));
router.patch('/quotations/:id/status', requireStaff, requirePermission('update'), asyncHandler(SalesController.updateQuotationStatus));

router.get('/old-gold', requireStaff, asyncHandler(SalesController.listOldGold));
router.post('/old-gold', requireStaff, requirePermission('create'), asyncHandler(SalesController.createOldGold));

router.get('/payments', requireStaff, asyncHandler(SalesController.listPayments));
router.post('/payments', requireStaff, requirePermission('create'), asyncHandler(SalesController.createPayment));

export default router;
