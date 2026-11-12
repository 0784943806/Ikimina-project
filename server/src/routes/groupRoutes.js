import { Router } from 'express';
import * as groups from '../controllers/groupController.js';
import * as contributions from '../controllers/contributionController.js';
import * as loans from '../controllers/loanController.js';
import * as reports from '../controllers/reportController.js';
import * as dashboard from '../controllers/dashboardController.js';
import * as transactions from '../controllers/transactionController.js';
import { authenticate, loadMembership, requireGroupAdmin } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { financialLimiter, aiLimiter } from '../middleware/rateLimits.js';
import {
  createGroupSchema,
  joinGroupSchema,
  updateRulesSchema,
  membershipRoleSchema,
  contributionPaySchema,
  loanRequestSchema,
  loanDecisionSchema,
  reportGenerateSchema,
  reportSaveSchema,
  groupLedgerQuerySchema,
  paginationQuerySchema
} from '../validators/schemas.js';

const router = Router();
router.use(authenticate);

router.post('/', validate(createGroupSchema), groups.create);
router.post('/join', validate(joinGroupSchema), groups.join);
router.get('/mine', groups.mine);

router.get('/:groupId', loadMembership('groupId'), groups.details);
router.get('/:groupId/dashboard', loadMembership('groupId'), dashboard.group);
router.get('/:groupId/members', loadMembership('groupId'), requireGroupAdmin, groups.members);
router.patch('/:groupId/rules', loadMembership('groupId'), requireGroupAdmin, validate(updateRulesSchema), groups.updateRules);
router.post('/:groupId/invite/regenerate', loadMembership('groupId'), requireGroupAdmin, groups.regenerateCode);
router.delete('/:groupId/membership', loadMembership('groupId'), groups.leave);
router.delete('/:groupId/members/:userId', loadMembership('groupId'), requireGroupAdmin, groups.remove);
router.patch('/:groupId/members/:userId/role', loadMembership('groupId'), requireGroupAdmin, validate(membershipRoleSchema), groups.changeRole);
router.get('/:groupId/pool', loadMembership('groupId'), requireGroupAdmin, dashboard.pool);

router.get('/:groupId/contributions/me', loadMembership('groupId'), contributions.myStatus);
router.post('/:groupId/contributions/pay', loadMembership('groupId'), validate(contributionPaySchema), financialLimiter, contributions.pay);
router.get('/:groupId/contributions/me/history', loadMembership('groupId'), contributions.myHistory);
router.get('/:groupId/contributions/compliance', loadMembership('groupId'), requireGroupAdmin, contributions.compliance);
router.get('/:groupId/contributions/history', loadMembership('groupId'), requireGroupAdmin, validate(paginationQuerySchema, 'query'), contributions.history);

router.get('/:groupId/loans/eligibility', loadMembership('groupId'), loans.eligibility);
router.post('/:groupId/loans', loadMembership('groupId'), validate(loanRequestSchema), financialLimiter, loans.request);
router.get('/:groupId/loans/me', loadMembership('groupId'), loans.mine);
router.get('/:groupId/loans', loadMembership('groupId'), requireGroupAdmin, loans.groupLoans);
router.post('/:groupId/loans/:loanId/decision', loadMembership('groupId'), requireGroupAdmin, validate(loanDecisionSchema), financialLimiter, loans.decide);

router.get('/:groupId/transactions', loadMembership('groupId'), requireGroupAdmin, validate(groupLedgerQuerySchema, 'query'), transactions.groupTransactions);

router.post('/:groupId/monthly-reports/generate', loadMembership('groupId'), requireGroupAdmin, validate(reportGenerateSchema), aiLimiter, reports.generate);
router.post('/:groupId/monthly-reports', loadMembership('groupId'), requireGroupAdmin, validate(reportSaveSchema), reports.save);
router.get('/:groupId/monthly-reports', loadMembership('groupId'), reports.list);

export default router;
