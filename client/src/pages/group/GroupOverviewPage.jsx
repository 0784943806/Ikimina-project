import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, BadgeCheck, Building2, HandCoins, Landmark, ReceiptText, Users, Wallet } from 'lucide-react';
import { Badge, Button, Card, CardBody, CardHeader, EmptyState, ErrorState, PageHeader, PageLoader, ProgressBar, StatCard } from '../../components/ui.jsx';
import TrendChart from '../../components/charts/TrendChart.jsx';
import { useApi } from '../../lib/useApi.js';
import { useAuth } from '../../context/AuthContext.jsx';
import api, { apiData } from '../../api/client.js';
import { formatDate, formatMonth, formatRwf, humanize, transactionLabel } from '../../utils/format.js';

export default function GroupOverviewPage() {
  const { group } = useAuth();
  const { t } = useTranslation();
  const overview = useApi(() => apiData(api.get(`/groups/${group.id}`)), [group.id]);
  const dashboard = useApi(() => apiData(api.get(`/groups/${group.id}/dashboard`)), [group.id]);

  if (overview.loading || dashboard.loading) return <PageLoader label={t('groupOverview.loading')} />;
  if (overview.error) return <ErrorState error={overview.error} onRetry={overview.reload} />;
  if (dashboard.error) return <ErrorState error={dashboard.error} onRetry={dashboard.reload} />;

  const info = overview.data;
  const live = dashboard.data;
  const rules = info.group;
  const trend = (live.trendMonths || []).map((month, index) => ({
    month,
    contributions: live.contributionTrend?.[index] || 0,
    repayments: live.repaymentTrend?.[index] || 0
  }));
  const contributionPct = live.contribution.totalMembers ? Math.round((live.contribution.paidCount / live.contribution.totalMembers) * 100) : 0;

  return (
    <div>
      <PageHeader
        title={rules.name}
        description={rules.description || t('groupOverview.adminOverview')}
        actions={
          <>
            <Link to="/group/compliance"><Button variant="secondary"><BadgeCheck className="h-4 w-4" /> {t('groupOverview.compliance')}</Button></Link>
            <Link to="/group/loans"><Button><HandCoins className="h-4 w-4" /> {t('groupOverview.loanApprovals')}</Button></Link>
          </>
        }
      >
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Badge status={rules.status} />
          {live.role ? <Badge status="approved">{humanize(live.role)}</Badge> : null}
          {rules.frozenReason ? <span className="text-xs text-red-600">{t('groupOverview.frozenReason', { reason: rules.frozenReason })}</span> : null}
        </div>
      </PageHeader>

      {rules.status === 'frozen' ? (
        <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {t('groupOverview.frozenNotice')}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t('groupOverview.activeMembers')} value={info.memberCount} icon={Users} tone="blue" hint={t('groupOverview.adminCount', { count: info.adminCount })} />
        <StatCard label={t('groupOverview.lifetimeContributions')} value={formatRwf(info.lifetimeContributions)} icon={HandCoins} tone="emerald" hint={t('groupOverview.paymentCount', { count: info.contributionCount })} />
        <StatCard label={t('groupOverview.poolBalance')} value={formatRwf(rules.poolBalance)} icon={Landmark} tone="slate" />
        <StatCard label={t('groupOverview.outstandingLoans')} value={formatRwf(live.loans.outstanding)} icon={ReceiptText} tone={live.loans.outstanding ? 'amber' : 'slate'} hint={t('groupOverview.activeCount', { count: live.loans.active })} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title={t('groupOverview.activityTitle')} description={t('groupOverview.activityDesc')} />
          <CardBody>
            <TrendChart
              data={trend}
              series={[
                { key: 'contributions', name: t('groupOverview.contributionsSeries'), color: '#2563eb' },
                { key: 'repayments', name: t('groupOverview.repaymentsSeries'), color: '#10b981' }
              ]}
            />
          </CardBody>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title={t('groupOverview.currentPeriod')} description={formatMonth(live.contribution.periodKey)} />
            <CardBody>
              <div className="flex items-end justify-between">
                <div>
                  <p className="text-2xl font-bold text-slate-900">{live.contribution.paidCount}<span className="text-base font-medium text-slate-400"> / {live.contribution.totalMembers}</span></p>
                  <p className="text-xs text-slate-500">{t('groupOverview.membersPaid', { amount: formatRwf(live.contribution.amount) })}</p>
                </div>
                <span className={`text-sm font-bold ${contributionPct === 100 ? 'text-emerald-600' : 'text-blue-600'}`}>{contributionPct}%</span>
              </div>
              <div className="mt-3"><ProgressBar value={live.contribution.paidCount} max={live.contribution.totalMembers} tone={contributionPct === 100 ? 'emerald' : 'blue'} /></div>
              <div className="mt-3 flex justify-between text-sm">
                <span className="text-slate-500">{t('groupOverview.behind')}</span>
                <span className="font-semibold text-slate-900">{live.contribution.behindCount}</span>
              </div>
              <div className="mt-1 flex justify-between text-sm">
                <span className="text-slate-500">{t('groupOverview.dueDate')}</span>
                <span className="text-slate-700">{formatDate(live.contribution.dueDate, { withTime: false })}</span>
              </div>
              <Link to="/group/compliance" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-blue-600">
                {t('groupOverview.viewCompliance')} <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('groupOverview.groupRules')} />
            <CardBody className="space-y-2 text-sm">
              <div className="flex justify-between"><span className="text-slate-500">{t('groupOverview.contribution')}</span><span className="font-medium text-slate-800">{formatRwf(rules.contributionAmount)} {t(`common.${rules.contributionFrequency}`, { defaultValue: rules.contributionFrequency })}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">{t('groupOverview.interest')}</span><span className="font-medium text-slate-800">{t('groupOverview.flat', { rate: rules.interestRatePct })}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">{t('groupOverview.loanCap')}</span><span className="font-medium text-slate-800">{t('groupOverview.loanCapValue', { multiplier: rules.maxLoanMultiplier })}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">{t('groupOverview.term')}</span><span className="font-medium text-slate-800">{t('groupOverview.days', { count: rules.loanTermDays })}</span></div>
              <Link to="/group/settings" className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-blue-600">{t('groupOverview.editRules')} <ArrowRight className="h-3.5 w-3.5" /></Link>
            </CardBody>
          </Card>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title={t('groupOverview.loanPortfolio')} description={t('groupOverview.loanPortfolioDesc')} action={<Link to="/group/loans" className="text-sm font-semibold text-blue-600">{t('groupOverview.review')}</Link>} />
          <CardBody className="grid grid-cols-2 gap-4">
            <div className="rounded-lg bg-amber-50 px-4 py-3"><p className="text-xs font-semibold uppercase tracking-wide text-amber-600">{t('groupOverview.pending')}</p><p className="mt-1 text-2xl font-bold text-amber-900">{live.loans.pending}</p></div>
            <div className="rounded-lg bg-blue-50 px-4 py-3"><p className="text-xs font-semibold uppercase tracking-wide text-blue-600">{t('groupOverview.active')}</p><p className="mt-1 text-2xl font-bold text-blue-900">{live.loans.active}</p></div>
            <div className="col-span-2 rounded-lg bg-slate-50 px-4 py-3"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t('groupOverview.loanStatusCounts')}</p><p className="mt-1 text-sm text-slate-700">{Object.entries(info.loansByStatus || {}).map(([key, value]) => `${humanize(key)}: ${value}`).join(' · ') || t('groupOverview.noLoans')}</p></div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title={t('groupOverview.recentActivity')} description={t('groupOverview.recentActivityDesc')} action={<Link to="/group/pool" className="text-sm font-semibold text-blue-600">{t('groupOverview.pool')}</Link>} />
          {live.recentTransactions?.length ? (
            <div className="divide-y divide-slate-100">
              {live.recentTransactions.slice(0, 6).map((txn) => (
                <div key={txn._id} className="flex items-center justify-between px-5 py-3">
                  <div>
                    <p className="text-sm font-medium text-slate-800">{transactionLabel(txn.type)}</p>
                    <p className="text-xs text-slate-500">{formatDate(txn.createdAt)}</p>
                  </div>
                  <span className="text-sm font-semibold text-slate-900">{formatRwf(txn.amount)}</span>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState icon={Building2} title={t('groupOverview.noActivity')} description={t('groupOverview.noActivityDesc')} />
          )}
        </Card>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link to="/group/members"><Card className="p-4 hover:border-blue-200"><div className="flex items-center gap-3"><Users className="h-5 w-5 text-blue-600" /><div><p className="text-sm font-semibold text-slate-900">{t('nav.members')}</p><p className="text-xs text-slate-500">{t('groupOverview.membersCardDesc')}</p></div></div></Card></Link>
        <Link to="/group/pool"><Card className="p-4 hover:border-blue-200"><div className="flex items-center gap-3"><Wallet className="h-5 w-5 text-emerald-600" /><div><p className="text-sm font-semibold text-slate-900">{t('nav.groupPool')}</p><p className="text-xs text-slate-500">{t('groupOverview.poolCardDesc')}</p></div></div></Card></Link>
        <Link to="/group/reports"><Card className="p-4 hover:border-blue-200"><div className="flex items-center gap-3"><ReceiptText className="h-5 w-5 text-amber-600" /><div><p className="text-sm font-semibold text-slate-900">{t('groupOverview.reportsCard')}</p><p className="text-xs text-slate-500">{t('groupOverview.reportsCardDesc')}</p></div></div></Card></Link>
        <Link to="/group/settings"><Card className="p-4 hover:border-blue-200"><div className="flex items-center gap-3"><Landmark className="h-5 w-5 text-slate-600" /><div><p className="text-sm font-semibold text-slate-900">{t('groupOverview.settingsCard')}</p><p className="text-xs text-slate-500">{t('groupOverview.settingsCardDesc')}</p></div></div></Card></Link>
      </div>
    </div>
  );
}
