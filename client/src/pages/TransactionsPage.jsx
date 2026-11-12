import { useEffect, useState } from 'react';
import { ArrowRight, ScrollText, SlidersHorizontal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorState, Input, Modal, PageHeader, PageLoader, Pagination, Select } from '../components/ui.jsx';
import TransactionIcon from '../components/TransactionIcon.jsx';
import { useApi } from '../lib/useApi.js';
import { useAuth } from '../context/AuthContext.jsx';
import api, { apiData } from '../api/client.js';
import { accountLabel, formatDate, formatRwf, humanize, shortId, transactionLabel } from '../utils/format.js';

const TYPES = ['wallet_topup', 'wallet_withdrawal', 'contribution', 'loan_payout', 'loan_repayment', 'reversal'];

function signedAmount(txn, scope) {
  if (scope !== 'mine') return formatRwf(txn.amount);
  if (txn.destinationType === 'wallet') return `+${formatRwf(txn.amount)}`;
  if (txn.sourceType === 'wallet') return `−${formatRwf(txn.amount)}`;
  return formatRwf(txn.amount);
}

function DetailField({ label, children, className = '' }) {
  return (
    <div className={`rounded-xl bg-canvas px-4 py-3 ${className}`}>
      <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{label}</dt>
      <dd className="mt-1 break-words text-sm font-medium text-navy">{children || '—'}</dd>
    </div>
  );
}

function LedgerAccount({ label, type, id }) {
  return (
    <div className="min-w-0 flex-1 rounded-xl border border-line px-4 py-3">
      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{label}</p>
      <p className="mt-1 text-sm font-semibold text-navy">{accountLabel(type)}</p>
      <p className="mt-0.5 truncate font-mono text-xs text-muted">{id ? shortId(id) : '—'}</p>
    </div>
  );
}

export default function TransactionsPage() {
  const { isGroupAdmin, group } = useAuth();
  const { t } = useTranslation();
  const [scope, setScope] = useState('mine');
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ type: '', reference: '' });
  const [applied, setApplied] = useState({ type: '', reference: '' });
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const { data, loading, error, reload } = useApi(() => {
    const params = { page, limit: 20, ...applied };
    if (scope === 'mine') params.groupId = group.id;
    Object.keys(params).forEach((key) => !params[key] && delete params[key]);
    return apiData(api.get(scope === 'group' ? `/groups/${group.id}/transactions` : '/transactions/me', { params }));
  }, [scope, page, applied, group.id]);

  useEffect(() => {
    setPage(1);
  }, [group.id]);

  const openDetail = async (id) => {
    setDetailLoading(true);
    setDetail(null);
    try {
      setDetail(await apiData(api.get(`/transactions/${id}`)));
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDetailLoading(false);
    }
  };

  const closeDetail = () => {
    setDetail(null);
    setDetailLoading(false);
  };

  const applyFilters = (event) => {
    event.preventDefault();
    setPage(1);
    setApplied(filters);
  };

  const items = data?.items || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('transactions.title')}
        description={t('transactions.description')}
        actions={
          isGroupAdmin ? (
            <div className="inline-flex rounded-xl border border-line bg-canvas p-1" role="group" aria-label={t('transactions.title')}>
              <button
                type="button"
                aria-pressed={scope === 'mine'}
                onClick={() => {
                  setScope('mine');
                  setPage(1);
                }}
                className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition focus-ring ${
                  scope === 'mine' ? 'bg-surface text-navy shadow-sm' : 'text-muted hover:text-navy'
                }`}
              >
                {t('transactions.myTransactions')}
              </button>
              <button
                type="button"
                aria-pressed={scope === 'group'}
                onClick={() => {
                  setScope('group');
                  setPage(1);
                }}
                className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition focus-ring ${
                  scope === 'group' ? 'bg-surface text-navy shadow-sm' : 'text-muted hover:text-navy'
                }`}
              >
                {t('transactions.groupLedger')}
              </button>
            </div>
          ) : null
        }
      />

      <Card>
        <CardHeader
          title={scope === 'group' ? t('transactions.groupLedger') : t('transactions.myHistory')}
          description={t('transactions.filterDescription')}
          action={data?.pagination ? <Badge>{t('transactions.count', { count: data.pagination.total })}</Badge> : null}
        />
        <div className="border-b border-line-soft px-5 py-4">
          <form onSubmit={applyFilters} className="flex flex-wrap items-end gap-3">
            <label className="w-full sm:w-48">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.12em] text-muted">{t('transactions.type')}</span>
              <Select value={filters.type} onChange={(event) => setFilters((f) => ({ ...f, type: event.target.value }))}>
                <option value="">{t('transactions.allTypes')}</option>
                {TYPES.map((type) => (
                  <option key={type} value={type}>
                    {transactionLabel(type)}
                  </option>
                ))}
              </Select>
            </label>
            <label className="w-full sm:min-w-56 sm:flex-1">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.12em] text-muted">{t('transactions.referenceContains')}</span>
              <Input
                placeholder={t('transactions.referencePlaceholder')}
                value={filters.reference}
                onChange={(event) => setFilters((f) => ({ ...f, reference: event.target.value }))}
                maxLength={100}
              />
            </label>
            <div className="flex w-full gap-2 sm:w-auto">
              <Button type="submit" variant="secondary">
                <SlidersHorizontal className="h-4 w-4" /> {t('common.apply')}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setFilters({ type: '', reference: '' });
                  setApplied({ type: '', reference: '' });
                  setPage(1);
                }}
              >
                {t('common.reset')}
              </Button>
            </div>
          </form>
        </div>

        {loading ? (
          <PageLoader />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : items.length ? (
          <>
            <div className="table-shell hidden rounded-none border-0 md:block">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>{t('transactions.type')}</th>
                    <th>{t('common.reference')}</th>
                    <th>{t('common.description')}</th>
                    <th>{t('common.date')}</th>
                    <th className="text-right">{t('common.amount')}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((txn) => (
                    <tr
                      key={txn.id}
                      className="cursor-pointer focus:outline-none focus-visible:bg-brand-soft/50"
                      tabIndex={0}
                      onClick={() => openDetail(txn.id)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          openDetail(txn.id);
                        }
                      }}
                    >
                      <td>
                        <div className="flex items-center gap-2.5">
                          <TransactionIcon type={txn.type} size="sm" />
                          <span className="text-sm font-semibold text-navy">{transactionLabel(txn.type)}</span>
                        </div>
                      </td>
                      <td className="font-mono text-xs text-muted">{txn.reference}</td>
                      <td className="max-w-xs truncate text-sm text-muted">{txn.description}</td>
                      <td className="whitespace-nowrap text-sm text-muted">{formatDate(txn.createdAt)}</td>
                      <td className="text-right">
                        <div className="text-sm font-bold tabular-nums text-navy">{signedAmount(txn, scope)}</div>
                        <div className="mt-1 flex items-center justify-end gap-1 text-[11px] text-muted">
                          <span>{accountLabel(txn.sourceType)}</span>
                          <ArrowRight className="h-3 w-3" />
                          <span>{accountLabel(txn.destinationType)}</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-line-soft md:hidden">
              {items.map((txn) => (
                <button
                  key={txn.id}
                  type="button"
                  onClick={() => openDetail(txn.id)}
                  className="flex w-full items-start gap-3 px-4 py-4 text-left transition hover:bg-brand-soft/30 focus-ring"
                >
                  <TransactionIcon type={txn.type} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-navy">{transactionLabel(txn.type)}</p>
                        <p className="mt-0.5 truncate font-mono text-[11px] text-muted">{txn.reference}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-bold tabular-nums text-navy">{signedAmount(txn, scope)}</p>
                        <p className="mt-0.5 text-[11px] text-muted">{formatDate(txn.createdAt, { withTime: false })}</p>
                      </div>
                    </div>
                    <p className="mt-2 line-clamp-1 text-sm text-muted">{txn.description}</p>
                    <div className="mt-1.5 flex items-center gap-1 text-[11px] text-muted">
                      <span>{accountLabel(txn.sourceType)}</span>
                      <ArrowRight className="h-3 w-3" />
                      <span>{accountLabel(txn.destinationType)}</span>
                    </div>
                  </div>
                </button>
              ))}
            </div>

            <Pagination pagination={data.pagination} onPage={setPage} />
          </>
        ) : (
          <EmptyState icon={ScrollText} title={t('transactions.noFound')} description={t('transactions.noFoundDesc')} />
        )}
      </Card>

      <Modal open={Boolean(detail) || detailLoading} onClose={closeDetail} title={t('transactions.details')} size="lg">
        {detailLoading ? (
          <PageLoader />
        ) : detail ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line-soft pb-5">
              <div className="flex items-start gap-3">
                <TransactionIcon type={detail.type} />
                <div>
                  <p className="text-sm font-semibold text-navy">{transactionLabel(detail.type)}</p>
                  <p className="mt-0.5 font-mono text-xs text-muted">{detail.reference}</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-2xl font-bold tabular-nums text-navy">{formatRwf(detail.amount)}</p>
                <p className="mt-1 text-xs text-muted">{formatDate(detail.createdAt)}</p>
              </div>
            </div>

            <dl className="grid gap-3 sm:grid-cols-2">
              <DetailField label={t('common.status')}>
                <Badge status={detail.status}>{humanize(detail.status)}</Badge>
              </DetailField>
              <DetailField label={t('transactions.currency')}>{detail.currency}</DetailField>
              <DetailField label={t('common.description')} className="sm:col-span-2">
                {detail.description}
              </DetailField>
            </dl>

            <div className="rounded-xl border border-line px-4 py-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{t('transactions.ledgerEntry')}</p>
                <p className="font-mono text-[11px] text-muted">{shortId(detail.id)}</p>
              </div>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                <LedgerAccount label={t('transactions.source')} type={detail.sourceType} id={detail.sourceId} />
                <ArrowRight className="mx-auto h-4 w-4 shrink-0 rotate-90 text-muted-soft sm:rotate-0" />
                <LedgerAccount label={t('transactions.destination')} type={detail.destinationType} id={detail.destinationId} />
              </div>
              <p className="mt-3 text-xs text-muted">{t('transactions.ledgerEntryHelp')}</p>
            </div>

            {detail.reversalOf ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                {t('transactions.reversalOf')}: <span className="font-mono text-xs">{shortId(detail.reversalOf)}</span>
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
