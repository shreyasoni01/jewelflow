import { Router } from 'express';
import * as MastersController from '../controllers/mastersController.js';
import { requirePermission, requireStaff } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.get('/all', requireStaff, asyncHandler(MastersController.getAll));
router.post('/categories', requireStaff, requirePermission('create'), asyncHandler(MastersController.createCategory));
router.patch('/categories/:id', requireStaff, requirePermission('update'), asyncHandler(MastersController.updateCategory));
router.post('/branches', requireStaff, requirePermission('create'), asyncHandler(MastersController.createBranch));
router.patch('/branches/:id', requireStaff, requirePermission('update'), asyncHandler(MastersController.updateBranch));
router.post('/taxes', requireStaff, requirePermission('create'), asyncHandler(MastersController.createTax));
router.patch('/taxes/:id', requireStaff, requirePermission('update'), asyncHandler(MastersController.updateTax));
router.post('/stones', requireStaff, requirePermission('create'), asyncHandler(MastersController.createStone));
router.post('/brands', requireStaff, requirePermission('create'), asyncHandler(MastersController.createBrand));
router.post('/designs', requireStaff, requirePermission('create'), asyncHandler(MastersController.createDesign));
router.post('/units', requireStaff, requirePermission('create'), asyncHandler(MastersController.createUnit));
router.post('/hsn', requireStaff, requirePermission('create'), asyncHandler(MastersController.createHsn));
router.post('/warehouse-locations', requireStaff, requirePermission('create'), asyncHandler(MastersController.createWarehouseLocation));
router.patch('/numbering/:id', requireStaff, requirePermission('update'), asyncHandler(MastersController.updateNumbering));

router.get('/dropdowns', requireStaff, asyncHandler(MastersController.listDropdowns));
router.post('/dropdowns', requireStaff, requirePermission('create'), asyncHandler(MastersController.createDropdown));
router.patch('/dropdowns/reorder', requireStaff, requirePermission('update'), asyncHandler(MastersController.reorderDropdowns));
router.patch('/dropdowns/:id/toggle', requireStaff, requirePermission('update'), asyncHandler(MastersController.toggleDropdown));
router.patch('/dropdowns/:id', requireStaff, requirePermission('update'), asyncHandler(MastersController.updateDropdown));
router.delete('/dropdowns/:id', requireStaff, requirePermission('delete'), asyncHandler(MastersController.deleteDropdown));

router.get('/demo-data/status', requireStaff, asyncHandler(MastersController.getDemoDataStatus));
router.post('/demo-data/clear', requireStaff, requirePermission('delete'), asyncHandler(MastersController.clearDemoData));

router.post('/users', requireStaff, requirePermission('approve'), asyncHandler(MastersController.createUser));
router.patch('/users/:id', requireStaff, requirePermission('approve'), asyncHandler(MastersController.updateUser));
router.patch('/roles/:id', requireStaff, requirePermission('approve'), asyncHandler(MastersController.updateRole));

router.get('/settings', requireStaff, asyncHandler(MastersController.getSettings));
router.put('/settings', requireStaff, requirePermission('update'), asyncHandler(MastersController.saveSettings));
router.get('/backup', requireStaff, requirePermission('export'), asyncHandler(MastersController.exportBackup));
router.get('/backup-sql', requireStaff, requirePermission('export'), asyncHandler(MastersController.exportSqlBackup));
router.get('/project-zip', requireStaff, requirePermission('export'), asyncHandler(MastersController.downloadProjectZip));

router.patch('/:table/:id/toggle', requireStaff, requirePermission('update'), asyncHandler(MastersController.toggleActive));

export default router;
