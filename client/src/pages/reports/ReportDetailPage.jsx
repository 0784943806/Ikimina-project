import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Megaphone, Pencil, Printer, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Button, Card, CardBody, CardHeader, ErrorState, Field, Input, Modal, PageLoader, Textarea } from '../../components/ui.jsx';
import MetricsTable from '../../components/reports/MetricsTable.jsx';
import PublishReportModal from '../../components/reports/PublishReportModal.jsx';
import { useApi } from '../../lib/useApi.js';
import { useAuth } from '../../context/AuthContext.jsx';
import api, { apiData } from '../../api/client.js';
import { formatDate, formatMonth } from '../../utils/format.js';

export default function ReportDetailPage() {
  const { t } = useTranslation();
  const { reportId } = useParams();
  const { isGroupAdmin, group } = useAuth();
  const { data, loading, error, reload } = useApi(() => apiData(api.get(`/monthly-reports/${reportId}`)), [reportId]);
  const [editing, setEditing] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [editErrors, setEditErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);

  if (loading) return <PageLoader label={t('reports.detailLoading')} />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const report = data;

  const openEdit = () => {
    setTitle(report.title);
    setText(report.report);
    setEditErrors({});
    setEditing(true);
  };

  const save = async () => {
    const errors = {};
    if (title.trim().length < 3) errors.title = t('reports.titleRequired');
    if (text.trim().length < 40) errors.text = t('reports.reportMin');
    setEditErrors(errors);
    if (Object.keys(errors).length) return;
    setSaving(true);
    try {
      await apiData(api.put(`/monthly-reports/${report.id}`, { title: title.trim(), report: text.trim() }));
      toast.success(t('reports.reportUpdatedToast'));
      setEditing(false);
      await reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const publish = async () => {
    setPublishing(true);
    try {
      await apiData(api.post(`/monthly-reports/${report.id}/publish`));
      toast.success(t('reports.publishedToast', { group: group?.name || '' }));
      setPublishOpen(false);
      window.dispatchEvent(new Event('ibimina:notifications-changed'));
      await reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl">
      <Link to="/group/reports" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" /> {t('reports.back')}
      </Link>

      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <Badge status={report.status}>{report.status === 'published' ? t('reports.published') : t('reports.draftBadge')}</Badge>
            <Badge status={report.language === 'rw' ? 'approved' : 'active'}>{report.language === 'rw' ? t('common.kinyarwanda') : t('common.english')}</Badge>
            <span className="text-sm text-slate-500">{formatMonth(report.reportingMonth, report.language)}</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{report.title}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {t('reports.preparedBy', { name: report.author?.name || t('common.groupAdmin'), date: formatDate(report.createdAt) })}
          </p>
          {report.status === 'published' ? (
            <p className="mt-1 text-sm text-slate-500">
              {t('reports.publishedBy', {
                name: report.publishedBy?.name || t('common.groupAdmin'),
                date: formatDate(report.publishedAt)
              })}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> {t('reports.print')}
          </Button>
          {isGroupAdmin && report.status === 'draft' ? (
            <Button variant="secondary" onClick={openEdit}>
              <Pencil className="h-4 w-4" /> {t('reports.edit')}
            </Button>
          ) : null}
          {isGroupAdmin && report.status === 'draft' ? (
            <Button variant="success" onClick={() => setPublishOpen(true)}>
              <Megaphone className="h-4 w-4" /> {t('reports.publishToGroup')}
            </Button>
          ) : null}
        </div>
      </div>

      <Card>
        <CardBody>
          <div className="prose prose-sm max-w-none text-slate-700">
            {report.report.split(/\n+/).filter(Boolean).map((paragraph, index) => (
              <p key={index} className="mb-3 leading-relaxed">{paragraph}</p>
            ))}
          </div>
          <div className="mt-5 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            {report.disclaimer}
          </div>
        </CardBody>
      </Card>

      <Card className="mt-6">
        <CardHeader title={t('reports.verifiedFigures')} description={t('reports.verifiedDesc')} />
        <CardBody>
          <MetricsTable metrics={{ ...report.metrics, language: report.language }} />
        </CardBody>
      </Card>

      <Modal
        open={editing}
        onClose={() => setEditing(false)}
        title={t('reports.editTitle')}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(false)}>{t('common.cancel')}</Button>
            <Button onClick={save} loading={saving}>{t('common.saveChanges')}</Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="rounded-lg bg-blue-50 px-4 py-3 text-xs text-blue-800">
            {t('reports.editNotice')}
          </div>
          <Field label={t('reports.titleLabel')} error={editErrors.title}>
            <Input
              value={title}
              onChange={(event) => { setTitle(event.target.value); setEditErrors((current) => ({ ...current, title: undefined })); }}
              maxLength={200}
              aria-invalid={Boolean(editErrors.title)}
            />
          </Field>
          <Field label={t('reports.reportLabel')} hint={t('reports.characters', { count: text.length })} error={editErrors.text}>
            <Textarea
              rows={12}
              value={text}
              onChange={(event) => { setText(event.target.value); setEditErrors((current) => ({ ...current, text: undefined })); }}
              maxLength={8000}
              aria-invalid={Boolean(editErrors.text)}
            />
          </Field>
        </div>
      </Modal>

      <PublishReportModal
        open={publishOpen}
        onClose={() => setPublishOpen(false)}
        onConfirm={publish}
        loading={publishing}
        groupName={group?.name || ''}
        reportingMonth={report.reportingMonth}
        language={report.language}
      />
    </div>
  );
}
