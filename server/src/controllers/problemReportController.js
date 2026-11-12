import { ProblemReport } from '../models/ProblemReport.js';
import { Membership } from '../models/Membership.js';
import { Group } from '../models/Group.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../middleware/validate.js';
import { serializeProblemReport } from '../utils/serialize.js';
import { generateReference } from '../utils/reference.js';

export const create = asyncHandler(async (req, res) => {
  const group = await Group.findById(req.body.groupId);
  if (!group) throw ApiError.notFound('Group not found.');
  const membership = await Membership.findOne({ user: req.user._id, group: group._id, status: 'active' });
  if (!membership) throw ApiError.forbidden('You can only report problems for your own group.');
  const report = await ProblemReport.create({
    reference: `PR-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    reporter: req.user._id,
    group: group._id,
    category: req.body.category,
    description: req.body.description
  });
  res.status(201).json({ success: true, data: serializeProblemReport(report) });
});

export const mine = asyncHandler(async (req, res) => {
  const reports = await ProblemReport.find({ reporter: req.user._id }).populate('group', 'name').sort({ createdAt: -1 });
  res.json({ success: true, data: reports.map(serializeProblemReport) });
});

export const detail = asyncHandler(async (req, res) => {
  const report = await ProblemReport.findById(req.params.reportId);
  if (!report) throw ApiError.notFound('Problem report not found.');
  if (String(report.reporter) !== String(req.user._id)) throw ApiError.forbidden('You can only view your own problem reports.');
  res.json({ success: true, data: serializeProblemReport(report) });
});
