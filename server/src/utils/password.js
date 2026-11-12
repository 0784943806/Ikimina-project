export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export const PASSWORD_REQUIREMENTS = [
  {
    key: 'length',
    test: (value) => String(value ?? '').length >= PASSWORD_MIN_LENGTH,
    message: 'Use at least 8 characters.'
  },
  {
    key: 'letter',
    test: (value) => /[A-Za-z]/.test(String(value ?? '')),
    message: 'Password must include at least one letter.'
  },
  {
    key: 'number',
    test: (value) => /\d/.test(String(value ?? '')),
    message: 'Password must include at least one number.'
  },
  {
    key: 'special',
    test: (value) => /[^A-Za-z0-9]/.test(String(value ?? '')),
    message: 'Password must include at least one special character.'
  }
];

export function getPasswordRequirementChecks(value = '') {
  return PASSWORD_REQUIREMENTS.map(({ key, test }) => ({ key, met: test(value) }));
}

export function getPasswordRequirementErrors(value = '') {
  return PASSWORD_REQUIREMENTS.filter(({ test }) => !test(value)).map(({ message }) => message);
}

export function meetsPasswordRequirements(value = '') {
  return getPasswordRequirementChecks(value).every(({ met }) => met);
}

export function isStrongPassword(value = '') {
  return String(value ?? '').length <= PASSWORD_MAX_LENGTH && meetsPasswordRequirements(value);
}
