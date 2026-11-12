import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { FileBarChart, Languages, Plus, Sparkles } from 'lucide-react';
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, PageLoader } from '../../components/ui.jsx';
import { useApi } from '../../lib/useApi.js';
import { useAuth } from '../../context/AuthContext.jsx';
import api, { apiData } from '../../api/client.js';
import { formatDate, formatMonth } from '../../utils/format.js';

export default function ReportsPage() {
  const { t } = useTranslation();
  const { group, isGroupAdmin } = useAuth();
  const { data, loading, error, reload } = useApi(() => apiData(api.get(`/groups/${group.id}/monthly-reports`)), [group.id]);

  if (loading) return <PageLoader label={t('reports.loading')} />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const reports = data || [];
  return (
    <div>
      <PageHeader
        title={isGroupAdmin ? t('reports.title') : t('reports.memberTitle')}
        description={isGroupAdmin ? t('reports.description') : t('reports.memberDescription')}
        actions={
          isGroupAdmin ? (
            <Link to="/group/reports/new">
              <Button>
                <Sparkles className="h-4 w-4" /> {t('reports.generateReport')}
              </Button>
            </Link>
          ) : null
        }
      />

      <div className="mb-6 rounded-lg border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-800">
        {isGroupAdmin ? t('reports.notice') : t('reports.memberNotice')}
      </div>

      {reports.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          {reports.map((report) => (
            <Link key={report.id} to={`/reports/${report.id}`}>
              <Card className="h-full p-5 transition hover:border-blue-200 hover:shadow-md">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                      <FileBarChart className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{report.title}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {formatMonth(report.reportingMonth, report.language)} · {report.language === 'rw' ? t('common.kinyarwanda') : t('common.english')}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <Badge status={report.status}>
                      {report.status === 'published' ? t('reports.published') : t('reports.draftBadge')}
                    </Badge>
                    <Badge status={report.language === 'rw' ? 'approved' : 'active'}>
                      <Languages className="mr-1 h-3 w-3" /> {report.language.toUpperCase()}
                    </Badge>
                  </div>
                </div>
                <p className="mt-3 line-clamp-2 text-sm text-slate-600">{report.report}</p>
                <div className="mt-4 flex items-center justify-between gap-3 text-xs text-slate-400">
                  <span className="truncate">
                    {report.status === 'published'
                      ? t('reports.publishedByShort', { name: report.publishedBy?.name || report.author?.name || t('common.groupAdmin') })
                      : t('reports.draftBy', { name: report.author?.name || t('common.groupAdmin') })}
                  </span>
                  <span className="shrink-0">
                    {formatDate(report.publishedAt || report.createdAt, { withTime: false })}
                  </span>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      ) : (
        <Card>
          <EmptyState
            icon={FileBarChart}
            title={isGroupAdmin ? t('reports.noReports') : t('reports.noReportsMemberTitle')}
            description={isGroupAdmin ? t('reports.noReportsAdmin') : t('reports.noReportsMember')}
            action={isGroupAdmin ? <Link to="/group/reports/new"><Button size="sm"><Plus className="h-3.5 w-3.5" /> {t('reports.generateReport')}</Button></Link> : null}
          />
        </Card>
      )}
    </div>
  );
}
