import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { Membership } from '../models/Membership.js';
import { Group } from '../models/Group.js';
import { ApiError } from '../utils/ApiError.js';
import { config } from '../config/env.js';

export async function authenticate(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) throw ApiError.unauthorized('A valid access token is required.');
    const token = header.slice(7);
    let payload;
    try {
      payload = jwt.verify(token, config.jwtSecret);
    } catch {
      throw ApiError.unauthorized('Your session is invalid or has expired. Please sign in again.');
    }
    const user = await User.findById(payload.sub);
    if (!user) throw ApiError.unauthorized('Account no longer exists.');
    if (user.status === 'blocked') throw new ApiError(403, 'This account has been blocked by a platform administrator.', 'ACCOUNT_BLOCKED');
    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

export function requirePlatformAdmin(req, res, next) {
  if (req.user?.platformRole !== 'platform_admin') {
    return next(ApiError.forbidden('Platform administrator access is required.', 'PLATFORM_ADMIN_REQUIRED'));
  }
  next();
}

export function loadMembership(param = 'groupId') {
  return async (req, res, next) => {
    try {
      const groupId = req.params[param] || req.body.groupId || req.query.groupId;
      if (!groupId) throw ApiError.badRequest('A group must be specified.');
      const group = await Group.findById(groupId);
      if (!group) throw ApiError.notFound('Group not found.');
      const membership = await Membership.findOne({ user: req.user._id, group: group._id, status: 'active' });
      if (!membership) throw ApiError.forbidden('You are not an active member of this group.', 'NOT_GROUP_MEMBER');
      req.group = group;
      req.membership = membership;
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function requireGroupAdmin(req, res, next) {
  if (req.membership?.role !== 'admin') {
    return next(ApiError.forbidden('Group administrator access is required.', 'GROUP_ADMIN_REQUIRED'));
  }
  next();
}

export function requireActiveGroup(req, res, next) {
  if (req.group?.status !== 'active') {
    return next(new ApiError(409, `This group is frozen. Reason: ${req.group.frozenReason || 'Not provided.'}`, 'GROUP_FROZEN'));
  }
  next();
}
