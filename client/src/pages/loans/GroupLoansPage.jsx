import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, Clock3, HandCoins, ShieldCheck, XCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorState, Field, Modal, PageHeader, PageLoader, Select, StatCard, Textarea } from '../../components/ui.jsx';
import { useApi } from '../../lib/useApi.js';
import { useAuth } from '../../context/AuthContext.jsx';
import api, { apiData } from '../../api/client.js';
import { formatDate, formatRwf, humanize } from '../../utils/format.js';

export default function GroupLoansPage() {
  const { t } = useTranslation();
  const { group, user } = useAuth();
  const { data, loading, error, reload } = useApi(() => apiData(api.get(`/groups/${group.id}/loans`)), [group.id]);
  const [filter, setFilter] = useState('pending_approval');
  const [selected, setSelected] = useState(null);
  const [decision, setDecision] = useState('approved');
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loans = data || [];
  const pending = loans.filter((loan) => loan.status === 'pending_approval');
  const open = loans.filter((loan) => ['active', 'partially_repaid', 'overdue'].includes(loan.status));
  const filtered = filter === 'all' ? loans : loans.filter((loan) => loan.status === filter);
  const outstandingTotal = useMemo(() => open.reduce((sum, loan) => sum + loan.outstandingBalance, 0), [open]);

  if (loading) return <PageLoader label={t('loans.admin.loading')} />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const openDecision = (loan, value) => {
    setSelected(loan);
    setDecision(value);
    setReason('');
    setReasonError('');
  };

  const submitDecision = async (event) => {
    event.preventDefault();
    if (decision === 'rejected' && reason.trim().length < 3) {
      setReasonError(t('loans.admin.rejectionRequired'));
      return;
    }
    setReasonError('');
    setSubmitting(true);
    try {
      const result = await apiData(
        api.post(`/groups/${group.id}/loans/${selected.id}/decision`, { decision, reason: reason.trim() })
      );
      toast.success(decision === 'approved' ? t('loans.admin.approvedToast') : t('loans.admin.rejectedToast'));
      setSelected(null);
      await reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <PageHeader title={t('loans.admin.title')} description={t('loans.admin.description')} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t('loans.admin.pendingRequests')} value={pending.length} icon={Clock3} tone={pending.length ? 'amber' : 'slate'} />
        <StatCard label={t('loans.admin.openLoans')} value={open.length} icon={HandCoins} tone="blue" />
        <StatCard label={t('loans.admin.outstandingBalance')} value={formatRwf(outstandingTotal)} icon={ShieldCheck} tone="emerald" />
        <StatCard label={t('loans.admin.allTimeRequests')} value={loans.length} icon={CheckCircle2} tone="slate" />
      </div>

      <div className="mt-4 rounded-lg border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-800">
        {t('loans.admin.approvalNotice')}
      </div>

      <Card className="mt-6">
        <CardHeader
          title={t('loans.admin.requests')}
          description={t('loans.admin.cannotApproveOwn')}
          action={
            <Select value={filter} onChange={(event) => setFilter(event.target.value)} className="w-48">
              <option value="pending_approval">{t('loans.admin.pendingApproval')}</option>
              <option value="active">{t('loans.admin.active')}</option>
              <option value="partially_repaid">{t('loans.admin.partiallyRepaid')}</option>
              <option value="overdue">{t('loans.admin.overdue')}</option>
              <option value="repaid">{t('loans.admin.repaid')}</option>
              <option value="rejected">{t('loans.admin.rejected')}</option>
              <option value="all">{t('loans.admin.allLoans')}</option>
            </Select>
          }
        />
        {filtered.length ? (
          <div className="table-shell rounded-none border-0">
            <table className="table-base">
              <thead>
                <tr>
                  <th>{t('loans.admin.member')}</th>
                  <th>{t('loans.admin.principal')}</th>
                  <th>{t('loans.admin.totalOwed')}</th>
                  <th>{t('loans.admin.outstanding')}</th>
                  <th>{t('loans.admin.approvals')}</th>
                  <th>{t('loans.admin.requested')}</th>
                  <th>{t('loans.admin.status')}</th>
                  <th className="text-right">{t('loans.admin.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((loan) => {
                  const approved = (loan.approvals || []).filter((a) => a.decision === 'approved').length;
                  const rejected = (loan.approvals || []).filter((a) => a.decision === 'rejected').length;
                  const isSelf = String(loan.member?._id || loan.member) === String(user?.id);
                  return (
                    <tr key={loan.id}>
                      <td>
                        <p className="text-sm font-medium text-slate-900">{loan.member?.name || t('common.member')}</p>
                        <p className="text-xs text-slate-500">{loan.member?.email}</p>
                        <p className="mt-0.5 max-w-xs truncate text-xs text-slate-400">{loan.reason}</p>
                      </td>
                      <td className="text-sm font-semibold text-slate-900">{formatRwf(loan.principal)}</td>
                      <td className="text-sm text-slate-700">{formatRwf(loan.totalOwed)}</td>
                      <td className="text-sm font-semibold text-slate-900">{formatRwf(loan.outstandingBalance)}</td>
                      <td>
                        <span className="text-sm text-slate-700">{t('loans.admin.approvedCount', { count: approved })}</span>
                        {rejected ? <span className="ml-1 text-xs text-red-600">· {t('loans.admin.rejectedLabel')}</span> : null}
                      </td>
                      <td className="text-sm text-slate-500">{formatDate(loan.requestedAt, { withTime: false })}</td>
                      <td><Badge status={loan.status} /></td>
                      <td className="text-right">
                        {loan.status === 'pending_approval' ? (
                          isSelf ? (
                            <span className="text-xs text-slate-400">{t('loans.admin.ownRequest')}</span>
                          ) : (loan.approvals || []).some((a) => String(a.admin?._id || a.admin) === String(user?.id)) ? (
                            <span className="text-xs text-slate-400">{t('loans.admin.alreadyReviewed')}</span>
                          ) : (
                            <div className="flex justify-end gap-2">
                              <Button size="sm" variant="success" onClick={() => openDecision(loan, 'approved')}>
                                <CheckCircle2 className="h-3.5 w-3.5" /> {t('loans.admin.approve')}
                              </Button>
                              <Button size="sm" variant="danger" onClick={() => openDecision(loan, 'rejected')}>
                                <XCircle className="h-3.5 w-3.5" /> {t('loans.admin.reject')}
                              </Button>
                            </div>
                          )
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon={HandCoins} title={t('loans.admin.noLoans')} description={t('loans.admin.noLoansDesc')} />
        )}
      </Card>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={decision === 'approved' ? t('loans.admin.approveTitle') : t('loans.admin.rejectTitle')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setSelected(null)}>{t('common.cancel')}</Button>
            <Button variant={decision === 'approved' ? 'success' : 'danger'} onClick={submitDecision} loading={submitting}>
              {decision === 'approved' ? t('loans.admin.recordApproval') : t('loans.admin.rejectRequest')}
            </Button>
          </>
        }
      >
        {selected ? (
          <form onSubmit={submitDecision} className="space-y-4">
            <div className="rounded-lg bg-slate-50 px-4 py-3 text-sm">
              <div className="flex justify-between"><span className="text-slate-500">{t('loans.admin.member')}</span><span className="font-medium text-slate-900">{selected.member?.name}</span></div>
              <div className="mt-1 flex justify-between"><span className="text-slate-500">{t('loans.admin.principal')}</span><span className="font-semibold text-slate-900">{formatRwf(selected.principal)}</span></div>
              <div className="mt-1 flex justify-between"><span className="text-slate-500">{t('loans.admin.totalOwed')}</span><span className="text-slate-700">{formatRwf(selected.totalOwed)}</span></div>
              <div className="mt-1 flex justify-between"><span className="text-slate-500">{t('loans.request.purpose')}</span><span className="max-w-xs text-right text-slate-700">{selected.reason}</span></div>
            </div>
            {(selected.approvals || []).length ? (
              <div className="rounded-lg border border-slate-200 px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t('loans.admin.approvalTrail')}</p>
                <ul className="mt-2 space-y-1 text-sm text-slate-600">
                  {selected.approvals.map((approval) => (
                    <li key={approval.id}>{approval.admin?.name || t('common.admin')} — {humanize(approval.decision)} · {formatDate(approval.decidedAt)}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            <Field label={decision === 'approved' ? t('loans.admin.noteOptional') : t('loans.admin.rejectionReason')} required={decision === 'rejected'} error={reasonError}>
              <Textarea
                rows={3}
                value={reason}
                onChange={(event) => { setReason(event.target.value); setReasonError(''); }}
                placeholder={decision === 'approved' ? t('loans.admin.notePlaceholder') : t('loans.admin.rejectPlaceholder')}
                maxLength={500}
                aria-invalid={Boolean(reasonError)}
              />
            </Field>
            <p className="text-xs text-slate-500">
              {decision === 'approved'
                ? t('loans.admin.approvalNote')
                : t('loans.admin.rejectionNote')}
            </p>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
