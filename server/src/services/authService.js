import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { Wallet } from '../models/Wallet.js';
import { Membership } from '../models/Membership.js';
import { Group } from '../models/Group.js';
import { ApiError } from '../utils/ApiError.js';
import { config } from '../config/env.js';
import { INVALID_PHONE_MESSAGE, normalizeRwandanPhone } from '../utils/phone.js';

export async function registerUser({ name, email, password, phone }) {
  const normalizedEmail = email.toLowerCase().trim();
  const exists = await User.findOne({ email: normalizedEmail });
  if (exists) throw new ApiError(409, 'An account with this email already exists.', 'EMAIL_IN_USE');
  const normalizedPhone = normalizeRwandanPhone(phone ?? '');
  if (normalizedPhone === null) throw new ApiError(400, INVALID_PHONE_MESSAGE, 'INVALID_PHONE');

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({ name: name.trim(), email: normalizedEmail, passwordHash, phone: normalizedPhone });
  await Wallet.create({ user: user._id, balance: 0 });
  return issueAuth(user);
}

export async function loginUser({ email, password }) {
  const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+passwordHash');
  if (!user) throw new ApiError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
  const matches = await bcrypt.compare(password, user.passwordHash);
  if (!matches) throw new ApiError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
  if (user.status === 'blocked') throw new ApiError(403, 'This account has been blocked by a platform administrator.', 'ACCOUNT_BLOCKED');
  return issueAuth(user);
}

export function issueAuth(user) {
  const token = jwt.sign(
    { sub: String(user._id), platformRole: user.platformRole },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );
  return { token, user: user.toSafeJSON() };
}

export function serializeMembership(membership) {
  return {
    id: membership._id,
    role: membership.role,
    joinedAt: membership.joinedAt,
    group: membership.group
      ? {
          id: membership.group._id,
          name: membership.group.name,
          status: membership.group.status,
          invitationCode: membership.role === 'admin' ? membership.group.invitationCode : undefined
        }
      : null
  };
}

export async function buildSessionProfile(user) {
  const [memberships, wallet] = await Promise.all([
    Membership.find({ user: user._id, status: 'active' })
      .populate('group')
      .sort({ joinedAt: 1, createdAt: 1 }),
    Wallet.findOne({ user: user._id })
  ]);
  const serialized = memberships.filter((membership) => membership.group).map(serializeMembership);
  return {
    user: user.toSafeJSON(),
    wallet: wallet ? { id: wallet._id, balance: wallet.balance, currency: wallet.currency } : null,
    membership: serialized[0] || null,
    memberships: serialized
  };
}

export async function updateProfile(user, { name, phone }) {
  if (name !== undefined) user.name = name.trim();
  if (phone !== undefined) {
    const normalizedPhone = normalizeRwandanPhone(phone);
    if (normalizedPhone === null) throw new ApiError(400, INVALID_PHONE_MESSAGE, 'INVALID_PHONE');
    user.phone = normalizedPhone;
  }
  await user.save();
  return user.toSafeJSON();
}

export async function changePassword(user, { currentPassword, newPassword }) {
  const full = await User.findById(user._id).select('+passwordHash');
  const matches = await bcrypt.compare(currentPassword, full.passwordHash);
  if (!matches) throw new ApiError(400, 'Current password is incorrect.', 'INVALID_CURRENT_PASSWORD');
  full.passwordHash = await bcrypt.hash(newPassword, 10);
  await full.save();
  return true;
}

export async function getMembershipGroup(userId) {
  const membership = await Membership.findOne({ user: userId, status: 'active' })
    .populate('group')
    .sort({ joinedAt: 1, createdAt: 1 });
  if (!membership) return null;
  const group = await Group.findById(membership.group._id);
  return { membership, group };
}
