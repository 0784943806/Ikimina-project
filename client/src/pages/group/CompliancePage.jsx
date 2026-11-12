import { AlertTriangle, CheckCircle2, HandCoins, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Badge, Card, CardHeader, EmptyState, ErrorState, PageHeader, PageLoader, ProgressBar, StatCard } from '../../components/ui.jsx';
import { useApi } from '../../lib/useApi.js';
import { useAuth } from '../../context/AuthContext.jsx';
import api, { apiData } from '../../api/client.js';
import { formatDate, formatMonth, formatRwf } from '../../utils/format.js';

export default function CompliancePage() {
  const { t } = useTranslation();
  const { group } = useAuth();
  const { data, loading, error, reload } = useApi(() => apiData(api.get(`/groups/${group.id}/contributions/compliance`)), [group.id]);

  if (loading) return <PageLoader label={t('compliance.loading')} />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const behind = data.members.filter((member) => !member.paid);
  const completion = data.totalMembers ? Math.round((data.paidCount / data.totalMembers) * 100) : 0;

  return (
    <div>
      <PageHeader title={t('compliance.title')} description={t('compliance.description', { month: formatMonth(data.period.periodKey) })} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t('compliance.paidThisPeriod')} value={`${data.paidCount} / ${data.totalMembers}`} icon={CheckCircle2} tone="emerald" hint={t('compliance.complete', { percent: completion })} />
        <StatCard label={t('compliance.behind')} value={data.behindCount} icon={AlertTriangle} tone={data.behindCount ? 'amber' : 'slate'} hint={t('compliance.behindHint')} />
        <StatCard label={t('compliance.collected')} value={formatRwf(data.totalCollectedThisPeriod)} icon={HandCoins} tone="blue" />
        <StatCard label={t('compliance.lifetime')} value={formatRwf(data.lifetimeContributions)} icon={Users} tone="slate" hint={t('compliance.payments', { count: data.lifetimeContributionCount })} />
      </div>

      <Card className="mt-6">
        <CardHeader
          title={t('compliance.collection', { month: formatMonth(data.period.periodKey) })}
          description={t('compliance.collectionDesc', { date: formatDate(data.period.dueDate, { withTime: false }), amount: formatRwf(data.period.amount) })}
          action={<Link to="/group/loans" className="text-sm font-semibold text-blue-600">{t('compliance.loanApprovals')}</Link>}
        />
        <div className="px-5 pt-5">
          <ProgressBar value={data.paidCount} max={data.totalMembers} tone={completion === 100 ? 'emerald' : 'blue'} />
        </div>
        <div className="table-shell mt-5 rounded-none border-0">
          <table className="table-base">
            <thead>
              <tr>
                <th>{t('compliance.member')}</th>
                <th>{t('compliance.role')}</th>
                <th>{t('compliance.status')}</th>
                <th>{t('compliance.paidOn')}</th>
                <th className="text-right">{t('compliance.amount')}</th>
              </tr>
            </thead>
            <tbody>
              {data.members.map((member) => (
                <tr key={member.membershipId}>
                  <td>
                    <p className="text-sm font-medium text-slate-900">{member.user?.name || t('common.unknownMember')}</p>
                    <p className="text-xs text-slate-500">{member.user?.email}</p>
                  </td>
                  <td>
                    <Badge status={member.role === 'admin' ? 'approved' : 'member'}>{member.role === 'admin' ? t('common.admin') : t('common.member')}</Badge>
                  </td>
                  <td>{member.paid ? <Badge status="active">{t('compliance.paid')}</Badge> : <Badge status="pending_approval">{t('compliance.notPaid')}</Badge>}</td>
                  <td className="text-sm text-slate-500">{member.paid ? formatDate(member.paidAt) : '—'}</td>
                  <td className="text-right text-sm font-semibold text-slate-900">{member.paid ? formatRwf(member.amount) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {behind.length ? (
        <Card className="mt-6 border-amber-200">
          <CardHeader title={t('compliance.followUp')} description={t('compliance.followUpDesc')} />
          <div className="divide-y divide-slate-100">
            {behind.map((member) => (
              <div key={member.membershipId} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                <div>
                  <p className="text-sm font-medium text-slate-900">{member.user?.name}</p>
                  <p className="text-xs text-slate-500">{member.user?.email}</p>
                </div>
                <span className="text-sm font-semibold text-amber-700">{t('compliance.dueAmount', { amount: formatRwf(data.period.amount) })}</span>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      <Card className="mt-6">
        <CardHeader title={t('compliance.recentPayments')} description={t('compliance.recentPaymentsDesc')} />
        {data.history?.length ? (
          <div className="table-shell rounded-none border-0">
            <table className="table-base">
              <thead>
                <tr>
                  <th>{t('compliance.member')}</th>
                  <th>{t('common.period')}</th>
                  <th>{t('compliance.paidOn')}</th>
                  <th className="text-right">{t('compliance.amount')}</th>
                </tr>
              </thead>
              <tbody>
                {data.history.map((item) => (
                  <tr key={item._id}>
                    <td className="text-sm font-medium text-slate-800">{item.member?.name || t('common.member')}</td>
                    <td className="text-sm text-slate-500">{formatMonth(item.periodKey)}</td>
                    <td className="text-sm text-slate-500">{formatDate(item.paidAt)}</td>
                    <td className="text-right text-sm font-semibold text-slate-900">{formatRwf(item.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title={t('compliance.noPayments')} description={t('compliance.noPaymentsDesc')} />
        )}
      </Card>
    </div>
  );
}
