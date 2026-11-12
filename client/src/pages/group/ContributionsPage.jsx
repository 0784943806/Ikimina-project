import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CalendarClock, CheckCircle2, Clock3, HandCoins, Wallet } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Button, Card, CardBody, CardHeader, EmptyState, ErrorState, PageHeader, PageLoader, StatCard } from '../../components/ui.jsx';
import { useApi } from '../../lib/useApi.js';
import { useAuth } from '../../context/AuthContext.jsx';
import api, { apiData } from '../../api/client.js';
import { formatDate, formatMonth, formatRwf, idempotencyKey } from '../../utils/format.js';

export default function ContributionsPage() {
  const { t } = useTranslation();
  const { group, wallet, refreshProfile } = useAuth();
  const status = useApi(() => apiData(api.get(`/groups/${group.id}/contributions/me`)), [group.id]);
  const history = useApi(() => apiData(api.get(`/groups/${group.id}/contributions/me/history`)), [group.id]);
  const [paying, setPaying] = useState(false);

  if (status.loading) return <PageLoader label={t('contributions.loading')} />;
  if (status.error) return <ErrorState error={status.error} onRetry={status.reload} />;

  const data = status.data;
  const frequency = t(`common.${data.frequency}`, { defaultValue: data.frequency });
  const paidTotal = (history.data || []).reduce((sum, item) => sum + item.amount, 0);

  const pay = async () => {
    setPaying(true);
    try {
      await apiData(api.post(`/groups/${group.id}/contributions/pay`, {}, { headers: { 'Idempotency-Key': idempotencyKey() } }));
      toast.success(t('contributions.recordedToast'));
      await Promise.all([status.reload(), history.reload(), refreshProfile()]);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setPaying(false);
    }
  };

  return (
    <div>
      <PageHeader
        title={t('contributions.title')}
        description={t('contributions.description', { amount: formatRwf(data.groupContributionAmount), frequency })}
        actions={
          <Link to="/wallet/topup">
            <Button variant="secondary">
              <Wallet className="h-4 w-4" /> {t('contributions.topUpWallet')}
            </Button>
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t('contributions.contributionAmount')} value={formatRwf(data.period.amount)} icon={HandCoins} tone="blue" hint={t('contributions.cycle', { frequency })} />
        <StatCard label={t('contributions.walletBalance')} value={formatRwf(wallet?.balance)} icon={Wallet} tone="slate" />
        <StatCard label={t('contributions.paidThisPeriod')} value={data.paid ? t('common.yes') : t('common.notYet')} icon={data.paid ? CheckCircle2 : Clock3} tone={data.paid ? 'emerald' : 'amber'} hint={data.paid ? formatDate(data.contribution?.paidAt) : t('contributions.due', { date: formatDate(data.period.dueDate, { withTime: false }) })} />
        <StatCard label={t('contributions.lifetime')} value={formatRwf(paidTotal)} icon={HandCoins} tone="emerald" hint={t('contributions.payments', { count: history.data?.length || 0 })} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader title={t('contributions.currentPeriod')} description={formatMonth(data.period.periodKey)} />
          <CardBody>
            <div className="flex items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center">
              <div>
                <CalendarClock className="mx-auto h-7 w-7 text-blue-500" />
                <p className="mt-2 text-2xl font-bold text-slate-900">{formatRwf(data.period.amount)}</p>
                <p className="mt-0.5 text-xs text-slate-500">{t('contributions.due', { date: formatDate(data.period.dueDate, { withTime: false }) })}</p>
              </div>
            </div>
            <div className="mt-4">
              {data.paid ? (
                <div className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
                  <div className="flex items-center gap-2 font-semibold">
                    <CheckCircle2 className="h-4 w-4" /> {t('contributions.paid')}
                  </div>
                  <p className="mt-1 text-emerald-700/80">{t('contributions.recordedOn', { date: formatDate(data.contribution?.paidAt) })}</p>
                </div>
              ) : (
                <>
                  <Button className="w-full" size="lg" loading={paying} onClick={pay} disabled={(wallet?.balance || 0) < data.period.amount}>
                    {t('contributions.payAmount', { amount: formatRwf(data.period.amount) })}
                  </Button>
                  {(wallet?.balance || 0) < data.period.amount ? (
                    <p className="mt-2 text-center text-xs text-amber-600">{t('contributions.topUpToCover')}</p>
                  ) : null}
                </>
              )}
            </div>
          </CardBody>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title={t('contributions.history')} description={t('contributions.historyDesc')} />
          {history.loading ? (
            <PageLoader />
          ) : history.data?.length ? (
            <div className="table-shell rounded-none border-0">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>{t('contributions.period')}</th>
                    <th>{t('contributions.datePaid')}</th>
                    <th className="text-right">{t('contributions.amount')}</th>
                    <th>{t('contributions.status')}</th>
                  </tr>
                </thead>
                <tbody>
                  {history.data.map((item) => (
                    <tr key={item._id}>
                      <td className="text-sm font-medium text-slate-800">{formatMonth(item.periodKey)}</td>
                      <td className="text-sm text-slate-500">{formatDate(item.paidAt)}</td>
                      <td className="text-right text-sm font-semibold text-slate-900">{formatRwf(item.amount)}</td>
                      <td>
                        <Badge status="active">{t('common.paid')}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState icon={HandCoins} title={t('contributions.noContributions')} description={t('contributions.noContributionsDesc')} />
          )}
        </Card>
      </div>
    </div>
  );
}
