import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { Group } from '../models/Group.js';
import { Membership } from '../models/Membership.js';
import { LedgerTransaction } from '../models/LedgerTransaction.js';
import { ProblemReport } from '../models/ProblemReport.js';
import { AuditLog } from '../models/AuditLog.js';
import { ApiError } from '../utils/ApiError.js';
import { withTransaction } from './ledgerService.js';

export async function recordAudit({ actorId, action, targetType, targetId = null, reason = '', metadata = {}, ip = '', session = null }) {
  const [entry] = await AuditLog.create(
    [{ actor: actorId, action, targetType, targetId, reason, metadata, ip }],
    session ? { session } : undefined
  );
  return entry;
}

export async function platformStats() {
  const [users, activeGroups, groups, memberships, poolAgg, openReports, groupStatuses, userStatuses, recentAudit] = await Promise.all([
    User.countDocuments(),
    Group.countDocuments({ status: 'active' }),
    Group.countDocuments(),
    Membership.countDocuments({ status: 'active' }),
    LedgerTransaction.aggregate([
      {
        $group: {
          _id: null,
          credits: { $sum: { $cond: [{ $eq: ['$destinationType', 'pool'] }, '$amount', 0] } },
          debits: { $sum: { $cond: [{ $eq: ['$sourceType', 'pool'] }, '$amount', 0] } }
        }
      }
    ]),
    ProblemReport.countDocuments({ status: { $in: ['open', 'in_review'] } }),
    Group.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    User.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    AuditLog.find().populate('actor', 'name email').sort({ createdAt: -1 }).limit(10)
  ]);
  const ledgerPoolTotal = (poolAgg[0]?.credits || 0) - (poolAgg[0]?.debits || 0);
  return {
    totalUsers: users,
    totalGroups: groups,
    activeGroups,
    totalMembers: memberships,
    totalMoneyInPools: ledgerPoolTotal,
    openProblemReports: openReports,
    groupStatuses: Object.fromEntries(groupStatuses.map((g) => [g._id, g.count])),
    userStatuses: Object.fromEntries(userStatuses.map((u) => [u._id, u.count])),
    recentAudit,
    allTimeLedgerCount: await LedgerTransaction.countDocuments()
  };
}

export async function listUsers({ search = '', skip, limit }) {
  const filter = search
    ? { $or: [{ name: new RegExp(search, 'i') }, { email: new RegExp(search, 'i') }] }
    : {};
  const [items, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter)
  ]);
  const memberships = await Membership.find({ user: { $in: items.map((u) => u._id) }, status: 'active' })
    .populate('group', 'name status')
    .sort({ joinedAt: 1, createdAt: 1 });
  const byUser = new Map();
  for (const membership of memberships) {
    const key = String(membership.user);
    if (!byUser.has(key)) byUser.set(key, []);
    byUser.get(key).push({
      role: membership.role,
      joinedAt: membership.joinedAt,
      group: membership.group ? { id: membership.group._id, name: membership.group.name, status: membership.group.status } : null
    });
  }
  return {
    items: items.map((u) => {
      const list = byUser.get(String(u._id)) || [];
      return {
        ...u.toSafeJSON(),
        membership: list[0] || null,
        memberships: list
      };
    }),
    total
  };
}

export async function listGroups({ search = '', skip, limit }) {
  const filter = search ? { name: new RegExp(search, 'i') } : {};
  const [items, total] = await Promise.all([
    Group.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Group.countDocuments(filter)
  ]);
  const counts = await Membership.aggregate([
    { $match: { group: { $in: items.map((g) => g._id) }, status: 'active' } },
    { $group: { _id: '$group', members: { $sum: 1 }, admins: { $sum: { $cond: [{ $eq: ['$role', 'admin'] }, 1, 0] } } } }
  ]);
  const map = new Map(counts.map((c) => [String(c._id), c]));
  return {
    items: items.map((g) => ({
      id: g._id,
      name: g.name,
      description: g.description,
      invitationCode: g.invitationCode,
      status: g.status,
      frozenReason: g.frozenReason,
      poolBalance: g.poolBalance,
      contributionAmount: g.contributionAmount,
      contributionFrequency: g.contributionFrequency,
      interestRatePct: g.interestRatePct,
      maxLoanMultiplier: g.maxLoanMultiplier,
      loanTermDays: g.loanTermDays,
      memberCount: map.get(String(g._id))?.members || 0,
      adminCount: map.get(String(g._id))?.admins || 0,
      createdAt: g.createdAt
    })),
    total
  };
}

export async function freezeGroup(actor, groupId, { frozen, reason, ip }) {
  if (!reason || reason.trim().length < 3) throw ApiError.badRequest('A reason of at least 3 characters is required for freezing or unfreezing a group.', 'REASON_REQUIRED');
  return withTransaction(async (session) => {
    const group = await Group.findById(groupId).session(session);
    if (!group) throw ApiError.notFound('Group not found.');
    group.status = frozen ? 'frozen' : 'active';
    group.frozenReason = frozen ? reason.trim() : '';
    group.frozenAt = frozen ? new Date() : null;
    await group.save({ session });
    await recordAudit({
      actorId: actor._id,
      action: frozen ? 'group.frozen' : 'group.unfrozen',
      targetType: 'Group',
      targetId: group._id,
      reason: reason.trim(),
      metadata: { groupName: group.name },
      ip,
      session
    });
    return group;
  });
}

export async function blockUser(actor, userId, { blocked, reason, ip }) {
  if (!reason || reason.trim().length < 3) throw ApiError.badRequest('A reason of at least 3 characters is required for blocking or unblocking an account.', 'REASON_REQUIRED');
  return withTransaction(async (session) => {
    const user = await User.findById(userId).session(session);
    if (!user) throw ApiError.notFound('User not found.');
    if (user.platformRole === 'platform_admin') throw new ApiError(403, 'Platform administrator accounts cannot be blocked here.', 'CANNOT_BLOCK_ADMIN');
    user.status = blocked ? 'blocked' : 'active';
    user.blockedReason = blocked ? reason.trim() : '';
    user.blockedAt = blocked ? new Date() : null;
    await user.save({ session });
    await recordAudit({
      actorId: actor._id,
      action: blocked ? 'user.blocked' : 'user.unblocked',
      targetType: 'User',
      targetId: user._id,
      reason: reason.trim(),
      metadata: { email: user.email },
      ip,
      session
    });
    return user;
  });
}

export async function listProblemReports({ status, skip, limit }) {
  const filter = status ? { status } : {};
  const [items, total] = await Promise.all([
    ProblemReport.find(filter)
      .populate('reporter', 'name email')
      .populate('group', 'name status')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    ProblemReport.countDocuments(filter)
  ]);
  return { items, total };
}

export async function updateProblemReport(actor, reportId, { status, resolutionNotes, ip }) {
  const report = await ProblemReport.findById(reportId);
  if (!report) throw ApiError.notFound('Problem report not found.');
  if (['resolved', 'rejected'].includes(status) && (!resolutionNotes || resolutionNotes.trim().length < 3)) {
    throw ApiError.badRequest('Resolution notes of at least 3 characters are required when resolving or rejecting a report.', 'RESOLUTION_NOTES_REQUIRED');
  }
  report.status = status;
  if (resolutionNotes !== undefined) report.resolutionNotes = resolutionNotes.trim();
  if (['resolved', 'rejected'].includes(status)) {
    report.resolvedBy = actor._id;
    report.resolvedAt = new Date();
  }
  await report.save();
  await recordAudit({
    actorId: actor._id,
    action: 'problem_report.updated',
    targetType: 'ProblemReport',
    targetId: report._id,
    reason: resolutionNotes?.trim() || '',
    metadata: { status },
    ip
  });
  return report;
}

export async function auditTrail({ skip, limit }) {
  const [items, total] = await Promise.all([
    AuditLog.find().populate('actor', 'name email').sort({ createdAt: -1 }).skip(skip).limit(limit),
    AuditLog.countDocuments()
  ]);
  return { items, total };
}

export async function inspectGroupLedger(groupId) {
  if (!mongoose.isValidObjectId(groupId)) throw ApiError.badRequest('Invalid group id.');
  const group = await Group.findById(groupId);
  if (!group) throw ApiError.notFound('Group not found.');
  const transactions = await LedgerTransaction.find({ group: groupId }).sort({ createdAt: -1 }).limit(500);
  return { group, transactions };
}
