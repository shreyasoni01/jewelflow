import { Router } from 'express';
import * as InventoryController from '../controllers/inventoryController.js';
import { requirePermission, requireStaff } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.get('/layers', requireStaff, asyncHandler(InventoryController.getLayers));
router.get('/valuation', requireStaff, asyncHandler(InventoryController.getValuation));
router.post('/transfers', requireStaff, requirePermission('create'), asyncHandler(InventoryController.createTransfer));
router.patch('/transfers/:id/advance', requireStaff, requirePermission('approve'), asyncHandler(InventoryController.advanceTransfer));
router.post('/audits', requireStaff, requirePermission('create'), asyncHandler(InventoryController.createAudit));
router.get('/reports', requireStaff, asyncHandler(InventoryController.getReports));
router.post('/adjustments', requireStaff, requirePermission('update'), asyncHandler(InventoryController.createAdjustment));
router.post('/stock-entry', requireStaff, requirePermission('create'), asyncHandler(InventoryController.createStockEntry));

export default router;
