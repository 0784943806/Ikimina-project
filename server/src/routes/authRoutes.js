import { Router } from 'express';
import * as auth from '../controllers/authController.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { authLimiter } from '../middleware/rateLimits.js';
import { registerSchema, loginSchema, profileSchema, passwordSchema } from '../validators/schemas.js';

const router = Router();

router.post('/register', authLimiter, validate(registerSchema), auth.register);
router.post('/login', authLimiter, validate(loginSchema), auth.login);
router.post('/logout', authenticate, auth.logout);
router.get('/me', authenticate, auth.me);
router.patch('/me', authenticate, validate(profileSchema), auth.updateMe);
router.post('/password', authenticate, validate(passwordSchema), auth.updatePassword);

export default router;
