import {
  getCurrentContributionStatus,
  payContribution,
  contributionsForMember,
  contributionCompliance,
  groupContributionHistory
} from '../services/contributionService.js';
import { asyncHandler } from '../middleware/validate.js';
import { paginationFromQuery, paginatedResponse } from '../utils/pagination.js';

function keyFrom(req) {
  return req.headers['idempotency-key'] || req.body.idempotencyKey;
}

export const myStatus = asyncHandler(async (req, res) => {
  const status = await getCurrentContributionStatus(req.user, req.group);
  res.json({ success: true, data: status });
});

export const pay = asyncHandler(async (req, res) => {
  const result = await payContribution(req.user, req.group, keyFrom(req));
  res.status(201).json({ success: true, data: result });
});

export const myHistory = asyncHandler(async (req, res) => {
  const history = await contributionsForMember(req.user._id, req.group._id);
  res.json({ success: true, data: history });
});

export const compliance = asyncHandler(async (req, res) => {
  const data = await contributionCompliance(req.group);
  res.json({ success: true, data });
});

export const history = asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginationFromQuery(req.query);
  const { items, total } = await groupContributionHistory(req.group._id, { skip, limit });
  res.json({ success: true, data: paginatedResponse(items, total, { page, limit }) });
});
