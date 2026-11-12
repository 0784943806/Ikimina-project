import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowDownLeft, ArrowDownToLine, ArrowUpFromLine, ArrowUpRight, CheckCircle2, Info, ReceiptText, Wallet } from 'lucide-react';
import { Button, Card, CardBody, CardHeader, EmptyState, ErrorState, PageHeader, PageLoader } from '../../components/ui.jsx';
import TransactionIcon from '../../components/TransactionIcon.jsx';
import { useApi } from '../../lib/useApi.js';
import api, { apiData } from '../../api/client.js';
import { formatDate, formatRwf, transactionLabel } from '../../utils/format.js';

function FlowRow({ label, value, icon: Icon, tone }) {
  const tones = {
    emerald: 'bg-emerald-50 text-success',
    amber: 'bg-amber-50 text-warning'
  };
  return (
    <div className="flex items-center gap-3">
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${tones[tone]}`}>
        <Icon className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1 text-sm text-muted">{label}</span>
      <span className="text-sm font-bold tabular-nums text-navy">{value}</span>
    </div>
  );
}

export default function WalletPage() {
  const { t } = useTranslation();
  const wallet = useApi(() => apiData(api.get('/wallet')), []);
  const history = useApi(() => apiData(api.get('/transactions/me', { params: { limit: 10 } })), []);

  if (wallet.loading) return <PageLoader label={t('wallet.loading')} />;
  if (wallet.error) return <ErrorState error={wallet.error} onRetry={wallet.reload} />;

  const data = wallet.data;
  const reconciled = Number(data.balance) === Number(data.ledgerDerivedBalance);
  const items = history.data?.items || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('wallet.title')}
        description={t('wallet.description')}
        actions={
          <>
            <Link to="/wallet/topup">
              <Button>
                <ArrowDownToLine className="h-4 w-4" /> {t('wallet.topUp')}
              </Button>
            </Link>
            <Link to="/wallet/withdraw">
              <Button variant="secondary">
                <ArrowUpFromLine className="h-4 w-4" /> {t('wallet.withdraw')}
              </Button>
            </Link>
          </>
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
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">{t('wallet.availableBalance')}</p>
                  <p className="mt-1 text-sm text-muted">{t('wallet.balanceHint')}</p>
                </div>
              </div>
              <span className="rounded-full bg-canvas px-2.5 py-0.5 text-xs font-semibold text-muted ring-1 ring-inset ring-line">
                {t('wallet.simulatedBadge')}
              </span>
            </div>

            <p className="mt-6 text-4xl font-bold tracking-tight tabular-nums text-navy sm:text-5xl">{formatRwf(data.balance)}</p>

            <div className="mt-auto grid gap-4 border-t border-line-soft pt-5 sm:grid-cols-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">{t('wallet.ledgerDerived')}</p>
                <p className="mt-1 text-lg font-bold tabular-nums text-navy">{formatRwf(data.ledgerDerivedBalance)}</p>
              </div>
              <div className="sm:text-right">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${
                    reconciled ? 'bg-emerald-50 text-success ring-emerald-200' : 'bg-amber-50 text-warning ring-amber-200'
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {reconciled ? t('wallet.reconciled') : t('wallet.ledgerMismatch')}
                </span>
                <p className="mt-1.5 text-xs text-muted">{reconciled ? t('wallet.reconciledHint') : t('wallet.ledgerMismatchHint')}</p>
              </div>
            </div>
          </div>
        </Card>

        <Card className="flex flex-col">
          <CardHeader title={t('wallet.moneyFlow')} description={t('wallet.activityCount', { count: data.transactionCount })} />
          <CardBody className="flex flex-1 flex-col">
            <div className="space-y-4">
              <FlowRow label={t('wallet.totalIn')} value={formatRwf(data.totalCredited)} icon={ArrowDownLeft} tone="emerald" />
              <FlowRow label={t('wallet.totalOut')} value={formatRwf(data.totalDebited)} icon={ArrowUpRight} tone="amber" />
            </div>
            <p className="mt-auto rounded-xl bg-canvas px-4 py-3 text-xs leading-relaxed text-muted">
              {t('wallet.ledgerDerivedHint')}
            </p>
          </CardBody>
        </Card>
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-brand-border bg-brand-soft/60 px-4 py-3 text-sm text-brand-strong">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        {t('wallet.simulatedNotice')}
      </div>

      <Card>
        <CardHeader
          title={t('wallet.activity')}
          description={t('wallet.activityCount', { count: data.transactionCount })}
          action={
            <Link to="/transactions" className="text-sm font-semibold text-brand hover:text-brand-strong">
              {t('wallet.fullHistory')}
            </Link>
          }
        />
        {history.loading ? (
          <PageLoader />
        ) : history.error ? (
          <ErrorState error={history.error} onRetry={history.reload} />
        ) : items.length ? (
          <div className="divide-y divide-line-soft">
            {items.map((txn) => {
              const inbound = txn.destinationType === 'wallet';
              return (
                <div key={txn.id} className="flex flex-wrap items-center gap-3 px-5 py-4 transition hover:bg-brand-soft/30 sm:flex-nowrap">
                  <TransactionIcon type={txn.type} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-navy">{transactionLabel(txn.type)}</p>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          inbound ? 'bg-emerald-50 text-success' : 'bg-amber-50 text-warning'
                        }`}
                      >
                        {inbound ? t('common.in') : t('common.out')}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-1 text-sm text-muted">{txn.description}</p>
                  </div>
                  <div className="ml-auto text-right">
                    <p className="text-sm font-bold tabular-nums text-navy">
                      {inbound ? '+' : '−'}
                      {formatRwf(txn.amount)}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">{formatDate(txn.createdAt)}</p>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <EmptyState
            icon={ReceiptText}
            title={t('wallet.noActivity')}
            description={t('wallet.noActivityDesc')}
            action={
              <Link to="/wallet/topup">
                <Button size="sm">{t('wallet.topUpWallet')}</Button>
              </Link>
            }
          />
        )}
      </Card>
    </div>
  );
}
