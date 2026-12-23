import { Router } from 'express';
import * as PortalController from '../controllers/portalController.js';
import { requireAuth } from '../middleware/auth.js';
import { createDocumentUploader } from '../middleware/upload.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
const upload = createDocumentUploader('customer-docs', 'doc', 5);

router.get('/verify-certificate/:certNo', asyncHandler(PortalController.verifyCertificate));
router.get('/vault', requireAuth, asyncHandler(PortalController.getVault));
router.get('/invoices/:id', requireAuth, asyncHandler(PortalController.getInvoice));
router.patch('/profile', requireAuth, asyncHandler(PortalController.updateProfile));
router.patch('/notifications/:id/read', requireAuth, asyncHandler(PortalController.markNotificationRead));
router.post('/notifications/read-all', requireAuth, asyncHandler(PortalController.readAllNotifications));
router.post('/wishlist', requireAuth, asyncHandler(PortalController.toggleWishlist));
router.post('/documents', requireAuth, upload.single('file'), asyncHandler(PortalController.uploadDocument));
router.post('/feedback', requireAuth, asyncHandler(PortalController.submitFeedback));

export default router;
