import { Router } from 'express';
import * as OperationsController from '../controllers/operationsController.js';
import { requirePermission, requireStaff } from '../middleware/auth.js';
import { createImageUploader } from '../middleware/upload.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
const uploadRepairImg = createImageUploader('repairs', 'repair', 8);

router.get('/purchases', requireStaff, asyncHandler(OperationsController.listPurchases));
router.post('/purchases', requireStaff, requirePermission('create'), asyncHandler(OperationsController.createPurchase));
router.post('/purchases/po', requireStaff, requirePermission('create'), asyncHandler(OperationsController.createPurchaseOrder));
router.post('/purchases/:id/receive-qc', requireStaff, requirePermission('approve'), asyncHandler(OperationsController.receiveGrnQc));
router.get('/purchases/:id', requireStaff, asyncHandler(OperationsController.getPurchase));
router.post('/purchases/:id/return', requireStaff, requirePermission('approve'), asyncHandler(OperationsController.returnPurchase));

router.get('/karigars', requireStaff, asyncHandler(OperationsController.listKarigars));
router.post('/karigars', requireStaff, requirePermission('create'), asyncHandler(OperationsController.createKarigar));
router.post('/karigars/:id/pay', requireStaff, requirePermission('create'), asyncHandler(OperationsController.payKarigar));
router.post('/karigar-jobs', requireStaff, requirePermission('create'), asyncHandler(OperationsController.createKarigarJob));
router.post('/karigar-jobs/:id/return', requireStaff, requirePermission('update'), asyncHandler(OperationsController.returnKarigarJob));

router.get('/repairs', requireStaff, asyncHandler(OperationsController.listRepairs));
router.post('/repairs', requireStaff, requirePermission('create'), asyncHandler(OperationsController.createRepair));
router.post('/repairs/:id/images', requireStaff, requirePermission('update'), uploadRepairImg.single('image'), asyncHandler(OperationsController.uploadRepairImage));
router.patch('/repairs/:id/status', requireStaff, requirePermission('update'), asyncHandler(OperationsController.updateRepairStatus));

router.get('/hallmark', requireStaff, asyncHandler(OperationsController.listHallmark));
router.post('/hallmark', requireStaff, requirePermission('create'), asyncHandler(OperationsController.createHallmark));
router.post('/hallmark/items/:itemId/verify', requireStaff, requirePermission('approve'), asyncHandler(OperationsController.verifyHallmark));

router.get('/schemes', requireStaff, asyncHandler(OperationsController.listSchemes));
router.post('/schemes', requireStaff, requirePermission('create'), asyncHandler(OperationsController.createScheme));
router.post('/schemes/enroll', requireStaff, requirePermission('create'), asyncHandler(OperationsController.enrollScheme));
router.post('/schemes/installments/:id/pay', requireStaff, requirePermission('create'), asyncHandler(OperationsController.paySchemeInstallment));
router.post('/schemes/enrollments/:id/redeem', requireStaff, requirePermission('approve'), asyncHandler(OperationsController.redeemScheme));

router.get('/expenses', requireStaff, asyncHandler(OperationsController.listExpenses));
router.post('/expenses', requireStaff, requirePermission('create'), asyncHandler(OperationsController.createExpense));

export default router;
