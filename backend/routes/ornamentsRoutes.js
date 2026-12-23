import { Router } from 'express';
import * as OrnamentsController from '../controllers/ornamentsController.js';
import { requirePermission, requireStaff } from '../middleware/auth.js';
import { createDocumentUploader, createImageUploader } from '../middleware/upload.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

const upload = createImageUploader('ornaments', 'orn', 5);
const uploadDoc = createDocumentUploader('ornaments', 'doc', 10);

router.get('/', requireStaff, asyncHandler(OrnamentsController.list));
router.get('/next-barcode', requireStaff, asyncHandler(OrnamentsController.getNextBarcode));
router.get('/label-settings', requireStaff, asyncHandler(OrnamentsController.getLabelSettings));
router.put('/label-settings', requireStaff, requirePermission('update'), asyncHandler(OrnamentsController.saveLabelSettings));
router.post('/label-settings/reset', requireStaff, requirePermission('update'), asyncHandler(OrnamentsController.resetLabelSettings));
router.get('/lookup/:code', requireStaff, asyncHandler(OrnamentsController.lookup));
router.post('/visual-search', requireStaff, upload.single('image'), asyncHandler(OrnamentsController.visualSearch));
router.get('/:id', requireStaff, asyncHandler(OrnamentsController.getById));
router.post('/', requireStaff, requirePermission('create'), asyncHandler(OrnamentsController.create));
router.post('/:id/images', requireStaff, requirePermission('update'), upload.single('image'), asyncHandler(OrnamentsController.uploadImage));
router.patch('/:id/images/:imageId/primary', requireStaff, requirePermission('update'), asyncHandler(OrnamentsController.setPrimaryImage));
router.delete('/:id/images/:imageId', requireStaff, requirePermission('update'), asyncHandler(OrnamentsController.deleteImage));
router.post('/:id/documents', requireStaff, requirePermission('update'), uploadDoc.single('document'), asyncHandler(OrnamentsController.uploadDocument));
router.post('/:id/components', requireStaff, requirePermission('update'), asyncHandler(OrnamentsController.addComponent));
router.patch('/:id', requireStaff, requirePermission('update'), asyncHandler(OrnamentsController.update));
router.patch('/:id/status', requireStaff, requirePermission('update'), asyncHandler(OrnamentsController.updateStatus));
router.post('/:id/barcode-print', requireStaff, requirePermission('print'), asyncHandler(OrnamentsController.recordBarcodePrint));
router.get('/:id/usage', requireStaff, asyncHandler(OrnamentsController.getUsage));
router.post('/:id/archive', requireStaff, requirePermission('delete'), asyncHandler(OrnamentsController.archive));
router.delete('/:id', requireStaff, requirePermission('delete'), asyncHandler(OrnamentsController.remove));

export default router;
