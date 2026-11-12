import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Banknote, Info, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button, Card, CardBody, CardHeader, ErrorState, Field, Input, PageHeader, PageLoader, Textarea } from '../../components/ui.jsx';
import { useApi } from '../../lib/useApi.js';
import { useAuth } from '../../context/AuthContext.jsx';
import api, { apiData } from '../../api/client.js';
import { formatRwf } from '../../utils/format.js';

export default function LoanRequestPage() {
  const { t } = useTranslation();
  const { group } = useAuth();
  const navigate = useNavigate();
  const { data, loading, error, reload } = useApi(() => apiData(api.get(`/groups/${group.id}/loans/eligibility`)), [group.id]);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  if (loading) return <PageLoader label={t('loans.request.loading')} />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const numericAmount = Number(amount) || 0;
  const interest = Math.round((numericAmount * data.interestRatePct) / 100);
  const totalOwed = numericAmount + interest;

  const submit = async (event) => {
    event.preventDefault();
    const nextErrors = {};
    if (!Number.isSafeInteger(numericAmount) || numericAmount <= 0) {
      nextErrors.amount = t('loans.request.positive');
    } else if (numericAmount > data.maxLoan) {
      nextErrors.amount = t('loans.request.limitError', { amount: formatRwf(data.maxLoan) });
    }
    if (reason.trim().length < 5) {
      nextErrors.reason = t('loans.request.reasonError');
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    setSubmitting(true);
    try {
      await apiData(api.post(`/groups/${group.id}/loans`, { amount: numericAmount, reason: reason.trim() }));
      toast.success(t('loans.request.submittedToast'));
      navigate('/group/loans/mine');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl">
      <Link to="/group/loans/mine" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" /> {t('loans.request.back')}
      </Link>
      <PageHeader title={t('loans.request.title')} description={t('loans.request.description')} />

      {data.hasOpenLoan ? (
        <Card className="border-amber-200">
          <CardBody>
            <div className="flex items-start gap-3">
              <Info className="mt-0.5 h-5 w-5 text-amber-500" />
              <div>
                <p className="text-sm font-semibold text-slate-900">{t('loans.request.alreadyOpen')}</p>
                <p className="mt-1 text-sm text-slate-500">{t('loans.request.repayBefore')}</p>
                <Link to="/group/loans/mine" className="mt-3 inline-block">
                  <Button size="sm" variant="secondary">{t('loans.request.viewLoans')}</Button>
                </Link>
              </div>
            </div>
          </CardBody>
        </Card>
      ) : (
        <Card>
          <CardHeader title={t('loans.request.details')} description={t('loans.request.limitSummary', { limit: formatRwf(data.maxLoan), rate: data.interestRatePct, days: data.loanTermDays })} />
          <CardBody>
            <form onSubmit={submit} className="space-y-5">
              <Field label={t('loans.request.amountRwf')} required hint={t('loans.request.maxAvailable', { amount: formatRwf(data.maxLoan) })} error={errors.amount}>
                <Input
                  type="number"
                  min="1"
                  step="1"
                  max={data.maxLoan}
                  value={amount}
                  onChange={(event) => { setAmount(event.target.value); setErrors((current) => ({ ...current, amount: undefined })); }}
                  placeholder="e.g. 20000"
                  aria-invalid={Boolean(errors.amount)}
                />
              </Field>
              <div className="flex flex-wrap gap-2">
                {[data.maxLoan, Math.floor(data.maxLoan / 2), Math.floor(data.maxLoan / 4)].filter((value, index, all) => value > 0 && all.indexOf(value) === index).map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setAmount(String(value))}
                    className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-blue-200 hover:text-blue-700"
                  >
                    {formatRwf(value, { compact: true })}
                  </button>
                ))}
              </div>
              <Field label={t('loans.request.purpose')} required hint={t('loans.request.purposeHint')} error={errors.reason}>
                <Textarea
                  rows={3}
                  value={reason}
                  onChange={(event) => { setReason(event.target.value); setErrors((current) => ({ ...current, reason: undefined })); }}
                  placeholder={t('loans.request.purposePlaceholder')}
                  maxLength={1000}
                  aria-invalid={Boolean(errors.reason)}
                />
              </Field>
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-4 text-sm">
                <div className="flex justify-between"><span className="text-slate-500">{t('loans.request.principal')}</span><span className="font-medium text-slate-800">{formatRwf(numericAmount)}</span></div>
                <div className="mt-1.5 flex justify-between"><span className="text-slate-500">{t('loans.request.flatInterestPct', { rate: data.interestRatePct })}</span><span className="font-medium text-slate-800">{formatRwf(interest)}</span></div>
                <div className="mt-2 flex justify-between border-t border-slate-200 pt-2"><span className="font-semibold text-slate-700">{t('loans.request.totalRepay')}</span><span className="font-bold text-slate-900">{formatRwf(totalOwed)}</span></div>
              </div>
              <div className="flex items-start gap-2 rounded-lg bg-blue-50 px-4 py-3 text-sm text-blue-800">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                {t('loans.request.disbursementNotice')}
              </div>
              <Button type="submit" size="lg" loading={submitting} disabled={submitting} className="w-full">
                <Banknote className="h-4 w-4" /> {t('loans.request.submit')}
              </Button>
            </form>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
