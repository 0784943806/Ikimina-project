import { useTranslation } from 'react-i18next';
import { Megaphone } from 'lucide-react';
import { Button, Modal } from '../ui.jsx';
import { formatMonth } from '../../utils/format.js';

export default function PublishReportModal({ open, onClose, onConfirm, loading, groupName, reportingMonth, language }) {
  const { t } = useTranslation();
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('reports.publishConfirmTitle')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{t('common.cancel')}</Button>
          <Button variant="success" onClick={onConfirm} loading={loading}>
            <Megaphone className="h-4 w-4" /> {t('reports.confirmPublish')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-lg border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-800">
          <Megaphone className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{t('reports.publishConfirmMessage')}</p>
        </div>
        <dl className="grid gap-3 rounded-lg bg-slate-50 px-4 py-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t('reports.confirmGroup')}</dt>
            <dd className="mt-0.5 font-medium text-slate-800">{groupName}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t('reports.confirmMonth')}</dt>
            <dd className="mt-0.5 font-medium text-slate-800">{formatMonth(reportingMonth, language)}</dd>
          </div>
        </dl>
        <p className="text-xs text-slate-500">{t('reports.publishConfirmHint')}</p>
      </div>
    </Modal>
  );
}
