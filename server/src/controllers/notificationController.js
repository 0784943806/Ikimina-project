import { listNotifications, markAllNotificationsRead, markNotificationRead } from '../services/notificationService.js';
import { serializeNotification } from '../utils/serialize.js';
import { asyncHandler } from '../middleware/validate.js';

export const list = asyncHandler(async (req, res) => {
  const { notifications, unreadCount } = await listNotifications(req.user);
  res.json({
    success: true,
    data: {
      notifications: notifications.map(serializeNotification),
      unreadCount
    }
  });
});

export const read = asyncHandler(async (req, res) => {
  const notification = await markNotificationRead(req.user, req.params.notificationId);
  res.json({ success: true, data: serializeNotification(notification) });
});

export const readAll = asyncHandler(async (req, res) => {
  const updated = await markAllNotificationsRead(req.user);
  res.json({ success: true, data: { updated } });
});
