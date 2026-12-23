import { Router } from 'express';
import * as DashboardController from '../controllers/dashboardController.js';
import { requireStaff } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.get('/summary', requireStaff, asyncHandler(DashboardController.getSummary));

export default router;
