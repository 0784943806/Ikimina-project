import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, ArrowLeft, CheckCircle2, Languages, Megaphone, Save, Sparkles } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button, Card, CardBody, CardHeader, ErrorState, Field, Input, PageHeader, PageLoader, Select, Textarea } from '../../components/ui.jsx';
import MetricsTable from '../../components/reports/MetricsTable.jsx';
import PublishReportModal from '../../components/reports/PublishReportModal.jsx';
import { useApi } from '../../lib/useApi.js';
import { useAuth } from '../../context/AuthContext.jsx';
import api, { apiData } from '../../api/client.js';
import { currentMonthKey, lastMonths } from '../../utils/format.js';

export default function ReportGeneratorPage() {
  const { t } = useTranslation();
  const { group } = useAuth();
  const navigate = useNavigate();
  const options = lastMonths(12);
  const [month, setMonth] = useState(currentMonthKey());
  const [language, setLanguage] = useState('en');
  const [result, setResult] = useState(null);
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [draftErrors, setDraftErrors] = useState({});
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const existing = useApi(() => apiData(api.get(`/groups/${group.id}/monthly-reports`)), [group.id]);

  if (existing.loading) return <PageLoader />;
  if (existing.error) return <ErrorState error={existing.error} onRetry={existing.reload} />;

  const alreadySaved = (existing.data || []).find((report) => report.reportingMonth === month && report.language === language);

  const generate = async () => {
    setGenerating(true);
    setResult(null);
    try {
      const data = await apiData(
        api.post(`/groups/${group.id}/monthly-reports/generate`, { reportingMonth: month, language })
      );
      setResult(data);
      setTitle(data.draft?.title || '');
      setText(data.draft?.report || '');
      if (data.aiAvailable) toast.success(t('reports.aiGeneratedToast'));
      else toast.error(t('reports.aiUnavailableToast'));
    } catch (error) {
      toast.error(error.message);
    } finally {
      setGenerating(false);
    }
  };

  const validateDraft = () => {
    const errors = {};
    if (title.trim().length < 3) errors.title = t('reports.titleRequired');
    if (text.trim().length < 40) errors.text = t('reports.reportMin');
    setDraftErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const persistDraft = () =>
    apiData(
      api.post(`/groups/${group.id}/monthly-reports`, {
        reportingMonth: month,
        language,
        title: title.trim(),
        report: text.trim(),
        source: result?.aiAvailable ? 'ai' : 'manual'
      })
    );

  const save = async () => {
    if (!validateDraft()) return;
    setSaving(true);
    try {
      const saved = await persistDraft();
      toast.success(t('reports.savedToast'));
      navigate(`/reports/${saved.id}`);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  };

  const publish = async () => {
    if (!validateDraft()) {
      setPublishOpen(false);
      return;
    }
    setPublishing(true);
    let saved;
    try {
      saved = await persistDraft();
      const published = await apiData(api.post(`/monthly-reports/${saved.id}/publish`));
      toast.success(t('reports.publishedToast', { group: group.name }));
      setPublishOpen(false);
      window.dispatchEvent(new Event('ibimina:notifications-changed'));
      navigate(`/reports/${published.id}`);
    } catch (error) {
      toast.error(error.message);
      if (saved) {
        setPublishOpen(false);
        await existing.reload();
        navigate(`/reports/${saved.id}`);
      }
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl">
      <Link to="/group/reports" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" /> {t('reports.back')}
      </Link>
      <PageHeader title={t('reports.generatorTitle')} description={t('reports.generatorDescription')} />

      <Card>
        <CardHeader title={t('reports.settings')} description={t('reports.settingsDesc')} />
        <CardBody>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('reports.month')}>
              <Select value={month} onChange={(event) => { setMonth(event.target.value); setResult(null); }}>
                {options.map((value) => (
                  <option key={value} value={value}>{value}</option>
                ))}
              </Select>
            </Field>
            <Field label={t('reports.language')}>
              <Select value={language} onChange={(event) => { setLanguage(event.target.value); setResult(null); }}>
                <option value="en">{t('common.english')}</option>
                <option value="rw">{t('common.kinyarwanda')}</option>
              </Select>
            </Field>
          </div>
          {alreadySaved ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              <span>
                {alreadySaved.status === 'published'
                  ? t('reports.alreadyPublished', { language: language === 'rw' ? t('common.kinyarwanda') : t('common.english') })
                  : t('reports.savedExists', { language: language === 'rw' ? t('common.kinyarwanda') : t('common.english') })}
              </span>
              <Link to={`/reports/${alreadySaved.id}`} className="font-semibold underline">{t('reports.openSaved')}</Link>
            </div>
          ) : null}
          <Button className="mt-4" onClick={generate} loading={generating}>
            <Sparkles className="h-4 w-4" /> {result ? t('reports.regenerate') : t('reports.generate')}
          </Button>
        </CardBody>
      </Card>

      {result ? (
        <div className="mt-6 space-y-6">
          <Card>
            <CardHeader
              title={t('reports.verifiedFirst')}
              description={t('reports.verifiedFirstDesc')}
              action={<span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600"><CheckCircle2 className="h-3.5 w-3.5" /> {t('reports.backendCalculated')}</span>}
            />
            <CardBody>
              <MetricsTable metrics={{ ...result.metrics, language }} />
              {result.metrics.membersBehindNames?.length ? (
                <div className="mt-4 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
                  <span className="font-semibold">{t('reports.membersBehind')}</span> {result.metrics.membersBehindNames.join(', ')}
                  <p className="mt-1 text-xs">{t('reports.namesIncluded')}</p>
                </div>
              ) : null}
            </CardBody>
          </Card>

          {!result.aiAvailable ? (
            <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-4 text-sm text-amber-800">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="font-semibold">{t('reports.aiUnavailable')}</p>
                <p className="mt-1">{result.error?.message || t('reports.aiProviderError')}</p>
                <p className="mt-1 text-xs">{t('reports.writeManual')}</p>
              </div>
            </div>
          ) : null}

          <Card>
            <CardHeader
              title={t('reports.draft')}
              description={result.aiAvailable ? t('reports.draftDescAi') : t('reports.draftDescManual')}
              action={<span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500"><Languages className="h-3.5 w-3.5" /> {language === 'rw' ? t('common.kinyarwanda') : t('common.english')}</span>}
            />
            <CardBody>
              <div className="space-y-4">
                <Field label={t('reports.titleLabel')} error={draftErrors.title}>
                  <Input
                    value={title}
                    onChange={(event) => { setTitle(event.target.value); setDraftErrors((current) => ({ ...current, title: undefined })); }}
                    maxLength={200}
                    placeholder={t('reports.titlePlaceholder')}
                    aria-invalid={Boolean(draftErrors.title)}
                  />
                </Field>
                <Field label={t('reports.textLabel')} hint={t('reports.textHint', { count: text.length })} error={draftErrors.text}>
                  <Textarea
                    rows={12}
                    value={text}
                    onChange={(event) => { setText(event.target.value); setDraftErrors((current) => ({ ...current, text: undefined })); }}
                    maxLength={8000}
                    placeholder={t('reports.textPlaceholder')}
                    aria-invalid={Boolean(draftErrors.text)}
                  />
                </Field>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="max-w-md text-xs text-slate-500">
                    {t('reports.saveNotice')}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" onClick={save} loading={saving} disabled={Boolean(alreadySaved)}>
                      <Save className="h-4 w-4" /> {t('reports.saveDraft')}
                    </Button>
                    <Button variant="success" onClick={() => setPublishOpen(true)} disabled={Boolean(alreadySaved) || publishing}>
                      <Megaphone className="h-4 w-4" /> {t('reports.publishToGroup')}
                    </Button>
                  </div>
                </div>
              </div>
            </CardBody>
          </Card>
        </div>
      ) : null}

      <PublishReportModal
        open={publishOpen}
        onClose={() => setPublishOpen(false)}
        onConfirm={publish}
        loading={publishing}
        groupName={group.name}
        reportingMonth={month}
        language={language}
      />
    </div>
  );
}
