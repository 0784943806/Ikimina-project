import { Suspense } from 'react';
import { HandCoins, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Outlet, useLocation } from 'react-router-dom';
import LanguageSwitcher from '../LanguageSwitcher.jsx';
import Illustration from '../media/Illustration.jsx';

function IbiminaLogo() {
  return (
    <div className="flex items-center gap-2">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#2563EB] text-white shadow-sm sm:h-8 sm:w-8">
        <HandCoins aria-hidden="true" className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
      </span>
      <span className="text-sm font-bold tracking-tight text-[#172554] sm:text-base">Ibimina</span>
    </div>
  );
}

export default function AuthLayout() {
  const { pathname } = useLocation();
  const { t } = useTranslation();
  const isRegister = pathname.startsWith('/register');

  return (
    <div className="auth-shell flex min-h-[100dvh] items-center justify-center bg-[#F5F7FB] px-4 py-4 sm:px-6">
      <div className="relative w-full max-w-[1050px] overflow-hidden rounded-[20px] border border-[#E2E8F0] bg-white shadow-[0_20px_60px_-35px_rgba(37,99,235,0.3)] lg:min-h-[620px]">
        <LanguageSwitcher className="absolute right-3 top-3 z-30 sm:right-4 sm:top-4" tone="auth" />
        <div
          className={`auth-slide relative z-10 flex w-full flex-col transition-transform duration-500 ease-in-out lg:min-h-[620px] lg:w-1/2 ${
            isRegister ? 'lg:translate-x-full' : 'lg:translate-x-0'
          }`}
        >
          <div
            className={`flex w-full flex-1 flex-col px-5 py-3.5 sm:px-8 sm:py-6 lg:px-10 ${
              isRegister ? 'lg:justify-start lg:pb-8 lg:pt-16' : 'lg:justify-center lg:py-8'
            }`}
          >
            <div key={pathname} className="auth-form-enter mx-auto w-full max-w-[400px]">
              <div className="mb-2.5 lg:hidden">
                <IbiminaLogo />
              </div>
              <Suspense
                fallback={
                  <div className="flex min-h-[280px] items-center justify-center">
                    <Loader2 aria-hidden="true" className="h-6 w-6 animate-spin text-[#2563EB]" />
                    <span className="sr-only">{t('common.loadingForm')}</span>
                  </div>
                }
              >
                <Outlet />
              </Suspense>
            </div>
          </div>
        </div>

        <div
          className={`auth-slide relative z-20 hidden w-full bg-[#EFF6FF] transition-transform duration-500 ease-in-out lg:absolute lg:inset-y-0 lg:left-1/2 lg:block lg:w-1/2 ${
            isRegister ? 'lg:-translate-x-full' : 'lg:translate-x-0'
          }`}
        >
          <div className="flex h-full flex-col items-center justify-center px-8 py-8 text-center">
            <IbiminaLogo />

            <div className="mt-7 flex w-full max-w-[280px] items-center justify-center">
              <Illustration
                name="authCommunity"
                alt={t('auth.welcomeIllustrationAlt')}
                width={640}
                height={480}
                loading="eager"
                fetchPriority="high"
                className="h-auto max-h-[min(210px,26vh)] w-full object-contain"
              />
            </div>

            <h2 className="mt-6 max-w-sm text-2xl font-bold tracking-tight text-[#172554]">
              {t('auth.welcomeTitle')}
            </h2>
            <p className="mt-2 max-w-xs text-sm leading-relaxed text-[#64748B]">
              {t('auth.welcomeSubtitle')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
