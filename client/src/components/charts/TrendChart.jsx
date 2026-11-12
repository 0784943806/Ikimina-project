import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useTranslation } from 'react-i18next';
import { formatMonth, formatRwf } from '../../utils/format.js';

function ChartTooltip({ active, payload, label }) {
  const { t } = useTranslation();
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-[190px] rounded-lg border border-line bg-surface p-3 shadow-lg">
      <p className="mb-2 text-xs font-semibold text-navy">{label}</p>
      <div className="space-y-2">
        {payload.map((entry) => {
          const hasActivity = Number(entry.value) !== 0;
          return (
            <div key={entry.dataKey} className="flex items-center justify-between gap-5 text-xs">
              <span className="flex items-center gap-1.5 text-muted">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
                {entry.name}
              </span>
              <span className={hasActivity ? 'font-semibold tabular-nums text-navy' : 'font-medium text-muted-soft'}>
                {hasActivity ? formatRwf(entry.value) : t('dashboard.noActivityValue')}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function TrendChart({ data = [], series = [], height = 300 }) {
  const rows = data.map((row) => ({ ...row, label: formatMonth(row.month) }));
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 4, right: 0, left: -18, bottom: 0 }} barGap={2} barCategoryGap="22%">
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} tick={{ fontSize: 11, fill: '#64748B' }} />
          <YAxis
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: '#64748B' }}
            tickFormatter={(value) => (value === 0 ? '0' : `${Math.round(value / 1000)}k`)}
            width={48}
            domain={[0, 'auto']}
            allowDecimals={false}
            tickCount={5}
          />
          <Tooltip
            content={<ChartTooltip />}
            cursor={{ fill: '#F1F5F9' }}
          />
          {series.map(({ key, name, color }) => (
            <Bar key={key} dataKey={key} name={name} fill={color} radius={[4, 4, 0, 0]} maxBarSize={32} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
