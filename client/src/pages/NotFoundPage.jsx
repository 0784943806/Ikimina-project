import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Compass } from 'lucide-react';
import Brand from '../components/Brand.jsx';
import LanguageSwitcher from '../components/LanguageSwitcher.jsx';
import { Button } from '../components/ui.jsx';

export default function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center">
      <LanguageSwitcher className="absolute right-4 top-4" />
      <Brand />
      <div className="mt-8 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-100 text-blue-600">
        <Compass className="h-7 w-7" />
      </div>
      <p className="mt-6 text-5xl font-bold tracking-tight text-slate-900">404</p>
      <h1 className="mt-2 text-lg font-semibold text-slate-800">{t('notFound.title')}</h1>
      <p className="mt-1 max-w-sm text-sm text-slate-500">{t('notFound.description')}</p>
      <Link to="/" className="mt-6">
        <Button>{t('notFound.dashboard')}</Button>
      </Link>
    </div>
  );
}
