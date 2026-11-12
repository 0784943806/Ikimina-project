import { useTranslation } from 'react-i18next';
import { formatMonth, formatRwf, formatNumber } from '../../utils/format.js';

export default function MetricsTable({ metrics, dense = false }) {
  const { t } = useTranslation();
  if (!metrics) return null;
  const rows = [
    [t('metrics.reportingMonth'), formatMonth(metrics.reportingMonth, metrics.language === 'rw' ? 'rw' : 'en'), false],
    [t('metrics.totalContributions'), formatRwf(metrics.totalContributions), true],
    [t('metrics.contributionPayments'), formatNumber(metrics.contributionCount), false],
    [t('metrics.currentPoolBalance'), formatRwf(metrics.currentPoolBalance), true],
    [t('metrics.membersWhoPaid'), t('metrics.of', { paid: metrics.membersWhoPaid, total: metrics.totalMembers }), false],
    [t('metrics.membersBehind'), formatNumber(metrics.membersBehind), false],
    [t('metrics.newLoans'), formatRwf(metrics.newLoansTotal), true],
    [t('metrics.newLoanCount'), formatNumber(metrics.newLoansCount), false],
    [t('metrics.repaymentsReceived'), formatRwf(metrics.repaymentsTotal), true],
    [t('metrics.repaymentCount'), formatNumber(metrics.repaymentsCount), false],
    [t('metrics.overdueLoans'), formatNumber(metrics.overdueLoansCount), false],
    [t('metrics.totalOutstanding'), formatRwf(metrics.totalOutstandingLoanBalance), true]
  ];
  return (
    <div className="table-shell rounded-lg">
      <table className={`table-base ${dense ? 'text-xs' : ''}`}>
        <thead>
          <tr>
            <th>{t('metrics.backendMetric')}</th>
            <th className="text-right">{t('metrics.verifiedValue')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, value, emphasis]) => (
            <tr key={label}>
              <td className="text-sm text-slate-600">{label}</td>
              <td className={`text-right text-sm ${emphasis ? 'font-semibold text-slate-900' : 'text-slate-700'}`}>{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
