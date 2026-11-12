import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Search, ShieldBan, ShieldCheck, UserCog } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorState, Field, Input, Modal, PageHeader, PageLoader, Pagination, Textarea } from '../../components/ui.jsx';
import { useApi } from '../../lib/useApi.js';
import api, { apiData } from '../../api/client.js';
import { formatDate, humanize } from '../../utils/format.js';

export default function PlatformUsersPage() {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [target, setTarget] = useState(null);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');
  const [busy, setBusy] = useState(false);
  const { data, loading, error, reload } = useApi(
    () => apiData(api.get('/admin/users', { params: { page, limit: 20, ...(query ? { search: query } : {}) } })),
    [page, query]
  );

  const submit = async (event) => {
    event.preventDefault();
    if (reason.trim().length < 3) {
      setReasonError(t('platform.users.reasonRequired'));
      return;
    }
    setReasonError('');
    setBusy(true);
    try {
      await apiData(api.post(`/admin/users/${target.id}/block`, { blocked: target.status !== 'blocked', reason: reason.trim() }));
      toast.success(target.status === 'blocked' ? t('platform.users.unblockedToast') : t('platform.users.blockedToast'));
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
      <PageHeader title={t('platform.users.title')} description={t('platform.users.description')} />

      <Card>
        <CardHeader
          title={t('platform.users.registeredAccounts')}
          description={t('platform.users.adminsNotBlocked')}
          action={
            <form onSubmit={(event) => { event.preventDefault(); setPage(1); setQuery(search); }} className="flex gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input className="w-56 pl-9" placeholder={t('platform.users.searchPlaceholder')} value={search} onChange={(event) => setSearch(event.target.value)} maxLength={120} />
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
                    <th>{t('platform.users.user')}</th>
                    <th>{t('platform.users.membership')}</th>
                    <th>{t('platform.users.joined')}</th>
                    <th>{t('platform.users.status')}</th>
                    <th className="text-right">{t('platform.users.actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((user) => (
                    <tr key={user.id}>
                      <td>
                        <p className="text-sm font-medium text-slate-900">{user.name}</p>
                        <p className="text-xs text-slate-500">{user.email}</p>
                        <p className="mt-0.5 text-xs text-slate-400">{user.phone || t('common.noPhone')}</p>
                      </td>
                      <td>
                        {user.membership?.group ? (
                          <div>
                            <p className="text-sm text-slate-800">{user.membership.group.name}</p>
                            <p className="text-xs text-slate-500">{humanize(user.membership.role)} · {humanize(user.membership.group.status)}</p>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">{t('platform.users.noActiveGroup')}</span>
                        )}
                      </td>
                      <td className="text-sm text-slate-500">{formatDate(user.createdAt, { withTime: false })}</td>
                      <td>
                        <div className="flex flex-col gap-1">
                          <Badge status={user.status === 'blocked' ? 'blocked' : 'active'}>{humanize(user.status)}</Badge>
                          {user.platformRole === 'platform_admin' ? <Badge status="approved">{t('platform.users.platformAdmin')}</Badge> : null}
                        </div>
                        {user.status === 'blocked' && user.blockedReason ? <p className="mt-1 max-w-48 text-xs text-red-600">{user.blockedReason}</p> : null}
                      </td>
                      <td className="text-right">
                        {user.platformRole === 'platform_admin' ? (
                          <span className="text-xs text-slate-400">{t('platform.users.protected')}</span>
                        ) : (
                          <Button
                            size="sm"
                            variant={user.status === 'blocked' ? 'success' : 'danger'}
                            onClick={() => {
                              setTarget(user);
                              setReason('');
                              setReasonError('');
                            }}
                          >
                            {user.status === 'blocked' ? <ShieldCheck className="h-3.5 w-3.5" /> : <ShieldBan className="h-3.5 w-3.5" />}
                            {user.status === 'blocked' ? t('platform.users.unblock') : t('platform.users.block')}
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination pagination={data.pagination} onPage={setPage} />
          </>
        ) : (
          <EmptyState icon={UserCog} title={t('platform.users.noUsers')} description={t('platform.users.noUsersDesc')} />
        )}
      </Card>

      <Modal
        open={Boolean(target)}
        onClose={() => setTarget(null)}
        title={target?.status === 'blocked' ? t('platform.users.unblockTitle') : t('platform.users.blockTitle')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setTarget(null)}>{t('common.cancel')}</Button>
            <Button variant={target?.status === 'blocked' ? 'success' : 'danger'} onClick={submit} loading={busy}>
              {target?.status === 'blocked' ? t('platform.users.unblockTitle') : t('platform.users.blockTitle')}
            </Button>
          </>
        }
      >
        {target ? (
          <form onSubmit={submit} className="space-y-4">
            <p className="text-sm text-slate-600">
              {target.status === 'blocked'
                ? t('platform.users.restoreAccess', { name: target.name, email: target.email })
                : t('platform.users.blockAccess', { name: target.name, email: target.email })}
            </p>
            <Field label={t('platform.users.reason')} required error={reasonError}>
              <Textarea
                rows={3}
                value={reason}
                onChange={(event) => { setReason(event.target.value); setReasonError(''); }}
                placeholder={t('platform.users.reasonPlaceholder')}
                maxLength={500}
                aria-invalid={Boolean(reasonError)}
              />
            </Field>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
