export const INVALID_PHONE_MESSAGE = 'Enter a valid Rwandan telephone number.';

const NATIONAL_NUMBER = /^7[2389]\d{7}$/;

export function normalizeRwandanPhone(value = '') {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  const compact = raw.replace(/[\s().-]/g, '');
  let national;

  if (compact.startsWith('+250')) national = compact.slice(4);
  else if (compact.startsWith('250')) national = compact.slice(3);
  else if (compact.startsWith('0')) national = compact.slice(1);
  else national = compact;

  if (!NATIONAL_NUMBER.test(national)) return null;
  return `+250${national}`;
}
