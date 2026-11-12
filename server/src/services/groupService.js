import { Group } from '../models/Group.js';
import { Membership } from '../models/Membership.js';
import { User } from '../models/User.js';
import { Wallet } from '../models/Wallet.js';
import { Loan } from '../models/Loan.js';
import { LedgerTransaction } from '../models/LedgerTransaction.js';
import { ApiError } from '../utils/ApiError.js';
import { generateInvitationCode } from '../utils/reference.js';
import { ledgerAmountExpression, netLedgerTotals, withTransaction } from './ledgerService.js';

async function lockGroup(groupId, session) {
  const group = await Group.findOneAndUpdate(
    { _id: groupId },
    { $set: { updatedAt: new Date() } },
    { new: true, session }
  );
  if (!group) throw ApiError.notFound('Group not found.');
  return group;
}

export async function createGroup(user, data) {
  let invitationCode = generateInvitationCode();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const clash = await Group.findOne({ invitationCode });
    if (!clash) break;
    invitationCode = generateInvitationCode();
  }
  return withTransaction(async (session) => {
    const [group] = await Group.create(
      [
        {
          name: data.name.trim(),
          description: data.description || '',
          invitationCode,
          contributionAmount: data.contributionAmount,
          contributionFrequency: data.contributionFrequency || 'monthly',
          interestRatePct: data.interestRatePct,
          maxLoanMultiplier: data.maxLoanMultiplier,
          loanTermDays: data.loanTermDays,
          includeMemberNamesInReports: Boolean(data.includeMemberNamesInReports),
          createdBy: user._id
        }
      ],
      { session }
    );
    await Membership.create(
      [{ user: user._id, group: group._id, role: 'admin', status: 'active' }],
      { session }
    );
    return group;
  });
}

export async function joinGroup(user, code) {
  const group = await Group.findOne({ invitationCode: String(code).toUpperCase().trim() });
  if (!group) throw new ApiError(404, 'No group matches that invitation code.', 'INVALID_INVITATION_CODE');
  if (group.status !== 'active') throw new ApiError(409, 'This group is frozen and is not accepting new members.', 'GROUP_FROZEN');
  try {
    const membership = await Membership.findOneAndUpdate(
      { user: user._id, group: group._id, status: { $ne: 'active' } },
      { $set: { role: 'member', status: 'active', joinedAt: new Date() } },
      { new: true, upsert: true }
    );
    return { group, membership };
  } catch (error) {
    if (error?.code === 11000) {
      throw new ApiError(409, 'You are already an active member of this group.', 'ALREADY_IN_GROUP');
    }
    throw error;
  }
}

export async function getGroupMembers(groupId) {
  const memberships = await Membership.find({ group: groupId, status: 'active' }).populate('user', 'name email phone status createdAt').sort({ role: 1, joinedAt: 1 });
  const userIds = memberships.map((m) => m.user?._id).filter(Boolean);
  const contributionTotals = await LedgerTransaction.aggregate([
    { $match: { group: groupId, type: { $in: ['contribution', 'reversal'] }, user: { $in: userIds } } },
    { $group: { _id: '$user', total: { $sum: ledgerAmountExpression(['contribution']) } } }
  ]);
  const totalMap = new Map(contributionTotals.map((r) => [String(r._id), Math.max(0, r.total)]));
  const activeLoans = await Loan.find({ group: groupId, status: { $in: ['active', 'partially_repaid', 'overdue'] } }).select('member totalOwed');
  const repaymentSums = await LedgerTransaction.aggregate([
    { $match: { group: groupId, type: { $in: ['loan_repayment', 'reversal'] } } },
    { $group: { _id: '$loan', total: { $sum: ledgerAmountExpression(['loan_repayment']) } } }
  ]);
  const repayMap = new Map(repaymentSums.map((r) => [String(r._id), r.total]));
  const loanMap = new Map();
  for (const loan of activeLoans) {
    const remaining = Math.max(0, loan.totalOwed - Math.max(0, repayMap.get(String(loan._id)) || 0));
    loanMap.set(String(loan.member), (loanMap.get(String(loan.member)) || 0) + remaining);
  }
  return memberships.map((m) => ({
    id: m._id,
    user: m.user
      ? {
          id: m.user._id,
          name: m.user.name,
          email: m.user.email,
          phone: m.user.phone,
          status: m.user.status,
          createdAt: m.user.createdAt
        }
      : null,
    role: m.role,
    joinedAt: m.joinedAt,
    totalContributed: totalMap.get(String(m.user?._id)) || 0,
    outstandingLoanBalance: loanMap.get(String(m.user?._id)) || 0
  }));
}

export async function removeMember(actorId, groupId, targetUserId) {
  if (String(actorId) === String(targetUserId)) {
    throw new ApiError(400, 'Use the leave-group action to remove yourself.', 'CANNOT_REMOVE_SELF');
  }
  return withTransaction(async (session) => {
    await lockGroup(groupId, session);
    const target = await Membership.findOne({ user: targetUserId, group: groupId, status: 'active' }).session(session);
    if (!target) throw ApiError.notFound('Active member not found in this group.');
    if (target.role === 'admin') {
      const adminCount = await Membership.countDocuments({ group: groupId, status: 'active', role: 'admin' }).session(session);
      if (adminCount <= 1) throw new ApiError(409, 'The group must keep at least one administrator.', 'LAST_ADMIN');
    }
    const loans = await Loan.find({
      member: targetUserId,
      group: groupId,
      status: { $in: ['pending_approval', 'active', 'partially_repaid', 'overdue'] }
    }).session(session);
    if (loans.length > 0) throw new ApiError(409, 'This member has pending or outstanding loans and cannot be removed.', 'MEMBER_HAS_OPEN_LOANS');
    target.status = 'removed';
    await target.save({ session });
    return target;
  });
}

export async function leaveGroup(userId, groupId) {
  return withTransaction(async (session) => {
    await lockGroup(groupId, session);
    const membership = await Membership.findOne({ user: userId, group: groupId, status: 'active' }).session(session);
    if (!membership) throw ApiError.notFound('You are not an active member of this group.');
    if (membership.role === 'admin') {
      const adminCount = await Membership.countDocuments({ group: groupId, status: 'active', role: 'admin' }).session(session);
      if (adminCount <= 1) throw new ApiError(409, 'You are the only administrator. Promote another admin before leaving.', 'LAST_ADMIN');
    }
    const loans = await Loan.find({
      member: userId,
      group: groupId,
      status: { $in: ['pending_approval', 'active', 'partially_repaid', 'overdue'] }
    }).session(session);
    if (loans.length > 0) throw new ApiError(409, 'You have pending or outstanding loans and cannot leave the group yet.', 'MEMBER_HAS_OPEN_LOANS');
    membership.status = 'removed';
    await membership.save({ session });
    return membership;
  });
}

export async function promoteMember(groupId, targetUserId) {
  const target = await Membership.findOne({ user: targetUserId, group: groupId, status: 'active' });
  if (!target) throw ApiError.notFound('Active member not found in this group.');
  target.role = 'admin';
  await target.save();
  return target;
}

export async function demoteAdmin(actorId, groupId, targetUserId) {
  return withTransaction(async (session) => {
    await lockGroup(groupId, session);
    const target = await Membership.findOne({ user: targetUserId, group: groupId, status: 'active' }).session(session);
    if (!target) throw ApiError.notFound('Active member not found in this group.');
    if (target.role !== 'admin') throw ApiError.badRequest('This member is not a group administrator.');
    const adminCount = await Membership.countDocuments({ group: groupId, status: 'active', role: 'admin' }).session(session);
    if (adminCount <= 1) throw new ApiError(409, 'The group must keep at least one administrator.', 'LAST_ADMIN');
    target.role = 'member';
    await target.save({ session });
    return target;
  });
}

export async function updateGroupRules(group, data) {
  const allowed = [
    'name',
    'description',
    'contributionAmount',
    'contributionFrequency',
    'interestRatePct',
    'maxLoanMultiplier',
    'loanTermDays',
    'includeMemberNamesInReports'
  ];
  for (const key of allowed) {
    if (data[key] !== undefined) group[key] = data[key];
  }
  await group.save();
  return group;
}

export async function regenerateInvitationCode(group) {
  let code = generateInvitationCode();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const clash = await Group.findOne({ invitationCode: code });
    if (!clash) break;
    code = generateInvitationCode();
  }
  group.invitationCode = code;
  await group.save();
  return code;
}

export async function groupOverview(groupId) {
  const [memberCount, adminCount, contributionAgg, loanAgg] = await Promise.all([
    Membership.countDocuments({ group: groupId, status: 'active' }),
    Membership.countDocuments({ group: groupId, status: 'active', role: 'admin' }),
    netLedgerTotals({ group: groupId }, ['contribution']),
    Loan.aggregate([{ $match: { group: groupId } }, { $group: { _id: '$status', count: { $sum: 1 } } }])
  ]);
  return {
    memberCount,
    adminCount,
    lifetimeContributions: contributionAgg.total,
    contributionCount: contributionAgg.count,
    loansByStatus: Object.fromEntries(loanAgg.map((r) => [r._id, r.count]))
  };
}

export async function getActiveMemberships(userId) {
  return Membership.find({ user: userId, status: 'active' })
    .populate('group')
    .sort({ joinedAt: 1, createdAt: 1 });
}

export async function getMemberContext(userId) {
  const membership = await Membership.findOne({ user: userId, status: 'active' })
    .populate('group')
    .sort({ joinedAt: 1, createdAt: 1 });
  if (!membership) return null;
  const wallet = await Wallet.findOne({ user: userId });
  const user = await User.findById(userId);
  const contributionTotal = await netLedgerTotals(
    { group: membership.group?._id || membership.group, user: userId },
    ['contribution']
  );
  return {
    membership,
    group: membership.group,
    wallet,
    user,
    totalContributed: contributionTotal.total
  };
}
