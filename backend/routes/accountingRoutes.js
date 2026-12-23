import { Router } from 'express';
import * as AccountingController from '../controllers/accountingController.js';
import { requirePermission, requireStaff } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.get('/accounts', requireStaff, asyncHandler(AccountingController.getAccounts));
router.get('/accounts/:code/ledger', requireStaff, asyncHandler(AccountingController.getAccountLedger));
router.get('/journals', requireStaff, asyncHandler(AccountingController.listJournals));
router.post('/journals', requireStaff, requirePermission('create'), asyncHandler(AccountingController.createManualJournal));
router.get('/statements', requireStaff, asyncHandler(AccountingController.getStatements));
router.get('/gst-summary', requireStaff, asyncHandler(AccountingController.getGstSummary));
router.get('/reports/analytics', requireStaff, asyncHandler(AccountingController.getAnalyticsReports));
router.get('/reports/schemes-and-non-stock', requireStaff, asyncHandler(AccountingController.getSchemesAndNonStockReport));
router.get('/approvals', requireStaff, asyncHandler(AccountingController.listApprovals));
router.post('/approvals/:id/decide', requireStaff, requirePermission('approve'), asyncHandler(AccountingController.decideApproval));
router.get('/audit-logs', requireStaff, asyncHandler(AccountingController.listAuditLogs));
router.get('/notifications', requireStaff, asyncHandler(AccountingController.listNotifications));
router.patch('/notifications/:id/read', requireStaff, asyncHandler(AccountingController.markNotificationRead));
router.post('/notifications/read-all', requireStaff, asyncHandler(AccountingController.readAllNotifications));
router.get('/search', requireStaff, asyncHandler(AccountingController.smartSearch));
router.post('/ai-assistant', requireStaff, asyncHandler(AccountingController.aiAssistant));
router.get('/integrations-status', requireStaff, asyncHandler(AccountingController.getIntegrationsStatus));

export default router;
