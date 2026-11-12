import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ShieldCheck } from 'lucide-react';
import { Card, CardHeader, EmptyState, ErrorState, PageHeader, PageLoader, Pagination } from '../../components/ui.jsx';
import { useApi } from '../../lib/useApi.js';
import api, { apiData } from '../../api/client.js';
import { formatDate } from '../../utils/format.js';

export default function PlatformAuditPage() {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const { data, loading, error, reload } = useApi(() => apiData(api.get('/admin/audit-logs', { params: { page, limit: 50 } })), [page]);

  return (
    <div>
      <PageHeader title={t('platform.audit.title')} description={t('platform.audit.description')} />
      <Card>
        <CardHeader title={t('platform.audit.recent')} description={t('platform.audit.recentDesc')} />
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
                    <th>{t('platform.audit.action')}</th>
                    <th>{t('platform.audit.actor')}</th>
                    <th>{t('platform.audit.target')}</th>
                    <th>{t('platform.audit.reason')}</th>
                    <th>{t('platform.audit.date')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((entry) => (
                    <tr key={entry._id}>
                      <td className="text-sm font-medium text-slate-800">{t(`platform.audit.actions.${entry.action}`, { defaultValue: entry.action })}</td>
                      <td>
                        <p className="text-sm text-slate-800">{entry.actor?.name || t('common.system')}</p>
                        <p className="text-xs text-slate-500">{entry.actor?.email}</p>
                      </td>
                      <td className="text-sm text-slate-600">{t(`platform.audit.targets.${entry.targetType}`, { defaultValue: entry.targetType })}{entry.targetId ? ` · ${String(entry.targetId).slice(-6)}` : ''}</td>
                      <td className="max-w-xs text-sm text-slate-500">{entry.reason || t('common.none')}</td>
                      <td className="text-sm text-slate-500">{formatDate(entry.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination pagination={data.pagination} onPage={setPage} />
          </>
        ) : (
          <EmptyState icon={ShieldCheck} title={t('platform.audit.noEntries')} description={t('platform.audit.noEntriesDesc')} />
        )}
      </Card>
    </div>
  );
}
