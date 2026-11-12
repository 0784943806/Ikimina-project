import { Router } from 'express';
import * as notifications from '../controllers/notificationController.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

router.get('/', notifications.list);
router.patch('/read-all', notifications.readAll);
router.patch('/:notificationId/read', notifications.read);

export default router;
