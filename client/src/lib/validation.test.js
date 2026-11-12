import { describe, expect, it } from 'vitest';
import {
  getPasswordRequirementChecks,
  meetsPasswordRequirements,
  passwordField,
  passwordsMatch
} from './validation.js';

function checksFor(password) {
  return Object.fromEntries(getPasswordRequirementChecks(password).map(({ key, met }) => [key, met]));
}

describe('strong password validation', () => {
  it('rejects a numbers-only password', () => {
    expect(checksFor('12345678')).toMatchObject({ length: true, letter: false, number: true, special: false });
    expect(meetsPasswordRequirements('12345678')).toBe(false);
  });

  it('rejects a letters-only password', () => {
    expect(checksFor('abcdefgh')).toMatchObject({ length: true, letter: true, number: false, special: false });
    expect(meetsPasswordRequirements('abcdefgh')).toBe(false);
  });

  it('rejects a password without a special character', () => {
    expect(checksFor('Remy2026')).toMatchObject({ length: true, letter: true, number: true, special: false });
    expect(meetsPasswordRequirements('Remy2026')).toBe(false);
  });

  it('rejects a password shorter than eight characters', () => {
    expect(checksFor('Ab1!')).toMatchObject({ length: false, letter: true, number: true, special: true });
    expect(meetsPasswordRequirements('Ab1!')).toBe(false);
  });

  it('accepts a password with letters, a number, and a special character', () => {
    expect(checksFor('Remy@2026')).toEqual({ length: true, letter: true, number: true, special: true });
    expect(meetsPasswordRequirements('Remy@2026')).toBe(true);
    expect(passwordField('Invalid password').safeParse('Remy@2026').success).toBe(true);
  });

  it('returns the password field message for a weak password', () => {
    const result = passwordField('Password is not strong enough.').safeParse('Remy2026');
    expect(result.success).toBe(false);
    expect(result.error.issues[0].message).toBe('Password is not strong enough.');
  });

  it('detects mismatched password confirmation', () => {
    expect(passwordsMatch('Remy@2026', 'Remy@2026')).toBe(true);
    expect(passwordsMatch('Remy@2026', 'Remy@2027')).toBe(false);
  });
});
