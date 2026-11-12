import { useTranslation } from 'react-i18next';
import { ArrowDownToLine, ArrowUpFromLine, CalendarClock, Landmark, Wallet } from 'lucide-react';
import { Badge, Card, CardHeader, EmptyState, ErrorState, PageHeader, PageLoader, StatCard } from '../../components/ui.jsx';
import { useApi } from '../../lib/useApi.js';
import { useAuth } from '../../context/AuthContext.jsx';
import api, { apiData } from '../../api/client.js';
import { formatDate, formatMonth, formatRwf, transactionLabel } from '../../utils/format.js';

export default function PoolPage() {
  const { t } = useTranslation();
  const { group } = useAuth();
  const { data, loading, error, reload } = useApi(() => apiData(api.get(`/groups/${group.id}/pool`)), [group.id]);

  if (loading) return <PageLoader label={t('pool.loading')} />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const inflow = data.transactions
    .filter((txn) => txn.destinationType === 'pool')
    .reduce((sum, txn) => sum + txn.amount, 0);
  const outflow = data.transactions
    .filter((txn) => txn.sourceType === 'pool')
    .reduce((sum, txn) => sum + txn.amount, 0);

  return (
    <div>
      <PageHeader title={t('pool.title')} description={t('pool.description')} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t('pool.balance')} value={formatRwf(data.poolBalance)} icon={Landmark} tone="blue" hint={t('pool.balanceHint')} />
        <StatCard label={t('pool.inflows')} value={formatRwf(inflow)} icon={ArrowDownToLine} tone="emerald" hint={t('pool.inflowsHint')} />
        <StatCard label={t('pool.outflows')} value={formatRwf(outflow)} icon={ArrowUpFromLine} tone="amber" hint={t('pool.outflowsHint')} />
        <StatCard label={t('pool.periodsCount')} value={data.periods.length} icon={CalendarClock} tone="slate" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader title={t('pool.ledger')} description={t('pool.ledgerDesc')} />
          {data.transactions.length ? (
            <div className="table-shell rounded-none border-0">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>{t('pool.type')}</th>
                    <th>{t('pool.reference')}</th>
                    <th>{t('pool.date')}</th>
                    <th className="text-right">{t('pool.amount')}</th>
                    <th>{t('pool.direction')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.transactions.map((txn) => {
                    const inFlow = txn.destinationType === 'pool';
                    return (
                      <tr key={txn._id || txn.id}>
                        <td className="text-sm font-medium text-slate-800">{transactionLabel(txn.type)}</td>
                        <td className="font-mono text-xs text-slate-500">{txn.reference}</td>
                        <td className="text-sm text-slate-500">{formatDate(txn.createdAt)}</td>
                        <td className={`text-right text-sm font-semibold ${inFlow ? 'text-emerald-600' : 'text-amber-700'}`}>
                          {inFlow ? '+' : '−'}{formatRwf(txn.amount)}
                        </td>
                        <td><Badge status={inFlow ? 'active' : 'approved'}>{inFlow ? t('pool.intoPool') : t('pool.outOfPool')}</Badge></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState icon={Landmark} title={t('pool.noActivity')} description={t('pool.noActivityDesc')} />
          )}
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title={t('pool.periods')} description={t('pool.periodsDesc')} />
          {data.periods.length ? (
            <div className="divide-y divide-slate-100">
              {data.periods.map((period) => (
                <div key={period._id} className="px-5 py-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold text-slate-900">{formatMonth(period.periodKey)}</p>
                    <span className="text-sm font-semibold text-slate-900">{formatRwf(period.amount)}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
                    <span>{period.startDate ? formatDate(period.startDate, { withTime: false }) : '—'} → {period.endDate ? formatDate(period.endDate, { withTime: false }) : '—'}</span>
                    <span className="inline-flex items-center gap-1"><Wallet className="h-3 w-3" /> {t('pool.due')} {formatDate(period.dueDate, { withTime: false })}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState icon={CalendarClock} title={t('pool.noPeriods')} description={t('pool.noPeriodsDesc')} />
          )}
        </Card>
      </div>
    </div>
  );
}
