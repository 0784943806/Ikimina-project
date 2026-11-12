import { Router } from 'express';
import authRoutes from './authRoutes.js';
import groupRoutes from './groupRoutes.js';
import walletRoutes from './walletRoutes.js';
import loanRoutes from './loanRoutes.js';
import transactionRoutes from './transactionRoutes.js';
import problemReportRoutes from './problemReportRoutes.js';
import reportRoutes from './reportRoutes.js';
import adminRoutes from './adminRoutes.js';
import dashboardRoutes from './dashboardRoutes.js';
import notificationRoutes from './notificationRoutes.js';

const router = Router();

router.use('/auth', authRoutes);
router.use('/groups', groupRoutes);
router.use('/wallet', walletRoutes);
router.use('/loans', loanRoutes);
router.use('/transactions', transactionRoutes);
router.use('/problem-reports', problemReportRoutes);
router.use('/monthly-reports', reportRoutes);
router.use('/notifications', notificationRoutes);
router.use('/admin', adminRoutes);
router.use('/dashboard', dashboardRoutes);

export default router;
