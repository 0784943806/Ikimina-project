const OFFSET_MS = 2 * 60 * 60 * 1000;

export function kigaliParts(date = new Date()) {
  const shifted = new Date(date.getTime() + OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hours: shifted.getUTCHours(),
    minutes: shifted.getUTCMinutes()
  };
}

function kigaliMidnightUtc(year, month, day) {
  return new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0) - OFFSET_MS);
}

export function startOfMonthKigali(year, month) {
  return kigaliMidnightUtc(year, month, 1);
}

export function endOfMonthKigaliExclusive(year, month) {
  return startOfMonthKigali(month === 12 ? year + 1 : year, month === 12 ? 1 : month + 1);
}

export function monthBounds(year, month) {
  return { start: startOfMonthKigali(year, month), end: endOfMonthKigaliExclusive(year, month) };
}

export function monthLabel(year, month, language = 'en') {
  const date = new Date(Date.UTC(year, month - 1, 1));
  return date.toLocaleString(language === 'rw' ? 'rw-RW' : 'en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export function parseReportingMonth(value) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(value || ''));
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  const { start, end } = monthBounds(year, month);
  return { year, month, start, end, monthKey: value };
}

export function startOfIsoWeekKigali(date) {
  const parts = kigaliParts(date);
  const local = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  const day = local.getUTCDay() || 7;
  local.setUTCDate(local.getUTCDate() - day + 1);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), 0, 0, 0, 0) - OFFSET_MS);
}

export function isoWeekKey(date) {
  const parts = kigaliParts(date);
  const local = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  const day = local.getUTCDay() || 7;
  local.setUTCDate(local.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(local.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((local - yearStart) / 86400000 + 1) / 7);
  return `${local.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

export function contributionPeriodFor(group, date = new Date()) {
  if (group.contributionFrequency === 'weekly') {
    const start = startOfIsoWeekKigali(date);
    const end = new Date(start.getTime() + 7 * 86400000);
    return { periodKey: isoWeekKey(date), startDate: start, endDate: end, dueDate: new Date(end.getTime() - 1) };
  }
  const parts = kigaliParts(date);
  const { start, end } = monthBounds(parts.year, parts.month);
  return {
    periodKey: `${parts.year}-${String(parts.month).padStart(2, '0')}`,
    startDate: start,
    endDate: end,
    dueDate: new Date(end.getTime() - 1)
  };
}

export function periodsCoveringMonth(group, year, month) {
  if (group.contributionFrequency !== 'weekly') {
    const { start, end } = monthBounds(year, month);
    return [{ periodKey: `${year}-${String(month).padStart(2, '0')}`, startDate: start, endDate: end, dueDate: new Date(end.getTime() - 1) }];
  }
  const periods = [];
  const { start, end } = monthBounds(year, month);
  let cursor = start;
  while (cursor < end) {
    const period = contributionPeriodFor(group, cursor);
    if (!periods.some((p) => p.periodKey === period.periodKey)) periods.push(period);
    cursor = new Date(cursor.getTime() + 86400000);
  }
  return periods;
}

export function addDays(date, days) {
  return new Date(date.getTime() + days * 86400000);
}
