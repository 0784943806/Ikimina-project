import rateLimit from 'express-rate-limit';
import { config } from '../config/env.js';

function limiter(windowMs, max, message) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => config.nodeEnv === 'test',
    message: { success: false, error: { message, code: 'RATE_LIMITED' } }
  });
}

export const authLimiter = limiter(15 * 60 * 1000, 30, 'Too many authentication attempts. Please try again later.');
export const financialLimiter = limiter(60 * 1000, 30, 'Too many financial requests. Please slow down.');
export const aiLimiter = limiter(60 * 60 * 1000, 20, 'AI report generation is limited. Please try again later.');
