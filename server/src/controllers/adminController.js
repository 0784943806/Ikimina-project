import {
  platformStats,
  listUsers,
  listGroups,
  freezeGroup,
  blockUser,
  listProblemReports,
  updateProblemReport,
  auditTrail,
  inspectGroupLedger,
  recordAudit
} from '../services/adminService.js';
import { reverseTransaction, serializeTransaction, withTransaction } from '../services/ledgerService.js';
import { reconcileLoanState } from '../services/loanService.js';
import { paginationFromQuery, paginatedResponse, escapeRegex } from '../utils/pagination.js';
import { asyncHandler } from '../middleware/validate.js';
import { serializeProblemReport, serializeGroup } from '../utils/serialize.js';

export const stats = asyncHandler(async (req, res) => {
  res.json({ success: true, data: await platformStats() });
});

export const users = asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginationFromQuery(req.query);
  const search = req.query.search ? escapeRegex(req.query.search) : '';
  const { items, total } = await listUsers({ search, skip, limit });
  res.json({ success: true, data: paginatedResponse(items, total, { page, limit }) });
});

export const groups = asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginationFromQuery(req.query);
  const search = req.query.search ? escapeRegex(req.query.search) : '';
  const { items, total } = await listGroups({ search, skip, limit });
  res.json({ success: true, data: paginatedResponse(items, total, { page, limit }) });
});

export const freeze = asyncHandler(async (req, res) => {
  const group = await freezeGroup(req.user, req.params.groupId, {
    frozen: req.body.frozen,
    reason: req.body.reason,
    ip: req.ip
  });
  res.json({ success: true, data: serializeGroup(group, { includeInviteCode: true }) });
});

export const block = asyncHandler(async (req, res) => {
  const user = await blockUser(req.user, req.params.userId, {
    blocked: req.body.blocked,
    reason: req.body.reason,
    ip: req.ip
  });
  res.json({ success: true, data: user.toSafeJSON() });
});

export const problemReports = asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginationFromQuery(req.query);
  const { items, total } = await listProblemReports({ status: req.query.status, skip, limit });
  res.json({ success: true, data: paginatedResponse(items.map(serializeProblemReport), total, { page, limit }) });
});

export const updateProblem = asyncHandler(async (req, res) => {
  const report = await updateProblemReport(req.user, req.params.reportId, {
    status: req.body.status,
    resolutionNotes: req.body.resolutionNotes,
    ip: req.ip
  });
  res.json({ success: true, data: serializeProblemReport(report) });
});

export const audits = asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginationFromQuery(req.query);
  const { items, total } = await auditTrail({ skip, limit });
  res.json({ success: true, data: paginatedResponse(items, total, { page, limit }) });
});

export const groupLedger = asyncHandler(async (req, res) => {
  const { group, transactions } = await inspectGroupLedger(req.params.groupId);
  res.json({
    success: true,
    data: { group: serializeGroup(group, { includeInviteCode: true }), transactions: transactions.map(serializeTransaction) }
  });
});

export const reverse = asyncHandler(async (req, res) => {
  const reversal = await withTransaction(async (session) => {
    const entry = await reverseTransaction({
      originalId: req.params.transactionId,
      initiatedBy: req.user._id,
      reason: req.body.reason,
      session
    });
    if (entry.loan) await reconcileLoanState(entry.loan, session);
    await recordAudit({
      actorId: req.user._id,
      action: 'ledger.reversed',
      targetType: 'LedgerTransaction',
      targetId: entry._id,
      reason: req.body.reason,
      metadata: { originalTransaction: req.params.transactionId },
      ip: req.ip,
      session
    });
    return entry;
  });
  res.status(201).json({ success: true, data: serializeTransaction(reversal) });
});
