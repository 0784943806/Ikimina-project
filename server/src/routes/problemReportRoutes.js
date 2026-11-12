import { Router } from 'express';
import * as reports from '../controllers/problemReportController.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { problemReportSchema } from '../validators/schemas.js';

const router = Router();
router.use(authenticate);

router.post('/', validate(problemReportSchema), reports.create);
router.get('/me', reports.mine);
router.get('/:reportId', reports.detail);

export default router;
