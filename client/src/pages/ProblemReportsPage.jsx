import { useState } from 'react';
import { Flag, MessageSquarePlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { Badge, Button, Card, EmptyState, ErrorState, Field, Modal, PageHeader, PageLoader, Select, Textarea } from '../components/ui.jsx';
import { useApi } from '../lib/useApi.js';
import { useAuth } from '../context/AuthContext.jsx';
import api, { apiData } from '../api/client.js';
import { formatDate } from '../utils/format.js';

const CATEGORIES = ['contributions', 'loans', 'group_admin', 'ledger', 'account', 'other'];

export default function ProblemReportsPage() {
  const { group } = useAuth();
  const { t } = useTranslation();
  const { data, loading, error, reload } = useApi(() => apiData(api.get('/problem-reports/me')), []);
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState('contributions');
  const [description, setDescription] = useState('');
  const [descriptionError, setDescriptionError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (description.trim().length < 10) {
      setDescriptionError(t('problems.validation'));
      return;
    }
    setDescriptionError('');
    setSaving(true);
    try {
      await apiData(api.post('/problem-reports', { groupId: group.id, category, description: description.trim() }));
      toast.success(t('problems.submittedToast'));
      setOpen(false);
      setDescription('');
      setDescriptionError('');
      await reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <PageLoader label={t('problems.loading')} />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  return (
    <div>
      <PageHeader
        title={t('problems.title')}
        description={t('problems.description')}
        actions={<Button onClick={() => setOpen(true)}><MessageSquarePlus className="h-4 w-4" /> {t('problems.reportProblem')}</Button>}
      />

      {data?.length ? (
        <div className="space-y-4">
          {data.map((report) => (
            <Card key={report.id}>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge status={report.status} />
                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t(`categories.${report.category}`, { defaultValue: report.category })}</span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-500">
                    {report.reference} · {formatDate(report.createdAt)}
                  </p>
                </div>
                <span className="text-xs text-slate-400">{report.group?.name || group.name}</span>
              </div>
              <div className="px-5 py-4">
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{report.description}</p>
                {report.resolutionNotes ? (
                  <div className="mt-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                    <p className="font-semibold">{t('problems.supportResponse')}</p>
                    <p className="mt-1 whitespace-pre-wrap">{report.resolutionNotes}</p>
                    {report.resolvedAt ? <p className="mt-1 text-xs text-emerald-700/70">{formatDate(report.resolvedAt)}</p> : null}
                  </div>
                ) : null}
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card>
          <EmptyState icon={Flag} title={t('problems.noReports')} description={t('problems.noReportsDesc')} action={<Button size="sm" onClick={() => setOpen(true)}>{t('problems.reportProblem')}</Button>} />
        </Card>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t('problems.reportProblem')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>{t('common.cancel')}</Button>
            <Button onClick={submit} loading={saving}>{t('problems.submitReport')}</Button>
          </>
        }
      >
        <form onSubmit={submit} className="space-y-4">
          <Field label={t('problems.category')}>
            <Select value={category} onChange={(event) => setCategory(event.target.value)}>
              {CATEGORIES.map((value) => (
                <option key={value} value={value}>{t(`categories.${value}`)}</option>
              ))}
            </Select>
          </Field>
          <Field label={t('problems.whatHappened')} hint={t('problems.whatHappenedHint')} error={descriptionError}>
            <Textarea
              rows={6}
              value={description}
              onChange={(event) => { setDescription(event.target.value); setDescriptionError(''); }}
              maxLength={3000}
              placeholder={t('problems.placeholder')}
              aria-invalid={Boolean(descriptionError)}
            />
          </Field>
          <p className="text-xs text-slate-500">{t('problems.privacy')}</p>
        </form>
      </Modal>
    </div>
  );
}
