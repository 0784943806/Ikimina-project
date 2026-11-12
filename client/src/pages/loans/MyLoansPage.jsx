import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Banknote, CheckCircle2, Clock3, ReceiptText, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorState, Field, Input, Modal, PageHeader, PageLoader, StatCard } from '../../components/ui.jsx';
import { useApi } from '../../lib/useApi.js';
import { useAuth } from '../../context/AuthContext.jsx';
import api, { apiData } from '../../api/client.js';
import { formatDate, formatRwf, idempotencyKey } from '../../utils/format.js';

export default function MyLoansPage() {
  const { t } = useTranslation();
  const { group, refreshProfile } = useAuth();
  const eligibility = useApi(() => apiData(api.get(`/groups/${group.id}/loans/eligibility`)), [group.id]);
  const loans = useApi(() => apiData(api.get(`/groups/${group.id}/loans/me`)), [group.id]);
  const [selected, setSelected] = useState(null);
  const [amount, setAmount] = useState('');
  const [amountError, setAmountError] = useState('');
  const [repaying, setRepaying] = useState(false);

  if (eligibility.loading || loans.loading) return <PageLoader label={t('loans.mine.loading')} />;
  if (eligibility.error) return <ErrorState error={eligibility.error} onRetry={eligibility.reload} />;
  if (loans.error) return <ErrorState error={loans.error} onRetry={loans.reload} />;

  const limits = eligibility.data;
  const openLoan = (loans.data || []).find((loan) => ['pending_approval', 'approved', 'active', 'partially_repaid', 'overdue'].includes(loan.status));

  const openRepay = (loan) => {
    setSelected(loan);
    setAmount(String(loan.outstandingBalance));
    setAmountError('');
  };

  const repay = async (event) => {
    event.preventDefault();
    const value = Number(amount);
    if (!Number.isSafeInteger(value) || value <= 0) {
      setAmountError(t('loans.mine.enterPositive'));
      return;
    }
    if (value > selected.outstandingBalance) {
      setAmountError(t('loans.mine.exceedsOutstanding', { amount: formatRwf(selected.outstandingBalance) }));
      return;
    }
    setAmountError('');
    setRepaying(true);
    try {
      await apiData(
        api.post(`/loans/${selected.id}/repayments`, { amount: value }, { headers: { 'Idempotency-Key': idempotencyKey() } })
      );
      toast.success(t('loans.mine.recordedToast'));
      setSelected(null);
      await Promise.all([loans.reload(), eligibility.reload(), refreshProfile()]);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setRepaying(false);
    }
  };

  return (
    <div>
      <PageHeader
        title={t('loans.mine.title')}
        description={t('loans.mine.description')}
        actions={
          !limits.hasOpenLoan ? (
            <Link to="/group/loans/request">
              <Button>
                <Banknote className="h-4 w-4" /> {t('loans.mine.requestLoan')}
              </Button>
            </Link>
          ) : null
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t('loans.mine.contributionBase')} value={formatRwf(limits.totalContributed)} icon={ReceiptText} tone="blue" />
        <StatCard label={t('loans.mine.borrowingLimit')} value={formatRwf(limits.maxLoan)} icon={Banknote} tone="emerald" hint={t('loans.mine.limitHint', { multiplier: limits.maxLoanMultiplier })} />
        <StatCard label={t('loans.mine.flatInterest')} value={`${limits.interestRatePct}%`} icon={ShieldCheck} tone="slate" hint={t('loans.mine.termHint', { days: limits.loanTermDays })} />
        <StatCard label={t('loans.mine.groupPool')} value={formatRwf(limits.poolBalance)} icon={CheckCircle2} tone="slate" />
      </div>

      {limits.hasOpenLoan ? (
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <Clock3 className="mt-0.5 h-4 w-4 shrink-0" />
          {t('loans.mine.openLoanNotice', { count: limits.openLoanCount })}
        </div>
      ) : null}

      <Card className="mt-6">
        <CardHeader title={t('loans.mine.history')} description={t('loans.mine.historyDesc')} />
        {loans.data?.length ? (
          <div className="table-shell rounded-none border-0">
            <table className="table-base">
              <thead>
                <tr>
                  <th>{t('loans.mine.requested')}</th>
                  <th>{t('loans.mine.principal')}</th>
                  <th>{t('loans.mine.totalOwed')}</th>
                  <th>{t('loans.mine.repaid')}</th>
                  <th>{t('loans.mine.outstanding')}</th>
                  <th>{t('loans.mine.due')}</th>
                  <th>{t('loans.mine.status')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {loans.data.map((loan) => (
                  <tr key={loan.id}>
                    <td className="text-sm text-slate-500">{formatDate(loan.requestedAt, { withTime: false })}</td>
                    <td className="text-sm font-semibold text-slate-900">{formatRwf(loan.principal)}</td>
                    <td className="text-sm text-slate-700">{formatRwf(loan.totalOwed)}</td>
                    <td className="text-sm text-emerald-700">{formatRwf(loan.amountRepaid)}</td>
                    <td className="text-sm font-semibold text-slate-900">{formatRwf(loan.outstandingBalance)}</td>
                    <td className="text-sm text-slate-500">{formatDate(loan.dueDate, { withTime: false })}</td>
                    <td><Badge status={loan.status} /></td>
                    <td className="text-right">
                      {['active', 'partially_repaid', 'overdue'].includes(loan.status) ? (
                        <Button size="sm" variant="secondary" onClick={() => openRepay(loan)}>{t('loans.mine.repay')}</Button>
                      ) : loan.status === 'pending_approval' ? (
                        <span className="text-xs text-slate-400">{t('loans.mine.awaitingAdmins')}</span>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon={ReceiptText} title={t('loans.mine.noHistory')} description={t('loans.mine.noHistoryDesc')} action={!limits.hasOpenLoan ? <Link to="/group/loans/request"><Button size="sm">{t('loans.mine.requestLoan')}</Button></Link> : null} />
        )}
      </Card>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={t('loans.mine.repayTitle')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setSelected(null)}>{t('common.cancel')}</Button>
            <Button onClick={repay} loading={repaying}>{t('loans.mine.confirmRepayment')}</Button>
          </>
        }
      >
        {selected ? (
          <form onSubmit={repay} className="space-y-4">
            <div className="rounded-lg bg-slate-50 px-4 py-3 text-sm">
              <div className="flex justify-between"><span className="text-slate-500">{t('loans.mine.outstandingLabel')}</span><span className="font-semibold text-slate-900">{formatRwf(selected.outstandingBalance)}</span></div>
              <div className="mt-1 flex justify-between"><span className="text-slate-500">{t('loans.mine.dueDate')}</span><span className="text-slate-700">{formatDate(selected.dueDate, { withTime: false })}</span></div>
            </div>
            <Field label={t('loans.mine.repaymentAmount')} hint={t('loans.mine.repaymentHint')} error={amountError}>
              <Input
                type="number"
                min="1"
                step="1"
                max={selected.outstandingBalance}
                value={amount}
                onChange={(event) => { setAmount(event.target.value); setAmountError(''); }}
                aria-invalid={Boolean(amountError)}
              />
            </Field>
            <p className="text-xs text-slate-500">{t('loans.mine.repaymentNote')}</p>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
