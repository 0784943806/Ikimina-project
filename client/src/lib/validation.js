import { z } from 'zod';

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

export function isValidRwandanPhone(value) {
  return normalizeRwandanPhone(value) !== null;
}

export function phoneField(message, { optional = false } = {}) {
  const schema = z
    .string()
    .trim()
    .max(30, message)
    .refine((value) => value === '' || isValidRwandanPhone(value), message)
    .transform((value) => (value === '' ? '' : normalizeRwandanPhone(value)));

  return optional ? schema.optional() : schema;
}

export function nameField(message) {
  return z
    .string()
    .trim()
    .min(2, message)
    .max(120, message)
    .regex(/^[\p{L}\p{M}][\p{L}\p{M}' .-]*$/u, message);
}

export function emailField(message) {
  return z.string().trim().max(200, message).email(message);
}

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export const PASSWORD_REQUIREMENTS = [
  { key: 'length', test: (value) => String(value ?? '').length >= PASSWORD_MIN_LENGTH },
  { key: 'letter', test: (value) => /[A-Za-z]/.test(String(value ?? '')) },
  { key: 'number', test: (value) => /\d/.test(String(value ?? '')) },
  { key: 'special', test: (value) => /[^A-Za-z0-9]/.test(String(value ?? '')) }
];

export function getPasswordRequirementChecks(value = '') {
  return PASSWORD_REQUIREMENTS.map(({ key, test }) => ({ key, met: test(value) }));
}

export function meetsPasswordRequirements(value = '') {
  return getPasswordRequirementChecks(value).every(({ met }) => met);
}

export function passwordsMatch(password, confirmation) {
  return password === confirmation;
}

export function passwordField(message) {
  return z
    .string()
    .min(PASSWORD_MIN_LENGTH, message)
    .max(PASSWORD_MAX_LENGTH, message)
    .refine(meetsPasswordRequirements, message);
}

export function amountField(message, { max } = {}) {
  const schema = z.coerce
    .number()
    .refine((value) => Number.isSafeInteger(value) && value > 0, message);

  return max === undefined ? schema : schema.refine((value) => value <= max, message);
}
