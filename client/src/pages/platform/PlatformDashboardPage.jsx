import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Activity, Building2, Flag, Landmark, ScrollText, ShieldCheck, Users, Wallet } from 'lucide-react';
import { Card, CardBody, CardHeader, ErrorState, PageHeader, PageLoader, StatCard } from '../../components/ui.jsx';
import { useApi } from '../../lib/useApi.js';
import api, { apiData } from '../../api/client.js';
import { formatDate, formatRwf, humanize } from '../../utils/format.js';

export default function PlatformDashboardPage() {
  const { t } = useTranslation();
  const { data, loading, error, reload } = useApi(() => apiData(api.get('/admin/stats')), []);

  if (loading) return <PageLoader label={t('platform.dashboard.loading')} />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const groupStatuses = Object.entries(data.groupStatuses || {});
  const userStatuses = Object.entries(data.userStatuses || {});
  const totalGroups = groupStatuses.reduce((sum, [, value]) => sum + value, 0) || 1;
  const totalUsers = userStatuses.reduce((sum, [, value]) => sum + value, 0) || 1;

  return (
    <div>
      <PageHeader title={t('platform.dashboard.title')} description={t('platform.dashboard.description')} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t('platform.dashboard.totalUsers')} value={data.totalUsers} icon={Users} tone="blue" hint={t('platform.dashboard.blockedCount', { count: data.userStatuses?.blocked || 0 })} />
        <StatCard label={t('platform.dashboard.savingsGroups')} value={data.totalGroups} icon={Building2} tone="emerald" hint={t('platform.dashboard.activeCount', { count: data.activeGroups })} />
        <StatCard label={t('platform.dashboard.moneyInPools')} value={formatRwf(data.totalMoneyInPools)} icon={Landmark} tone="slate" hint={t('platform.dashboard.ledgerDerived')} />
        <StatCard label={t('platform.dashboard.openReports')} value={data.openProblemReports} icon={Flag} tone={data.openProblemReports ? 'amber' : 'slate'} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader title={t('platform.dashboard.groupsByStatus')} description={t('platform.dashboard.activeMemberships', { count: data.totalMembers })} />
          <CardBody className="space-y-3">
            {groupStatuses.length ? groupStatuses.map(([status, count]) => (
              <div key={status}>
                <div className="mb-1 flex justify-between text-sm"><span className="text-slate-600">{humanize(status)}</span><span className="font-semibold text-slate-900">{count}</span></div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                  <div className={`h-full rounded-full ${status === 'active' ? 'bg-emerald-500' : 'bg-red-400'}`} style={{ width: `${Math.round((count / totalGroups) * 100)}%` }} />
                </div>
              </div>
            )) : <p className="text-sm text-slate-500">{t('platform.dashboard.noGroups')}</p>}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title={t('platform.dashboard.usersByStatus')} description={t('platform.dashboard.registeredAccounts', { count: data.totalUsers })} />
          <CardBody className="space-y-3">
            {userStatuses.map(([status, count]) => (
              <div key={status}>
                <div className="mb-1 flex justify-between text-sm"><span className="text-slate-600">{humanize(status)}</span><span className="font-semibold text-slate-900">{count}</span></div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                  <div className={`h-full rounded-full ${status === 'active' ? 'bg-blue-500' : 'bg-red-400'}`} style={{ width: `${Math.round((count / totalUsers) * 100)}%` }} />
                </div>
              </div>
            ))}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title={t('platform.dashboard.operations')} description={t('platform.dashboard.quickAccess')} />
          <CardBody className="space-y-3">
            <Link to="/admin/users" className="flex items-center justify-between rounded-lg border border-slate-200 px-4 py-3 text-sm hover:border-blue-200">
              <span className="flex items-center gap-2 font-medium text-slate-700"><Users className="h-4 w-4 text-blue-600" /> {t('platform.dashboard.manageUsers')}</span>
              <span className="text-slate-400">{data.totalUsers}</span>
            </Link>
            <Link to="/admin/groups" className="flex items-center justify-between rounded-lg border border-slate-200 px-4 py-3 text-sm hover:border-blue-200">
              <span className="flex items-center gap-2 font-medium text-slate-700"><Building2 className="h-4 w-4 text-emerald-600" /> {t('platform.dashboard.manageGroups')}</span>
              <span className="text-slate-400">{data.totalGroups}</span>
            </Link>
            <Link to="/admin/problem-reports" className="flex items-center justify-between rounded-lg border border-slate-200 px-4 py-3 text-sm hover:border-blue-200">
              <span className="flex items-center gap-2 font-medium text-slate-700"><Flag className="h-4 w-4 text-amber-600" /> {t('platform.dashboard.problemReports')}</span>
              <span className="text-slate-400">{t('platform.dashboard.openCount', { count: data.openProblemReports })}</span>
            </Link>
            <Link to="/admin/audit" className="flex items-center justify-between rounded-lg border border-slate-200 px-4 py-3 text-sm hover:border-blue-200">
              <span className="flex items-center gap-2 font-medium text-slate-700"><ShieldCheck className="h-4 w-4 text-slate-600" /> {t('platform.dashboard.auditTrail')}</span>
              <span className="text-slate-400">{t('platform.dashboard.recentCount', { count: data.recentAudit?.length || 0 })}</span>
            </Link>
          </CardBody>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader
          title={t('platform.dashboard.recentActivity')}
          description={t('platform.dashboard.recentActivityDesc')}
          action={<Link to="/admin/audit" className="text-sm font-semibold text-blue-600">{t('platform.dashboard.viewAll')}</Link>}
        />
        {data.recentAudit?.length ? (
          <div className="divide-y divide-slate-100">
            {data.recentAudit.map((entry) => (
              <div key={entry._id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-500"><Activity className="h-4 w-4" /></span>
                  <div>
                    <p className="text-sm font-medium text-slate-800">{entry.action}</p>
                    <p className="text-xs text-slate-500">{entry.actor?.name || t('common.system')} · {entry.reason || t('platform.dashboard.noReason')}</p>
                  </div>
                </div>
                <span className="text-xs text-slate-400">{formatDate(entry.createdAt)}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="px-5 py-8 text-center text-sm text-slate-500">{t('platform.dashboard.noActions')}</div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1"><ScrollText className="h-3.5 w-3.5" /> {t('platform.dashboard.ledgerEntries', { count: data.allTimeLedgerCount })}</span>
          <span className="inline-flex items-center gap-1"><Wallet className="h-3.5 w-3.5" /> {t('platform.dashboard.poolVerified')}</span>
        </div>
      </Card>
    </div>
  );
}
