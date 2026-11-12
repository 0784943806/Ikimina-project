import i18next from '../i18n/index.js';

function languageCode() {
  return i18next.resolvedLanguage?.startsWith('rw') ? 'rw' : 'en';
}

export function formatRwf(value, { compact = false } = {}) {
  const amount = Number(value || 0);
  if (compact && Math.abs(amount) >= 1_000_000) return `${(amount / 1_000_000).toFixed(1)}M RWF`;
  if (compact && Math.abs(amount) >= 1_000) return `${Math.round(amount / 1_000)}K RWF`;
  return `${amount.toLocaleString(languageCode() === 'rw' ? 'rw-RW' : 'en-RW')} RWF`;
}

export function formatNumber(value) {
  return Number(value || 0).toLocaleString(languageCode() === 'rw' ? 'rw-RW' : 'en-RW');
}

export function formatDate(value, { withTime = true } = {}) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(languageCode() === 'rw' ? 'rw-RW' : 'en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {})
  });
}

export function formatMonth(value, language = languageCode()) {
  if (!value) return '—';
  const [year, month] = value.split('-').map(Number);
  if (!year || !month) return value;
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleString(language === 'rw' ? 'rw-RW' : 'en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC'
  });
}

export function currentMonthKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function lastMonths(count = 6) {
  const now = new Date();
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(Date.UTC(now.getFullYear(), now.getMonth() - (count - 1 - index), 1));
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
  });
}

export function statusTone(status) {
  switch (status) {
    case 'active':
    case 'repaid':
    case 'resolved':
    case 'published':
    case 'completed':
      return 'bg-emerald-50 text-emerald-700 ring-emerald-200';
    case 'draft':
      return 'bg-canvas text-muted ring-line';
    case 'pending_approval':
    case 'in_review':
    case 'partially_repaid':
      return 'bg-amber-50 text-amber-700 ring-amber-200';
    case 'overdue':
    case 'rejected':
    case 'blocked':
    case 'frozen':
      return 'bg-red-50 text-red-700 ring-red-200';
    case 'approved':
      return 'bg-brand-soft text-brand-strong ring-brand-border';
    default:
      return 'bg-canvas text-muted ring-line';
  }
}

export function humanize(value) {
  if (!value) return '';
  const key = `statuses.${value}`;
  return i18next.exists(key) ? i18next.t(key) : String(value).replaceAll('_', ' ');
}

export function transactionLabel(value) {
  if (!value) return '';
  const key = `transactionTypes.${value}`;
  return i18next.exists(key) ? i18next.t(key) : humanize(value);
}

export function accountLabel(value) {
  if (!value) return '';
  const key = `accountTypes.${value}`;
  return i18next.exists(key) ? i18next.t(key) : humanize(value);
}

export function categoryLabel(value) {
  if (!value) return '';
  const key = `categories.${value}`;
  return i18next.exists(key) ? i18next.t(key) : String(value).replaceAll('_', ' ');
}

export function idempotencyKey() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function shortId(value) {
  return value ? String(value).slice(-8).toUpperCase() : '—';
}
