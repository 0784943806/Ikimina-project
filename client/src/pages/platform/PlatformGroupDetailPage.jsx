import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, RotateCcw, Snowflake, Sun } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorState, Field, Modal, PageLoader, StatCard, Textarea } from '../../components/ui.jsx';
import { useApi } from '../../lib/useApi.js';
import api, { apiData } from '../../api/client.js';
import { formatDate, formatRwf, transactionLabel } from '../../utils/format.js';

export default function PlatformGroupDetailPage() {
  const { t } = useTranslation();
  const { groupId } = useParams();
  const { data, loading, error, reload } = useApi(() => apiData(api.get(`/admin/groups/${groupId}/ledger`)), [groupId]);
  const [freezeOpen, setFreezeOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');
  const [busy, setBusy] = useState(false);
  const [reverseTarget, setReverseTarget] = useState(null);
  const [reverseReason, setReverseReason] = useState('');
  const [reverseReasonError, setReverseReasonError] = useState('');

  if (loading) return <PageLoader label={t('platform.groupDetail.loading')} />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const group = data.group;
  const transactions = data.transactions || [];

  const toggleFreeze = async () => {
    if (reason.trim().length < 3) {
      setReasonError(t('platform.groupDetail.reasonRequired'));
      return;
    }
    setReasonError('');
    setBusy(true);
    try {
      await apiData(api.post(`/admin/groups/${group.id}/freeze`, { frozen: group.status !== 'frozen', reason: reason.trim() }));
      toast.success(group.status === 'frozen' ? t('platform.groupDetail.reactivatedToast') : t('platform.groupDetail.frozenToast'));
      setFreezeOpen(false);
      setReason('');
      setReasonError('');
      await reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const reverse = async () => {
    if (reverseReason.trim().length < 5) {
      setReverseReasonError(t('platform.groupDetail.reversalReasonError'));
      return;
    }
    setReverseReasonError('');
    setBusy(true);
    try {
      await apiData(api.post(`/admin/transactions/${reverseTarget.id}/reverse`, { reason: reverseReason.trim() }));
      toast.success(t('platform.groupDetail.reversalPosted'));
      setReverseTarget(null);
      setReverseReason('');
      setReverseReasonError('');
      await reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <Link to="/admin/groups" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" /> {t('platform.groupDetail.back')}
      </Link>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{group.name}</h1>
          <p className="mt-1 text-sm text-slate-500">{group.description || t('common.noDescription')}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Badge status={group.status} />
            {group.frozenReason ? <span className="text-xs text-red-600">{group.frozenReason}</span> : null}
            <span className="text-xs text-slate-400">{t('platform.groupDetail.inviteCode')} <span className="font-mono font-semibold">{group.invitationCode}</span></span>
          </div>
        </div>
        <Button variant={group.status === 'frozen' ? 'success' : 'danger'} onClick={() => { setFreezeOpen(true); setReason(''); setReasonError(''); }}>
          {group.status === 'frozen' ? <Sun className="h-4 w-4" /> : <Snowflake className="h-4 w-4" />}
          {group.status === 'frozen' ? t('platform.groupDetail.reactivate') : t('platform.groupDetail.freeze')}
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t('platform.groupDetail.poolBalance')} value={formatRwf(group.poolBalance)} tone="blue" />
        <StatCard label={t('platform.groupDetail.contribution')} value={formatRwf(group.contributionAmount)} hint={t(`common.${group.contributionFrequency}`, { defaultValue: group.contributionFrequency })} tone="slate" />
        <StatCard label={t('platform.groupDetail.interestTerm')} value={`${group.interestRatePct}%`} hint={t('platform.groupDetail.days', { count: group.loanTermDays })} tone="emerald" />
        <StatCard label={t('platform.groupDetail.ledgerEntries')} value={transactions.length} hint={t('platform.groupDetail.mostRecent')} tone="slate" />
      </div>

      <Card className="mt-6">
        <CardHeader title={t('platform.groupDetail.groupLedger')} description={t('platform.groupDetail.groupLedgerDesc')} />
        {transactions.length ? (
          <div className="table-shell rounded-none border-0">
            <table className="table-base">
              <thead>
                <tr>
                  <th>{t('platform.groupDetail.type')}</th>
                  <th>{t('platform.groupDetail.reference')}</th>
                  <th>{t('platform.groupDetail.flow')}</th>
                  <th>{t('platform.groupDetail.date')}</th>
                  <th className="text-right">{t('platform.groupDetail.amount')}</th>
                  <th className="text-right">{t('platform.groupDetail.action')}</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((txn) => (
                  <tr key={txn.id}>
                    <td className="text-sm font-medium text-slate-800">{transactionLabel(txn.type)}</td>
                    <td className="font-mono text-xs text-slate-500">{txn.reference}</td>
                    <td className="text-xs text-slate-500">{txn.sourceType} → {txn.destinationType}</td>
                    <td className="text-sm text-slate-500">{formatDate(txn.createdAt)}</td>
                    <td className="text-right text-sm font-semibold text-slate-900">{formatRwf(txn.amount)}</td>
                    <td className="text-right">
                      {txn.type !== 'reversal' ? (
                        <Button size="sm" variant="ghost" onClick={() => { setReverseTarget(txn); setReverseReason(''); setReverseReasonError(''); }}>
                          <RotateCcw className="h-3.5 w-3.5" /> {t('platform.groupDetail.reverse')}
                        </Button>
                      ) : (
                        <span className="text-xs text-slate-400">{t('platform.groupDetail.reversal')}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title={t('platform.groupDetail.noLedger')} description={t('platform.groupDetail.noLedgerDesc')} />
        )}
      </Card>

      <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
        {t('platform.groupDetail.reversalNotice')}
      </div>

      <Modal
        open={freezeOpen}
        onClose={() => setFreezeOpen(false)}
        title={group.status === 'frozen' ? t('platform.groupDetail.reactivate') : t('platform.groupDetail.freeze')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setFreezeOpen(false)}>{t('common.cancel')}</Button>
            <Button variant={group.status === 'frozen' ? 'success' : 'danger'} onClick={toggleFreeze} loading={busy}>
              {group.status === 'frozen' ? t('platform.groupDetail.reactivateAction') : t('platform.groupDetail.freeze')}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            {group.status === 'frozen'
              ? t('platform.groupDetail.reactivateNotice')
              : t('platform.groupDetail.freezeNotice')}
          </p>
          <Field label={t('platform.groupDetail.reason')} required error={reasonError}>
            <Textarea
              rows={3}
              value={reason}
              onChange={(event) => { setReason(event.target.value); setReasonError(''); }}
              maxLength={500}
              aria-invalid={Boolean(reasonError)}
            />
          </Field>
        </div>
      </Modal>

      <Modal
        open={Boolean(reverseTarget)}
        onClose={() => setReverseTarget(null)}
        title={t('platform.groupDetail.reverseTitle')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setReverseTarget(null)}>{t('common.cancel')}</Button>
            <Button variant="danger" onClick={reverse} loading={busy}>{t('platform.groupDetail.postReversal')}</Button>
          </>
        }
      >
        {reverseTarget ? (
          <div className="space-y-4">
            <div className="rounded-lg bg-slate-50 px-4 py-3 text-sm">
              <div className="flex justify-between"><span className="text-slate-500">{t('platform.groupDetail.reference')}</span><span className="font-mono text-slate-800">{reverseTarget.reference}</span></div>
              <div className="mt-1 flex justify-between"><span className="text-slate-500">{t('platform.groupDetail.typeLabel')}</span><span className="text-slate-800">{transactionLabel(reverseTarget.type)}</span></div>
              <div className="mt-1 flex justify-between"><span className="text-slate-500">{t('platform.groupDetail.amountLabel')}</span><span className="font-semibold text-slate-900">{formatRwf(reverseTarget.amount)}</span></div>
              <div className="mt-1 flex justify-between"><span className="text-slate-500">{t('platform.groupDetail.flowLabel')}</span><span className="text-slate-800">{reverseTarget.sourceType} → {reverseTarget.destinationType}</span></div>
            </div>
            <Field label={t('platform.groupDetail.reason')} required hint={t('platform.groupDetail.reasonHint')} error={reverseReasonError}>
              <Textarea
                rows={3}
                value={reverseReason}
                onChange={(event) => { setReverseReason(event.target.value); setReverseReasonError(''); }}
                maxLength={500}
                aria-invalid={Boolean(reverseReasonError)}
              />
            </Field>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
