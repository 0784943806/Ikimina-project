import { Router } from 'express';
import * as wallet from '../controllers/walletController.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { amountSchema } from '../validators/schemas.js';
import { financialLimiter } from '../middleware/rateLimits.js';

const router = Router();
router.use(authenticate);

router.get('/', wallet.getWallet);
router.post('/topup', validate(amountSchema), financialLimiter, wallet.topup);
router.post('/withdraw', validate(amountSchema), financialLimiter, wallet.withdrawFunds);

export default router;
