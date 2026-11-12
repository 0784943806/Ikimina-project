import { Router } from 'express';
import * as admin from '../controllers/adminController.js';
import { authenticate, requirePlatformAdmin } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  freezeGroupSchema,
  blockUserSchema,
  problemReportUpdateSchema,
  reversalSchema,
  searchQuerySchema,
  problemReportQuerySchema,
  paginationQuerySchema
} from '../validators/schemas.js';

const router = Router();
router.use(authenticate, requirePlatformAdmin);

router.get('/stats', admin.stats);
router.get('/users', validate(searchQuerySchema, 'query'), admin.users);
router.get('/groups', validate(searchQuerySchema, 'query'), admin.groups);
router.get('/groups/:groupId/ledger', admin.groupLedger);
router.post('/groups/:groupId/freeze', validate(freezeGroupSchema), admin.freeze);
router.post('/users/:userId/block', validate(blockUserSchema), admin.block);
router.get('/problem-reports', validate(problemReportQuerySchema, 'query'), admin.problemReports);
router.patch('/problem-reports/:reportId', validate(problemReportUpdateSchema), admin.updateProblem);
router.get('/audit-logs', validate(paginationQuerySchema, 'query'), admin.audits);
router.post('/transactions/:transactionId/reverse', validate(reversalSchema), admin.reverse);

export default router;
