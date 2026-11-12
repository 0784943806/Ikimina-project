import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowDownToLine, ArrowRight, ArrowUpFromLine, Info, ReceiptText, Scale, Wallet } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { Button, Card, CardBody, CardHeader, Field, Input, PageHeader, PageLoader } from '../../components/ui.jsx';
import { useApi } from '../../lib/useApi.js';
import { useAuth } from '../../context/AuthContext.jsx';
import api, { apiData } from '../../api/client.js';
import { formatNumber, formatRwf, idempotencyKey } from '../../utils/format.js';

const QUICK = [1000, 5000, 10000, 20000, 50000];

function SummaryRow({ label, value, icon: Icon }) {
  return (
    <div className="flex items-center gap-2.5">
      {Icon ? <Icon className="h-4 w-4 shrink-0 text-muted" /> : null}
      <span className="min-w-0 flex-1 text-sm text-muted">{label}</span>
      <span className="text-sm font-semibold tabular-nums text-navy">{value}</span>
    </div>
  );
}

export default function MoneyPage({ mode = 'topup' }) {
  const isTopUp = mode === 'topup';
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { refreshProfile } = useAuth();
  const wallet = useApi(() => apiData(api.get('/wallet')), []);
  const [amount, setAmount] = useState('5000');
  const [submitting, setSubmitting] = useState(false);

  if (wallet.loading) return <PageLoader />;
  const data = wallet.data;
  const balance = data?.balance || 0;
  const numericAmount = Number(amount) || 0;
  const resulting = isTopUp ? balance + numericAmount : balance - numericAmount;
  const amountError =
    !Number.isSafeInteger(numericAmount) || numericAmount <= 0
      ? t('money.enterPositive')
      : !isTopUp && numericAmount > balance
        ? t('money.enterWithinBalance')
        : '';
  const invalid = Boolean(amountError);
  const activeQuick = QUICK.includes(numericAmount) ? numericAmount : null;
  const allSelected = !isTopUp && numericAmount === balance && balance > 0;

  const submit = async (event) => {
    event.preventDefault();
    if (invalid) {
      toast.error(amountError);
      return;
    }
    setSubmitting(true);
    try {
      await apiData(
        api.post(isTopUp ? '/wallet/topup' : '/wallet/withdraw', { amount: numericAmount }, { headers: { 'Idempotency-Key': idempotencyKey() } })
      );
      toast.success(isTopUp ? t('money.walletToppedUp') : t('money.withdrawalComplete'));
      await refreshProfile();
      navigate('/wallet');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl">
      <Link to="/wallet" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-navy">
        <ArrowLeft className="h-4 w-4" /> {t('money.backToWallet')}
      </Link>
      <PageHeader
        title={isTopUp ? t('money.topUpTitle') : t('money.withdrawTitle')}
        description={isTopUp ? t('money.topUpDescription') : t('money.withdrawDescription')}
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card>
          <CardHeader
            title={isTopUp ? t('money.topUpAmount') : t('money.withdrawalAmount')}
            description={t('money.availableBalance', { amount: formatRwf(balance) })}
          />
          <CardBody>
            <form onSubmit={submit} className="space-y-5">
              <Field label={t('money.amountRwf')} hint={t('money.wholeNumbers')} error={amountError || undefined}>
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-sm font-semibold text-muted-soft">RWF</span>
                  <Input
                    type="number"
                    inputMode="numeric"
                    min="1"
                    step="1"
                    value={amount}
                    onChange={(event) => setAmount(event.target.value)}
                    className="py-4 pl-14 text-2xl font-bold tabular-nums"
                    aria-invalid={invalid}
                  />
                </div>
              </Field>

              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted">{t('money.quickAmounts')}</p>
                <div className="flex flex-wrap gap-2">
                  {QUICK.map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setAmount(String(value))}
                      className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition focus-ring ${
                        activeQuick === value ? 'border-brand bg-brand-soft text-brand-strong' : 'border-line text-muted hover:border-brand-border hover:text-navy'
                      }`}
                    >
                      {formatRwf(value, { compact: true })}
                    </button>
                  ))}
                  {!isTopUp ? (
                    <button
                      type="button"
                      onClick={() => setAmount(String(balance))}
                      className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition focus-ring ${
                        allSelected ? 'border-brand bg-brand-soft text-brand-strong' : 'border-line text-muted hover:border-brand-border hover:text-navy'
                      }`}
                    >
                      {t('money.all', { amount: formatRwf(balance, { compact: true }) })}
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="rounded-xl border border-line bg-canvas/70 px-4 py-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-medium text-muted">{t('money.currentBalance')}</p>
                    <p className="mt-1 text-sm font-semibold tabular-nums text-navy">{formatRwf(balance)}</p>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-muted-soft" />
                  <div className="text-right">
                    <p className="text-xs font-medium text-muted">{isTopUp ? t('money.afterTopUp') : t('money.afterWithdrawal')}</p>
                    <p className={`mt-1 text-lg font-bold tabular-nums ${resulting < 0 ? 'text-danger' : 'text-navy'}`}>{formatRwf(resulting)}</p>
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-2 rounded-xl bg-brand-soft/60 px-4 py-3 text-sm text-brand-strong">
                <Info className="mt-0.5 h-4 w-4 shrink-0" />
                {t('money.simulated')}
              </div>

              <Button type="submit" size="lg" loading={submitting} disabled={invalid} className="w-full">
                {isTopUp ? <ArrowDownToLine className="h-4 w-4" /> : <ArrowUpFromLine className="h-4 w-4" />}
                {isTopUp ? t('money.topUpButton') : t('money.withdrawButton')}
              </Button>
            </form>
          </CardBody>
        </Card>

        <Card className="h-fit">
          <CardHeader title={t('money.summary')} />
          <CardBody className="space-y-4">
            <div className="flex items-center gap-3 rounded-xl bg-brand-soft/60 px-4 py-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface text-brand ring-1 ring-brand-border">
                <Wallet className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-medium text-muted">{t('wallet.availableBalance')}</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-navy">{formatRwf(balance)}</p>
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-line px-4 py-3">
              <SummaryRow label={t('wallet.ledgerDerived')} value={formatRwf(data?.ledgerDerivedBalance || 0)} icon={Scale} />
              <SummaryRow label={t('wallet.ledgerEntries')} value={formatNumber(data?.transactionCount || 0)} icon={ReceiptText} />
            </div>

            <p className="text-xs leading-relaxed text-muted">{t('wallet.simulatedNotice')}</p>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
