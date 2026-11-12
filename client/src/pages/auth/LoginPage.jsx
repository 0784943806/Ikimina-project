import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Lock, LogIn, Mail } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { AuthAlert, AuthButton, AuthField, AuthInput, PasswordToggle } from '../../components/auth/AuthField.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { emailField } from '../../lib/validation.js';

export default function LoginPage() {
  const { login } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [showPassword, setShowPassword] = useState(false);
  const [apiError, setApiError] = useState('');
  const schema = z.object({
    email: emailField(t('auth.validation.validEmail')),
    password: z.string().min(1, t('auth.validation.enterPassword')).max(128)
  });
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } });

  const onSubmit = async (values) => {
    setApiError('');
    try {
      const profile = await login(values);
      toast.success(t('auth.welcomeBackToast'));
      if (profile?.user?.platformRole === 'platform_admin') navigate('/admin', { replace: true });
      else if (!profile?.memberships?.length) navigate('/onboarding', { replace: true });
      else navigate(location.state?.from && location.state.from !== '/login' ? location.state.from : '/', { replace: true });
    } catch (error) {
      const message = error?.message || t('auth.unableSignIn');
      setApiError(message);
      toast.error(message);
    }
  };

  return (
    <div>
      <div className="mb-4 sm:mb-5">
        <h1 className="text-xl font-bold tracking-tight text-[#172554] sm:text-3xl">{t('auth.welcomeBack')}</h1>
        <p className="mt-1 text-sm text-[#64748B] sm:mt-1.5">{t('auth.signInSubtitle')}</p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-3 sm:space-y-4" noValidate>
        <AuthAlert message={apiError} />

        <AuthField label={t('auth.emailAddress')} htmlFor="login-email" error={errors.email?.message}>
          <AuthInput
            id="login-email"
            type="email"
            icon={Mail}
            autoComplete="email"
            aria-invalid={Boolean(errors.email)}
            {...register('email')}
          />
        </AuthField>

        <AuthField label={t('auth.password')} htmlFor="login-password" error={errors.password?.message}>
          <AuthInput
            id="login-password"
            type={showPassword ? 'text' : 'password'}
            icon={Lock}
            autoComplete="current-password"
            aria-invalid={Boolean(errors.password)}
            trailing={<PasswordToggle visible={showPassword} onToggle={() => setShowPassword((value) => !value)} />}
            {...register('password')}
          />
        </AuthField>

        <AuthButton type="submit" loading={isSubmitting} aria-busy={isSubmitting}>
          {isSubmitting ? null : <LogIn aria-hidden="true" className="h-4 w-4" />}
          {t('auth.signIn')}
        </AuthButton>
      </form>

      <p className="mt-4 text-center text-sm text-[#64748B] sm:mt-5">
        {t('auth.noAccount')}{' '}
        <Link to="/register" className="font-semibold text-[#2563EB] transition-colors hover:text-[#1D4ED8]">
          {t('auth.createAccountLink')}
        </Link>
      </p>
    </div>
  );
}
