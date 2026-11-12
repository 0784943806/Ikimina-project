import { Notification } from '../models/Notification.js';
import { Membership } from '../models/Membership.js';
import { ApiError } from '../utils/ApiError.js';

export async function createReportPublishedNotifications({ report, group, session }) {
  const memberships = await Membership.find({ group: group._id, status: 'active' }).select('user').session(session).lean();
  if (!memberships.length) return [];

  const title = 'New Monthly Report';
  const message = `A new monthly financial report for ${group.name} has been published. Open it to see your group's financial performance.`;
  const link = `/reports/${report._id}`;
  const notifications = memberships.map((membership) => ({
    recipient: membership.user,
    group: group._id,
    report: report._id,
    type: 'monthly_report_published',
    title,
    message,
    link
  }));

  return Notification.insertMany(notifications, { session, ordered: true });
}

export async function listNotifications(user) {
  const [notifications, unreadCount] = await Promise.all([
    Notification.find({ recipient: user._id })
      .populate('report', 'title reportingMonth language status')
      .populate('group', 'name')
      .sort({ createdAt: -1 })
      .limit(100),
    Notification.countDocuments({ recipient: user._id, readAt: null })
  ]);
  return { notifications, unreadCount };
}

export async function markNotificationRead(user, notificationId) {
  const notification = await Notification.findOneAndUpdate(
    { _id: notificationId, recipient: user._id },
    { $set: { readAt: new Date() } },
    { new: true }
  )
    .populate('report', 'title reportingMonth language status')
    .populate('group', 'name');
  if (!notification) throw ApiError.notFound('Notification not found.');
  return notification;
}

export async function markAllNotificationsRead(user) {
  const result = await Notification.updateMany(
    { recipient: user._id, readAt: null },
    { $set: { readAt: new Date() } }
  );
  return result.modifiedCount;
}
