import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Flag } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorState, Field, Modal, PageHeader, PageLoader, Pagination, Select, Textarea } from '../../components/ui.jsx';
import { useApi } from '../../lib/useApi.js';
import api, { apiData } from '../../api/client.js';
import { categoryLabel, formatDate } from '../../utils/format.js';

export default function PlatformProblemReportsPage() {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [target, setTarget] = useState(null);
  const [newStatus, setNewStatus] = useState('in_review');
  const [notes, setNotes] = useState('');
  const [notesError, setNotesError] = useState('');
  const [busy, setBusy] = useState(false);
  const { data, loading, error, reload } = useApi(
    () => apiData(api.get('/admin/problem-reports', { params: { page, limit: 20, ...(status ? { status } : {}) } })),
    [page, status]
  );

  const open = (report) => {
    setTarget(report);
    setNewStatus(report.status === 'open' ? 'in_review' : report.status);
    setNotes(report.resolutionNotes || '');
    setNotesError('');
  };

  const submit = async () => {
    if (['resolved', 'rejected'].includes(newStatus) && notes.trim().length < 3) {
      setNotesError(t('platform.problems.resolutionRequired'));
      return;
    }
    setNotesError('');
    setBusy(true);
    try {
      await apiData(api.patch(`/admin/problem-reports/${target.id}`, { status: newStatus, resolutionNotes: notes.trim() }));
      toast.success(t('platform.problems.updatedToast'));
      setTarget(null);
      await reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader title={t('platform.problems.title')} description={t('platform.problems.description')} />

      <Card>
        <CardHeader
          title={t('platform.problems.memberReports')}
          description={t('platform.problems.resolutionVisible')}
          action={
            <Select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} className="w-44">
              <option value="">{t('platform.problems.allStatuses')}</option>
              <option value="open">{t('common.open')}</option>
              <option value="in_review">{t('statuses.in_review')}</option>
              <option value="resolved">{t('statuses.resolved')}</option>
              <option value="rejected">{t('statuses.rejected')}</option>
            </Select>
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
                    <th>{t('platform.problems.report')}</th>
                    <th>{t('platform.problems.reporter')}</th>
                    <th>{t('platform.problems.group')}</th>
                    <th>{t('platform.problems.category')}</th>
                    <th>{t('platform.problems.date')}</th>
                    <th>{t('platform.problems.status')}</th>
                    <th className="text-right">{t('platform.problems.action')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((report) => (
                    <tr key={report.id}>
                      <td>
                        <p className="font-mono text-xs text-slate-500">{report.reference}</p>
                        <p className="mt-0.5 max-w-sm truncate text-sm text-slate-700">{report.description}</p>
                      </td>
                      <td>
                        <p className="text-sm text-slate-800">{report.reporter?.name || t('common.user')}</p>
                        <p className="text-xs text-slate-500">{report.reporter?.email}</p>
                      </td>
                      <td className="text-sm text-slate-600">{report.group?.name || t('common.none')}</td>
                      <td className="text-sm text-slate-500">{categoryLabel(report.category)}</td>
                      <td className="text-sm text-slate-500">{formatDate(report.createdAt, { withTime: false })}</td>
                      <td><Badge status={report.status} /></td>
                      <td className="text-right"><Button size="sm" variant="secondary" onClick={() => open(report)}>{t('platform.problems.review')}</Button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination pagination={data.pagination} onPage={setPage} />
          </>
        ) : (
          <EmptyState icon={Flag} title={t('platform.problems.noReports')} description={t('platform.problems.noReportsDesc')} />
        )}
      </Card>

      <Modal
        open={Boolean(target)}
        onClose={() => setTarget(null)}
        title={t('platform.problems.reviewTitle')}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setTarget(null)}>{t('common.cancel')}</Button>
            <Button onClick={submit} loading={busy}>{t('platform.problems.update')}</Button>
          </>
        }
      >
        {target ? (
          <div className="space-y-4">
            <div className="rounded-lg bg-slate-50 px-4 py-3 text-sm">
              <p className="text-xs text-slate-500">{target.reference} · {formatDate(target.createdAt)}</p>
              <p className="mt-2 whitespace-pre-wrap text-slate-800">{target.description}</p>
              <p className="mt-2 text-xs text-slate-500">{target.reporter?.name} ({target.reporter?.email}) · {target.group?.name}</p>
            </div>
            <Field label={t('platform.problems.statusLabel')}>
              <Select value={newStatus} onChange={(event) => setNewStatus(event.target.value)}>
                <option value="open">{t('common.open')}</option>
                <option value="in_review">{t('statuses.in_review')}</option>
                <option value="resolved">{t('statuses.resolved')}</option>
                <option value="rejected">{t('statuses.rejected')}</option>
              </Select>
            </Field>
            <Field label={t('platform.problems.resolutionNotes')} hint={t('platform.problems.resolutionHint')} error={notesError}>
              <Textarea
                rows={4}
                value={notes}
                onChange={(event) => { setNotes(event.target.value); setNotesError(''); }}
                maxLength={3000}
                aria-invalid={Boolean(notesError)}
              />
            </Field>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
