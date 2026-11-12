import { Router } from 'express';
import * as transactions from '../controllers/transactionController.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { transactionQuerySchema } from '../validators/schemas.js';

const router = Router();
router.use(authenticate);

router.get('/me', validate(transactionQuerySchema, 'query'), transactions.myTransactions);
router.get('/:transactionId', transactions.detail);

export default router;
