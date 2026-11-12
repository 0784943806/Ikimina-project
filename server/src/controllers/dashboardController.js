import mongoose from 'mongoose';
import { memberDashboard, groupDashboard, groupPoolHistory } from '../services/dashboardService.js';
import { groupOverview } from '../services/groupService.js';
import { asyncHandler } from '../middleware/validate.js';
import { ApiError } from '../utils/ApiError.js';

export const me = asyncHandler(async (req, res) => {
  const groupId = req.query.groupId;
  if (groupId && !mongoose.isValidObjectId(groupId)) throw ApiError.badRequest('Invalid group id.');
  res.json({ success: true, data: await memberDashboard(req.user, groupId || null) });
});

export const group = asyncHandler(async (req, res) => {
  const data = await groupDashboard(req.group, req.membership);
  const overview = await groupOverview(req.group._id);
  res.json({ success: true, data: { ...data, overview } });
});

export const pool = asyncHandler(async (req, res) => {
  const data = await groupPoolHistory(req.group._id);
  res.json({ success: true, data });
});
