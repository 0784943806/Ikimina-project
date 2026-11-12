import {
  requestLoan,
  loanEligibility,
  listMyLoans,
  listGroupLoans,
  decideLoan,
  repayLoan,
  refreshOverdueStatuses
} from '../services/loanService.js';
import { asyncHandler } from '../middleware/validate.js';

export const eligibility = asyncHandler(async (req, res) => {
  const data = await loanEligibility(req.user._id, req.group);
  res.json({ success: true, data });
});

export const request = asyncHandler(async (req, res) => {
  const loan = await requestLoan(req.user, req.group, req.body);
  res.status(201).json({ success: true, data: loan });
});

export const mine = asyncHandler(async (req, res) => {
  await refreshOverdueStatuses(req.group._id);
  const loans = await listMyLoans(req.user._id, req.group._id);
  res.json({ success: true, data: loans });
});

export const groupLoans = asyncHandler(async (req, res) => {
  await refreshOverdueStatuses(req.group._id);
  const loans = await listGroupLoans(req.group._id);
  res.json({ success: true, data: loans });
});

export const decide = asyncHandler(async (req, res) => {
  const result = await decideLoan(req.user, req.params.loanId, req.body);
  res.json({ success: true, data: result });
});

export const repay = asyncHandler(async (req, res) => {
  const key = req.headers['idempotency-key'] || req.body.idempotencyKey;
  const result = await repayLoan(req.user, req.params.loanId, req.body.amount, key);
  res.status(201).json({ success: true, data: result });
});
