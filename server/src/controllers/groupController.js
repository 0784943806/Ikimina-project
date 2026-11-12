import {
  createGroup,
  joinGroup,
  getGroupMembers,
  leaveGroup,
  removeMember,
  promoteMember,
  demoteAdmin,
  updateGroupRules,
  regenerateInvitationCode,
  groupOverview,
  getMemberContext,
  getActiveMemberships
} from '../services/groupService.js';
import { serializeGroup } from '../utils/serialize.js';
import { asyncHandler } from '../middleware/validate.js';
import { ApiError } from '../utils/ApiError.js';

export const create = asyncHandler(async (req, res) => {
  const group = await createGroup(req.user, req.body);
  res.status(201).json({ success: true, data: { group: serializeGroup(group, { includeInviteCode: true }), role: 'admin' } });
});

export const join = asyncHandler(async (req, res) => {
  const { group, membership } = await joinGroup(req.user, req.body.invitationCode);
  res.status(201).json({
    success: true,
    data: { group: serializeGroup(group), role: membership.role }
  });
});

export const mine = asyncHandler(async (req, res) => {
  const context = await getMemberContext(req.user._id);
  if (!context) return res.json({ success: true, data: null });
  const memberships = await getActiveMemberships(req.user._id);
  res.json({
    success: true,
    data: {
      group: serializeGroup(context.group, { includeInviteCode: context.membership.role === 'admin' }),
      role: context.membership.role,
      membershipId: context.membership._id,
      joinedAt: context.membership.joinedAt,
      totalContributed: context.totalContributed,
      walletBalance: context.wallet?.balance || 0,
      memberships: memberships
        .filter((membership) => membership.group)
        .map((membership) => ({
          id: membership._id,
          group: serializeGroup(membership.group, { includeInviteCode: membership.role === 'admin' }),
          role: membership.role,
          joinedAt: membership.joinedAt
        }))
    }
  });
});

export const details = asyncHandler(async (req, res) => {
  const overview = await groupOverview(req.group._id);
  res.json({
    success: true,
    data: {
      group: serializeGroup(req.group, { includeInviteCode: req.membership.role === 'admin' }),
      role: req.membership.role,
      ...overview
    }
  });
});

export const members = asyncHandler(async (req, res) => {
  const list = await getGroupMembers(req.group._id);
  res.json({ success: true, data: list });
});

export const updateRules = asyncHandler(async (req, res) => {
  const group = await updateGroupRules(req.group, req.body);
  res.json({ success: true, data: serializeGroup(group, { includeInviteCode: true }) });
});

export const regenerateCode = asyncHandler(async (req, res) => {
  const code = await regenerateInvitationCode(req.group);
  res.json({ success: true, data: { invitationCode: code } });
});

export const leave = asyncHandler(async (req, res) => {
  await leaveGroup(req.user._id, req.group._id);
  res.json({ success: true, data: { message: 'You left the group.' } });
});

export const remove = asyncHandler(async (req, res) => {
  await removeMember(req.user._id, req.group._id, req.params.userId);
  res.json({ success: true, data: { message: 'Member removed from the group.' } });
});

export const changeRole = asyncHandler(async (req, res) => {
  const targetId = req.params.userId;
  if (req.body.role === 'admin') {
    if (req.membership.role !== 'admin') throw ApiError.forbidden('Only administrators can promote members.');
    await promoteMember(req.group._id, targetId);
  } else {
    await demoteAdmin(req.user._id, req.group._id, targetId);
  }
  res.json({ success: true, data: { message: 'Member role updated.' } });
});
