import { LedgerTransaction } from '../models/LedgerTransaction.js';
import { Membership } from '../models/Membership.js';
import { serializeTransaction } from '../services/ledgerService.js';
import { asyncHandler } from '../middleware/validate.js';
import { paginationFromQuery, paginatedResponse, escapeRegex } from '../utils/pagination.js';
import { ApiError } from '../utils/ApiError.js';

function buildFilter(query, base, { allowUserFilter = false } = {}) {
  const filter = { ...base };
  if (query.type) filter.type = query.type;
  if (query.reference) filter.reference = new RegExp(escapeRegex(query.reference), 'i');
  if (allowUserFilter && query.userId) filter.user = query.userId;
  if (query.from || query.to) {
    filter.createdAt = {};
    if (query.from) filter.createdAt.$gte = new Date(query.from);
    if (query.to) filter.createdAt.$lte = new Date(query.to);
  }
  return filter;
}

export const myTransactions = asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginationFromQuery(req.query);
  const filter = buildFilter(req.query, { user: req.user._id });
  if (req.query.groupId) {
    const membership = await Membership.exists({ user: req.user._id, group: req.query.groupId, status: 'active' });
    if (!membership) throw ApiError.forbidden('You are not an active member of this group.', 'NOT_GROUP_MEMBER');
    filter.group = req.query.groupId;
  }
  const [items, total] = await Promise.all([
    LedgerTransaction.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    LedgerTransaction.countDocuments(filter)
  ]);
  res.json({
    success: true,
    data: paginatedResponse(items.map(serializeTransaction), total, { page, limit })
  });
});

export const groupTransactions = asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginationFromQuery(req.query);
  const filter = buildFilter(req.query, { group: req.group._id }, { allowUserFilter: true });
  const [items, total] = await Promise.all([
    LedgerTransaction.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    LedgerTransaction.countDocuments(filter)
  ]);
  res.json({
    success: true,
    data: paginatedResponse(items.map(serializeTransaction), total, { page, limit })
  });
});

export const detail = asyncHandler(async (req, res) => {
  const txn = await LedgerTransaction.findById(req.params.transactionId);
  if (!txn) throw ApiError.notFound('Transaction not found.');
  const isOwner = String(txn.user) === String(req.user._id);
  const isPlatformAdmin = req.user.platformRole === 'platform_admin';
  let isGroupAdmin = false;
  if (txn.group) {
    isGroupAdmin = Boolean(await Membership.exists({ user: req.user._id, group: txn.group, status: 'active', role: 'admin' }));
  }
  if (!isOwner && !isGroupAdmin && !isPlatformAdmin) throw ApiError.forbidden('You do not have access to this transaction.');
  res.json({ success: true, data: serializeTransaction(txn) });
});
