import { Router } from 'express';
import * as loans from '../controllers/loanController.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { repaymentSchema } from '../validators/schemas.js';
import { financialLimiter } from '../middleware/rateLimits.js';

const router = Router();
router.use(authenticate);

router.post('/:loanId/repayments', validate(repaymentSchema), financialLimiter, loans.repay);

export default router;
