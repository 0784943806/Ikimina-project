import { Router } from 'express';
import * as dashboard from '../controllers/dashboardController.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

router.get('/me', dashboard.me);

export default router;
