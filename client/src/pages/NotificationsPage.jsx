import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Bell, CheckCheck, ChevronRight, FileBarChart } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button, Card, EmptyState, ErrorState, PageHeader, PageLoader } from '../components/ui.jsx';
import { useApi } from '../lib/useApi.js';
import api, { apiData } from '../api/client.js';
import { formatDate, formatMonth } from '../utils/format.js';

export default function NotificationsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data, loading, error, reload } = useApi(() => apiData(api.get('/notifications')), []);

  if (loading) return <PageLoader label={t('notifications.loading')} />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const notifications = data?.notifications || [];

  const markAllRead = async () => {
    try {
      await apiData(api.patch('/notifications/read-all'));
      toast.success(t('notifications.allReadToast'));
      window.dispatchEvent(new Event('ibimina:notifications-changed'));
      await reload();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const openNotification = async (notification) => {
    if (!notification.isRead) {
      try {
        await apiData(api.patch(`/notifications/${notification.id}/read`));
        window.dispatchEvent(new Event('ibimina:notifications-changed'));
      } catch (err) {
        toast.error(err.message);
        return;
      }
    }
    navigate(notification.link);
  };

  const notificationTitle = (notification) =>
    notification.type === 'monthly_report_published' ? t('notifications.newReport') : notification.title;
  const notificationMessage = (notification) =>
    notification.type === 'monthly_report_published'
      ? t('notifications.monthlyReportMessage', { group: notification.group?.name || '' })
      : notification.message;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={t('notifications.title')}
        description={t('notifications.description')}
        actions={
          data?.unreadCount ? (
            <Button variant="secondary" onClick={markAllRead}>
              <CheckCheck className="h-4 w-4" /> {t('notifications.markAllRead')}
            </Button>
          ) : null
        }
      />

      {notifications.length ? (
        <div className="space-y-3">
          {notifications.map((notification) => (
            <button
              key={notification.id}
              type="button"
              onClick={() => openNotification(notification)}
              className={`w-full rounded-xl border bg-white p-4 text-left transition hover:border-blue-200 hover:shadow-sm ${
                notification.isRead ? 'border-slate-200' : 'border-blue-200 bg-blue-50/40'
              }`}
            >
              <div className="flex items-start gap-3">
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                  notification.type === 'monthly_report_published' ? 'bg-blue-50 text-blue-600' : 'bg-slate-100 text-slate-500'
                }`}>
                  {notification.type === 'monthly_report_published' ? <FileBarChart className="h-5 w-5" /> : <Bell className="h-5 w-5" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-slate-900">{notificationTitle(notification)}</p>
                    {!notification.isRead ? <span className="h-2 w-2 rounded-full bg-blue-600" aria-label={t('notifications.unread')} /> : null}
                  </div>
                  <p className="mt-1 text-sm text-slate-600">{notificationMessage(notification)}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                    <span>{formatDate(notification.createdAt)}</span>
                    {notification.report?.reportingMonth ? (
                      <span>{formatMonth(notification.report.reportingMonth, notification.report.language)}</span>
                    ) : null}
                  </div>
                </div>
                <ChevronRight className="mt-2 h-4 w-4 shrink-0 text-slate-300" />
              </div>
            </button>
          ))}
        </div>
      ) : (
        <Card>
          <EmptyState icon={Bell} title={t('notifications.empty')} description={t('notifications.emptyDesc')} />
        </Card>
      )}

      <p className="mt-6 text-center text-xs text-slate-400">
        {t('notifications.footer')} <Link className="font-semibold text-blue-600" to="/group/reports">{t('notifications.reportsLink')}</Link>
      </p>
    </div>
  );
}
