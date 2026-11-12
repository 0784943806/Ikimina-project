import { Check, Circle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { getPasswordRequirementChecks } from '../../lib/validation.js';

export function PasswordRequirements({ id, password = '', className = '' }) {
  const { t } = useTranslation();
  const checks = getPasswordRequirementChecks(password);

  return (
    <div
      id={id}
      className={`rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-2 text-[11px] ${className}`}
    >
      <p className="font-semibold leading-4 text-[#475569]">{t('auth.passwordRequirements')}</p>
      <ul className="mt-1 grid grid-cols-2 gap-x-2 gap-y-1" aria-live="polite">
        {checks.map(({ key, met }) => (
          <li key={key} className={`flex items-start gap-1 leading-4 ${met ? 'text-[#047857]' : 'text-[#64748B]'}`}>
            {met ? (
              <Check aria-hidden="true" className="mt-0.5 h-3 w-3 shrink-0" />
            ) : (
              <Circle aria-hidden="true" className="mt-0.5 h-3 w-3 shrink-0" />
            )}
            <span>{t(`auth.requirements.${key}`)}</span>
            <span className="sr-only">
              {' '}
              — {met ? t('common.requirementMet') : t('common.requirementPending')}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
