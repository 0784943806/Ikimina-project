import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Building2, Search, Snowflake, Sun } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorState, Field, Input, Modal, PageHeader, PageLoader, Pagination, Textarea } from '../../components/ui.jsx';
import { useApi } from '../../lib/useApi.js';
import api, { apiData } from '../../api/client.js';
import { formatDate, formatRwf, humanize } from '../../utils/format.js';

export default function PlatformGroupsPage() {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [target, setTarget] = useState(null);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');
  const [busy, setBusy] = useState(false);
  const { data, loading, error, reload } = useApi(
    () => apiData(api.get('/admin/groups', { params: { page, limit: 20, ...(query ? { search: query } : {}) } })),
    [page, query]
  );

  const submit = async (event) => {
    event.preventDefault();
    if (reason.trim().length < 3) {
      setReasonError(t('platform.groups.reasonRequired'));
      return;
    }
    setReasonError('');
    setBusy(true);
    try {
      await apiData(api.post(`/admin/groups/${target.id}/freeze`, { frozen: target.status !== 'frozen', reason: reason.trim() }));
      toast.success(target.status === 'frozen' ? t('platform.groups.reactivatedToast') : t('platform.groups.frozenToast'));
      setTarget(null);
      setReason('');
      setReasonError('');
      await reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader title={t('platform.groups.title')} description={t('platform.groups.description')} />

      <Card>
        <CardHeader
          title={t('platform.groups.savingsGroups')}
          description={t('platform.groups.freezeDescription')}
          action={
            <form onSubmit={(event) => { event.preventDefault(); setPage(1); setQuery(search); }} className="flex gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input className="w-56 pl-9" placeholder={t('platform.groups.searchPlaceholder')} value={search} onChange={(event) => setSearch(event.target.value)} maxLength={120} />
              </div>
              <Button type="submit" variant="secondary">{t('common.search')}</Button>
            </form>
          }
        />
        {loading ? (
          <PageLoader />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : data?.items?.length ? (
          <>
            <div className="table-shell rounded-none border-0">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>{t('platform.groups.group')}</th>
                    <th>{t('platform.groups.members')}</th>
                    <th className="text-right">{t('platform.groups.pool')}</th>
                    <th>{t('platform.groups.contribution')}</th>
                    <th>{t('platform.groups.created')}</th>
                    <th>{t('platform.groups.status')}</th>
                    <th className="text-right">{t('platform.groups.actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((group) => (
                    <tr key={group.id}>
                      <td>
                        <Link to={`/admin/groups/${group.id}`} className="text-sm font-semibold text-blue-700 hover:underline">{group.name}</Link>
                        <p className="max-w-xs truncate text-xs text-slate-500">{group.description || t('common.noDescription')}</p>
                      </td>
                      <td className="text-sm text-slate-700">{group.memberCount} <span className="text-xs text-slate-400">{t('platform.groups.adminCount', { count: group.adminCount })}</span></td>
                      <td className="text-right text-sm font-semibold text-slate-900">{formatRwf(group.poolBalance)}</td>
                      <td className="text-sm text-slate-500">{formatRwf(group.contributionAmount)} {t(`common.${group.contributionFrequency}`, { defaultValue: group.contributionFrequency })}</td>
                      <td className="text-sm text-slate-500">{formatDate(group.createdAt, { withTime: false })}</td>
                      <td>
                        <Badge status={group.status} />
                        {group.frozenReason ? <p className="mt-1 max-w-48 text-xs text-red-600">{group.frozenReason}</p> : null}
                      </td>
                      <td>
                        <div className="flex justify-end gap-2">
                          <Link to={`/admin/groups/${group.id}`}><Button size="sm" variant="secondary">{t('platform.groups.ledger')}</Button></Link>
                          <Button
                            size="sm"
                            variant={group.status === 'frozen' ? 'success' : 'danger'}
                            onClick={() => { setTarget(group); setReason(''); setReasonError(''); }}
                          >
                            {group.status === 'frozen' ? <Sun className="h-3.5 w-3.5" /> : <Snowflake className="h-3.5 w-3.5" />}
                            {group.status === 'frozen' ? t('platform.groups.unfreeze') : t('platform.groups.freeze')}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination pagination={data.pagination} onPage={setPage} />
          </>
        ) : (
          <EmptyState icon={Building2} title={t('platform.groups.noGroups')} description={t('platform.groups.noGroupsDesc')} />
        )}
      </Card>

      <Modal
        open={Boolean(target)}
        onClose={() => setTarget(null)}
        title={target?.status === 'frozen' ? t('platform.groups.unfreezeTitle') : t('platform.groups.freezeTitle')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setTarget(null)}>{t('common.cancel')}</Button>
            <Button variant={target?.status === 'frozen' ? 'success' : 'danger'} onClick={submit} loading={busy}>
              {target?.status === 'frozen' ? t('platform.groups.reactivate') : t('platform.groups.freeze')}
            </Button>
          </>
        }
      >
        {target ? (
          <form onSubmit={submit} className="space-y-4">
            <p className="text-sm text-slate-600">
              {target.status === 'frozen'
                ? t('platform.groups.restoreGroup', { name: target.name })
                : t('platform.groups.freezeGroup', { name: target.name })}
            </p>
            <Field label={t('platform.groups.reason')} required error={reasonError}>
              <Textarea
                rows={3}
                value={reason}
                onChange={(event) => { setReason(event.target.value); setReasonError(''); }}
                placeholder={t('platform.groups.reasonPlaceholder')}
                maxLength={500}
                aria-invalid={Boolean(reasonError)}
              />
            </Field>
            <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
              {t('platform.groups.groupBalance', { amount: formatRwf(target.poolBalance), status: humanize(target.status), count: target.memberCount })}
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
