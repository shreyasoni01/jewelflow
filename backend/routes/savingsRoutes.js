import { Router } from 'express';
import * as SavingsController from '../controllers/savingsController.js';
import { requirePermission, requireStaff } from '../middleware/auth.js';
import { createImageUploader } from '../middleware/upload.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
const uploadOrderPhoto = createImageUploader('orders', 'order', 5);

router.get('/accounts', requireStaff, asyncHandler(SavingsController.listAccounts));
router.post('/accounts', requireStaff, requirePermission('create'), asyncHandler(SavingsController.createAccount));
router.get('/accounts/:id', requireStaff, asyncHandler(SavingsController.getAccountDetail));
router.post('/accounts/:id/deposits', requireStaff, requirePermission('create'), asyncHandler(SavingsController.recordDeposit));
router.post('/accounts/:id/withdrawals', requireStaff, requirePermission('approve'), asyncHandler(SavingsController.recordWithdrawal));
router.get('/receipts/:receiptNo', requireStaff, asyncHandler(SavingsController.getReceipt));
router.post('/transactions/:id/reverse', requireStaff, requirePermission('approve'), asyncHandler(SavingsController.reverseTransaction));
router.get('/customers/:customerId/available', requireStaff, asyncHandler(SavingsController.getCustomerAvailable));
router.get('/customers/:customerId/statement', requireStaff, asyncHandler(SavingsController.getCustomerStatement));

// Customer Made-to-Order Jewellery Orders, Old Gold Exchange, Advances & Final Invoice
router.get('/orders', requireStaff, asyncHandler(SavingsController.listOrders));
router.get('/order-payments/:id/receipt', requireStaff, asyncHandler(SavingsController.getOrderPaymentReceipt));
router.post('/orders', requireStaff, requirePermission('create'), asyncHandler(SavingsController.createOrder));
router.get('/orders/:id', requireStaff, asyncHandler(SavingsController.getOrderDetail));
router.patch('/orders/:id', requireStaff, requirePermission('update'), asyncHandler(SavingsController.updateOrder));
router.post('/orders/:id/photo', requireStaff, requirePermission('update'), uploadOrderPhoto.single('image'), asyncHandler(SavingsController.uploadOrderPhoto));
router.post('/orders/:id/karigar-job', requireStaff, requirePermission('update'), asyncHandler(SavingsController.linkKarigarJob));
router.post('/orders/:id/old-gold', requireStaff, requirePermission('create'), asyncHandler(SavingsController.addOrderOldGold));
router.post('/orders/:id/payments', requireStaff, requirePermission('create'), asyncHandler(SavingsController.addOrderPayment));
router.patch('/orders/:id/status', requireStaff, requirePermission('update'), asyncHandler(SavingsController.updateOrderStatus));
router.post('/orders/:id/generate-invoice', requireStaff, requirePermission('create'), asyncHandler(SavingsController.generateOrderInvoice));

export default router;
