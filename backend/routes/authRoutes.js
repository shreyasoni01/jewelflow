import { Router } from 'express';
import * as AuthController from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.get('/setup-status', asyncHandler(AuthController.setupStatus));
router.post('/setup-owner', asyncHandler(AuthController.setupOwner));
router.post('/login', asyncHandler(AuthController.staffLogin));
router.post('/customer-login', asyncHandler(AuthController.customerLogin));
router.post('/demo-login', asyncHandler(AuthController.demoLogin));
router.post('/register', asyncHandler(AuthController.register));
router.post('/forgot-password', asyncHandler(AuthController.forgotPassword));
router.post('/reset-password', asyncHandler(AuthController.resetPassword));
router.post('/change-password', requireAuth, asyncHandler(AuthController.changePassword));
router.post('/customer-otp/send', asyncHandler(AuthController.sendCustomerOtp));
router.post('/customer-otp/verify', asyncHandler(AuthController.verifyCustomerOtp));
router.post('/logout', requireAuth, asyncHandler(AuthController.logout));
router.get('/me', requireAuth, asyncHandler(AuthController.me));

export default router;
