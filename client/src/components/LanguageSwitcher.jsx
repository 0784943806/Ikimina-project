import { Globe2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export default function LanguageSwitcher({ className = '', tone = 'default' }) {
  const { i18n, t } = useTranslation();
  const language = i18n.resolvedLanguage?.startsWith('rw') ? 'rw' : 'en';
  const tones = {
    default: 'border-line bg-surface text-navy hover:border-brand-border',
    auth: 'border-line bg-surface/95 text-navy hover:border-brand-border'
  };

  return (
    <label className={`inline-flex items-center gap-1.5 rounded-full border py-1 pl-2.5 pr-1 text-xs font-semibold shadow-sm transition ${tones[tone] || tones.default} ${className}`}>
      <Globe2 aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-brand" />
      <span className="sr-only">{t('language.label')}</span>
      <select
        value={language}
        onChange={(event) => i18n.changeLanguage(event.target.value)}
        aria-label={t('language.label')}
        className="cursor-pointer appearance-none rounded-full bg-transparent py-1 pl-1 pr-2 text-xs font-semibold text-navy outline-none focus:ring-2 focus:ring-brand/20"
      >
        <option value="en">{t('language.english')}</option>
        <option value="rw">{t('language.kinyarwanda')}</option>
      </select>
    </label>
  );
}
