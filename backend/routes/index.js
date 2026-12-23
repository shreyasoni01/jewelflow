import { Router } from 'express';
import authRoutes from './authRoutes.js';
import dashboardRoutes from './dashboardRoutes.js';
import mastersRoutes from './mastersRoutes.js';
import ornamentsRoutes from './ornamentsRoutes.js';
import inventoryRoutes from './inventoryRoutes.js';
import salesRoutes from './salesRoutes.js';
import operationsRoutes from './operationsRoutes.js';
import crmRoutes from './crmRoutes.js';
import accountingRoutes from './accountingRoutes.js';
import portalRoutes from './portalRoutes.js';
import savingsRoutes from './savingsRoutes.js';
import exportRoutes from './exportRoutes.js';

const router = Router();

router.use('/auth', authRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/masters', mastersRoutes);
router.use('/ornaments', ornamentsRoutes);
router.use('/inventory', inventoryRoutes);
router.use('/sales', salesRoutes);
router.use('/operations', operationsRoutes);
router.use('/crm', crmRoutes);
router.use('/accounting', accountingRoutes);
router.use('/portal', portalRoutes);
router.use('/savings', savingsRoutes);
router.use('/exports', exportRoutes);

export default router;
