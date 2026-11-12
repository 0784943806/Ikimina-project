import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  FileBarChart,
  HandCoins,
  Landmark,
  Plus,
  ReceiptText,
  Wallet
} from 'lucide-react';
import { Badge, Button, Card, CardBody, CardHeader, EmptyState, ErrorState, PageHeader, PageLoader, StatCard } from '../components/ui.jsx';
import TrendChart from '../components/charts/TrendChart.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useApi } from '../lib/useApi.js';
import api, { apiData } from '../api/client.js';
import { formatDate, formatMonth, formatRwf, humanize, idempotencyKey, transactionLabel } from '../utils/format.js';

function DetailRow({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm text-muted">{label}</span>
      <span className="text-sm font-medium text-navy">{value}</span>
    </div>
  );
}

function ActivityIcon({ inbound }) {
  const Icon = inbound ? ArrowDownLeft : ArrowUpRight;
  return (
    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${inbound ? 'bg-emerald-50 text-success' : 'bg-brand-soft text-brand'}`}>
      <Icon className="h-4 w-4" />
    </span>
  );
}

function QuickAction({ to, label, icon: Icon, tone = 'blue' }) {
  const tones = {
    blue: 'bg-brand-soft text-brand',
    emerald: 'bg-emerald-50 text-success',
    amber: 'bg-amber-50 text-warning',
    slate: 'bg-canvas text-muted'
  };
  return (
    <Link
      to={to}
      className="group flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-2.5 py-2 transition hover:border-brand-border hover:bg-brand-soft/40 focus-ring sm:gap-2.5 sm:px-3"
    >
      <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg sm:h-8 sm:w-8 ${tones[tone]}`}>
        <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
      </span>
      <span className="text-xs font-semibold leading-tight text-navy sm:text-sm">{label}</span>
    </Link>
  );
}

function ChartTotal({ label, value, tone = 'blue' }) {
  const { t } = useTranslation();
  const dots = { blue: 'bg-brand', emerald: 'bg-success' };
  const isEmpty = Number(value) === 0;
  return (
    <div className="flex items-center gap-2.5">
      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${dots[tone]}`} />
      <div>
        <p className="text-[11px] font-medium leading-none text-muted">{label}</p>
        <p className={`mt-1 text-sm font-bold tabular-nums leading-none ${isEmpty ? 'text-muted-soft' : 'text-navy'}`}>
          {isEmpty ? t('dashboard.noActivityValue') : formatRwf(value)}
        </p>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { user, group: sessionGroup, isGroupAdmin, refreshProfile } = useAuth();
  const { t } = useTranslation();
  const { data, loading, error, reload } = useApi(
    () => apiData(api.get('/dashboard/me', { params: { groupId: sessionGroup.id } })),
    [sessionGroup?.id],
    { enabled: Boolean(sessionGroup) }
  );
  const [paying, setPaying] = useState(false);

  if (loading) return <PageLoader label={t('common.loading')} />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return null;

  const contribution = data.contributionStatus;
  const group = data.group;
  const recentTransactions = data.recentTransactions || [];
  const contributionAmount = contribution?.period?.amount || 0;
  const walletCoversContribution = data.walletBalance >= contributionAmount;
  const trend = (data.contributionTrend || []).map((row) => ({
    month: row.month,
    contributions: row.contributions,
    repayments: row.repayments
  }));
  const sixMonthContributions = trend.reduce((sum, row) => sum + Number(row.contributions || 0), 0);
  const sixMonthRepayments = trend.reduce((sum, row) => sum + Number(row.repayments || 0), 0);
  const hasTrendActivity = sixMonthContributions > 0 || sixMonthRepayments > 0;

  const payNow = async () => {
    setPaying(true);
    try {
      await apiData(
        api.post(`/groups/${group.id}/contributions/pay`, {}, { headers: { 'Idempotency-Key': idempotencyKey() } })
      );
      toast.success(t('dashboard.contributionPaidToast'));
      await Promise.all([reload(), refreshProfile()]);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('dashboard.greeting', { name: user?.name?.split(' ')[0] || t('dashboard.memberFallback') })}
        description={t('dashboard.description')}
        actions={
          <Link to="/wallet/topup">
            <Button>
              <Plus className="h-4 w-4" /> {t('dashboard.topUpWallet')}
            </Button>
          </Link>
        }
      />

      <div className="grid gap-5 xl:grid-cols-3">
        <Card className="relative overflow-hidden xl:col-span-2">
          <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-brand-soft opacity-70 blur-3xl" />
          <div className="relative flex h-full flex-col p-6 lg:p-7">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
                  <Wallet className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">{t('dashboard.walletBalance')}</p>
                  <p className="mt-1 text-sm text-muted">{t('dashboard.walletHint')}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {group?.status ? <Badge status={group.status} /> : null}
                <span className="rounded-full bg-canvas px-2.5 py-0.5 text-xs font-semibold text-muted ring-1 ring-inset ring-line">
                  {humanize(group?.role)}
                </span>
              </div>
            </div>

            <p className="mt-6 text-4xl font-bold tracking-tight tabular-nums text-navy">{formatRwf(data.walletBalance)}</p>

            <div className="mt-3 flex items-center gap-2 text-sm text-muted">
              <Landmark className="h-4 w-4 shrink-0 text-brand" />
              <span className="truncate font-medium text-navy">{group?.name || '—'}</span>
            </div>

            <div className="mt-auto pt-7">
              <div className="mb-3 flex items-center justify-between gap-3">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">{t('dashboard.quickActions')}</p>
                <Link to="/wallet" className="text-xs font-semibold text-brand hover:text-brand-strong">
                  {t('nav.myWallet')}
                </Link>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <QuickAction to="/wallet/topup" label={t('wallet.topUp')} icon={Plus} tone="blue" />
                <QuickAction to="/wallet/withdraw" label={t('wallet.withdraw')} icon={ArrowUpRight} tone="slate" />
                <QuickAction to="/group/loans/request" label={t('dashboard.requestLoan')} icon={HandCoins} tone="emerald" />
                <QuickAction to="/group/reports" label={t('dashboard.reports')} icon={FileBarChart} tone="amber" />
              </div>
            </div>
          </div>
        </Card>

        <Card className="flex flex-col">
          <CardHeader
            title={t('dashboard.thisPeriod')}
            description={contribution ? formatMonth(contribution.period?.periodKey) : t('dashboard.contributionStatus')}
            action={contribution ? <Badge status={contribution.paid ? 'active' : 'pending_approval'}>{contribution.paid ? t('dashboard.paid') : t('dashboard.notPaid')}</Badge> : null}
          />
          <CardBody className="flex flex-1 flex-col">
            {contribution ? (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">{t('dashboard.amount')}</p>
                    <p className="mt-1 text-3xl font-bold tracking-tight tabular-nums text-navy">{formatRwf(contributionAmount)}</p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-canvas text-muted ring-1 ring-line">
                    <CalendarClock className="h-5 w-5" />
                  </span>
                </div>

                <div className="mt-4 space-y-2.5 rounded-xl bg-canvas px-4 py-3">
                  <DetailRow label={t('dashboard.due')} value={formatDate(contribution.period?.dueDate, { withTime: false })} />
                </div>

                <div className="mt-auto pt-5">
                  {contribution.paid ? (
                    <div className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2.5 text-sm text-emerald-700">
                      <CheckCircle2 className="h-4 w-4" /> {t('dashboard.paidOn', { date: formatDate(contribution.contribution?.paidAt, { withTime: false }) })}
                    </div>
                  ) : (
                    <Button className="w-full" loading={paying} onClick={payNow} disabled={!walletCoversContribution}>
                      <CalendarClock className="h-4 w-4" /> {t('dashboard.payContribution')}
                    </Button>
                  )}
                  {!contribution.paid && !walletCoversContribution ? (
                    <p className="mt-2 text-xs text-warning">{t('dashboard.walletBelow')}</p>
                  ) : null}
                </div>
              </>
            ) : (
              <EmptyState title={t('dashboard.noContributionPeriod')} description={t('dashboard.noContributionPeriodDesc')} />
            )}
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label={t('dashboard.totalContributed')} value={formatRwf(data.totalContributed)} icon={HandCoins} tone="emerald" hint={t('dashboard.contributionCount', { count: data.contributionCount })} />
        <StatCard label={t('dashboard.outstandingLoans')} value={formatRwf(data.activeLoanBalance)} icon={ReceiptText} tone={data.activeLoanBalance > 0 ? 'amber' : 'slate'} hint={t('dashboard.openLoanCount', { count: data.activeLoanCount })} />
        <StatCard label={t('dashboard.groupPool')} value={formatRwf(group?.poolBalance)} icon={Landmark} tone="slate" hint={group?.name} />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            title={t('dashboard.activityTitle')}
            description={t('dashboard.activityDesc')}
            action={
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                <ChartTotal label={t('dashboard.contributionsSeries')} value={sixMonthContributions} tone="blue" />
                <ChartTotal label={t('dashboard.repaymentsSeries')} value={sixMonthRepayments} tone="emerald" />
              </div>
            }
          />
          <CardBody>
            {trend.length && hasTrendActivity ? (
              <TrendChart
                data={trend}
                height={330}
                series={[
                  { key: 'contributions', name: t('dashboard.contributionsSeries'), color: '#2563EB' },
                  { key: 'repayments', name: t('dashboard.repaymentsSeries'), color: '#16A34A' }
                ]}
              />
            ) : (
              <EmptyState title={t('dashboard.noActivity')} description={t('dashboard.noActivityDesc')} />
            )}
          </CardBody>
        </Card>

        <Card className="flex flex-col">
          <CardHeader title={t('dashboard.yourGroup')} action={group?.status ? <Badge status={group.status} /> : null} />
          <CardBody className="flex flex-1 flex-col">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
                <Landmark className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-navy">{group?.name || '—'}</p>
                <p className="text-xs text-muted">{humanize(group?.role)} · {humanize(group?.status)}</p>
              </div>
            </div>

            <div className="mt-5 rounded-xl border border-line bg-canvas px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">{t('dashboard.poolBalance')}</p>
              <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums text-navy">{formatRwf(group?.poolBalance)}</p>
              <p className="mt-1 text-xs text-muted">{t('dashboard.poolHint')}</p>
            </div>

            <div className="mt-auto flex flex-wrap gap-2 pt-5">
              <Link to="/group/contributions">
                <Button variant="secondary" size="sm">{t('dashboard.contributions')}</Button>
              </Link>
              {isGroupAdmin ? (
                <Link to="/group">
                  <Button variant="subtle" size="sm">
                    {t('dashboard.groupAdmin')} <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              ) : (
                <Link to="/group/reports">
                  <Button variant="subtle" size="sm">{t('dashboard.reports')}</Button>
                </Link>
              )}
            </div>
          </CardBody>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <CardHeader
          title={t('dashboard.recentActivity')}
          description={t('dashboard.recentActivityDesc')}
          action={
            <Link to="/transactions" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:text-brand-strong">
              {t('dashboard.viewAll')} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          }
        />
        {recentTransactions.length ? (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>{t('dashboard.transaction')}</th>
                    <th>{t('dashboard.reference')}</th>
                    <th>{t('dashboard.date')}</th>
                    <th className="text-right">{t('dashboard.amountColumn')}</th>
                  </tr>
                </thead>
                <tbody>
                  {recentTransactions.map((txn) => {
                    const inbound = txn.destinationType === 'wallet';
                    return (
                      <tr key={txn.id}>
                        <td>
                          <div className="flex items-center gap-2.5">
                            <ActivityIcon inbound={inbound} />
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-navy">{transactionLabel(txn.type)}</p>
                              {txn.description ? <p className="max-w-[280px] truncate text-xs text-muted">{txn.description}</p> : null}
                            </div>
                          </div>
                        </td>
                        <td className="font-mono text-xs text-muted">{txn.reference}</td>
                        <td className="text-sm text-muted">{formatDate(txn.createdAt)}</td>
                        <td className={`text-right text-sm font-semibold tabular-nums ${inbound ? 'text-success' : 'text-navy'}`}>
                          {inbound ? '+' : '−'}{formatRwf(txn.amount)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-line-soft md:hidden">
              {recentTransactions.map((txn) => {
                const inbound = txn.destinationType === 'wallet';
                return (
                  <div key={txn.id} className="flex items-center gap-3 px-5 py-3.5">
                    <ActivityIcon inbound={inbound} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-navy">{transactionLabel(txn.type)}</p>
                      {txn.description ? <p className="truncate text-xs text-muted">{txn.description}</p> : null}
                      <p className="truncate font-mono text-[11px] text-muted">{txn.reference}</p>
                      <p className="text-xs text-muted">{formatDate(txn.createdAt)}</p>
                    </div>
                    <p className={`shrink-0 text-sm font-semibold tabular-nums ${inbound ? 'text-success' : 'text-navy'}`}>
                      {inbound ? '+' : '−'}{formatRwf(txn.amount)}
                    </p>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <EmptyState icon={ReceiptText} title={t('dashboard.noTransactions')} description={t('dashboard.noTransactionsDesc')} />
        )}
      </Card>
    </div>
  );
}
