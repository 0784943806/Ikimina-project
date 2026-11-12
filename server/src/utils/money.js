export function isValidAmount(value) {
  return Number.isSafeInteger(value) && value > 0;
}

export function toWholeRwf(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error('Amount must be a finite number.');
  }
  return Math.round(value);
}

export function formatRwf(value) {
  return `${Number(value || 0).toLocaleString('en-RW')} RWF`;
}

export function calculateFlatInterest(principal, ratePercent) {
  if (!isValidAmount(principal)) throw new Error('Principal must be a positive whole RWF amount.');
  if (typeof ratePercent !== 'number' || ratePercent < 0) throw new Error('Interest rate must be a non-negative number.');
  const total = Math.round(principal + (principal * ratePercent) / 100);
  return { total, interest: total - principal };
}
