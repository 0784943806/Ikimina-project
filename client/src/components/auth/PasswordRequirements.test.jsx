import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PasswordRequirements } from './PasswordRequirements.jsx';

const translations = {
  'auth.passwordRequirements': 'Password requirements',
  'auth.requirements.length': 'At least 8 characters',
  'auth.requirements.letter': 'At least one letter',
  'auth.requirements.number': 'At least one number',
  'auth.requirements.special': 'At least one special character',
  'common.requirementMet': 'Met',
  'common.requirementPending': 'Not met'
};

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => translations[key] || key })
}));

function metItems(container) {
  return [...container.querySelectorAll('li')].filter((item) => item.className.includes('text-[#047857]'));
}

describe('PasswordRequirements', () => {
  it('renders all four requirements in a two-column grid', () => {
    const { container, getByText } = render(<PasswordRequirements id="requirements" password="" />);

    expect(container.querySelector('ul')).toHaveClass('grid-cols-2');
    expect(getByText('At least 8 characters')).toBeInTheDocument();
    expect(getByText('At least one letter')).toBeInTheDocument();
    expect(getByText('At least one number')).toBeInTheDocument();
    expect(getByText('At least one special character')).toBeInTheDocument();
  });

  it('updates met requirements as the password changes', () => {
    const { container, rerender } = render(<PasswordRequirements id="requirements" password="abc" />);

    expect(metItems(container)).toHaveLength(1);

    rerender(<PasswordRequirements id="requirements" password="Test@1234" />);

    expect(metItems(container)).toHaveLength(4);
  });
});
