import { Router } from 'express';
import * as reports from '../controllers/reportController.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { reportUpdateSchema } from '../validators/schemas.js';

const router = Router();
router.use(authenticate);

router.get('/:reportId', reports.detail);
router.put('/:reportId', validate(reportUpdateSchema), reports.update);
router.post('/:reportId/publish', reports.publish);

export default router;
