import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Lock, Mail, Phone, User, UserPlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { AuthAlert, AuthButton, AuthField, AuthInput, PasswordToggle } from '../../components/auth/AuthField.jsx';
import { PasswordRequirements } from '../../components/auth/PasswordRequirements.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { emailField, nameField, passwordField, passwordsMatch, phoneField } from '../../lib/validation.js';

export default function RegisterPage() {
  const { register: registerUser } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [apiError, setApiError] = useState('');
  const schema = z
    .object({
      name: nameField(t('auth.validation.validName')),
      email: emailField(t('auth.validation.validEmail')),
      phone: phoneField(t('auth.validation.validPhone'), { optional: true }),
      password: passwordField(t('auth.validation.passwordRequirements')),
      confirmPassword: z.string()
    })
    .refine((data) => passwordsMatch(data.password, data.confirmPassword), {
      path: ['confirmPassword'],
      message: t('auth.validation.passwordsMismatch')
    });
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting }
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { name: '', email: '', phone: '', password: '', confirmPassword: '' }
  });
  const passwordValue = useWatch({ control, name: 'password' });

  const onSubmit = async ({ confirmPassword, ...values }) => {
    setApiError('');
    try {
      await registerUser(values);
      toast.success(t('auth.accountCreatedToast'));
      navigate('/onboarding', { replace: true });
    } catch (error) {
      const message = error?.message || t('auth.unableCreate');
      setApiError(message);
      toast.error(message);
    }
  };

  return (
    <div>
      <div className="mb-3 sm:mb-4">
        <h1 className="text-xl font-bold tracking-tight text-[#172554] sm:text-3xl">{t('auth.createAccount')}</h1>
        <p className="mt-0.5 text-sm text-[#64748B] sm:mt-1">{t('auth.joinSubtitle')}</p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-3 sm:space-y-3.5" noValidate>
        <AuthAlert message={apiError} />

        <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
          <AuthField label={t('auth.fullName')} htmlFor="register-name" error={errors.name?.message}>
            <AuthInput
              id="register-name"
              icon={User}
              autoComplete="name"
              aria-invalid={Boolean(errors.name)}
              {...register('name')}
            />
          </AuthField>

          <AuthField label={t('auth.emailAddress')} htmlFor="register-email" error={errors.email?.message}>
            <AuthInput
              id="register-email"
              type="email"
              icon={Mail}
              autoComplete="email"
              aria-invalid={Boolean(errors.email)}
              {...register('email')}
            />
          </AuthField>
        </div>

        <AuthField label={t('auth.phoneOptional')} htmlFor="register-phone" error={errors.phone?.message}>
          <AuthInput
            id="register-phone"
            type="tel"
            icon={Phone}
            autoComplete="tel"
            aria-invalid={Boolean(errors.phone)}
            {...register('phone')}
          />
        </AuthField>

        <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
          <AuthField
            label={t('auth.password')}
            htmlFor="register-password"
            error={errors.password?.message}
          >
            <AuthInput
              id="register-password"
              type={showPassword ? 'text' : 'password'}
              icon={Lock}
              autoComplete="new-password"
              aria-invalid={Boolean(errors.password)}
              aria-describedby="register-password-requirements"
              trailing={<PasswordToggle visible={showPassword} onToggle={() => setShowPassword((value) => !value)} />}
              {...register('password')}
            />
          </AuthField>

          <AuthField label={t('auth.confirmPassword')} htmlFor="register-confirm-password" error={errors.confirmPassword?.message}>
            <AuthInput
              id="register-confirm-password"
              type={showConfirmPassword ? 'text' : 'password'}
              icon={Lock}
              autoComplete="new-password"
              aria-invalid={Boolean(errors.confirmPassword)}
              trailing={
                <PasswordToggle
                  visible={showConfirmPassword}
                  onToggle={() => setShowConfirmPassword((value) => !value)}
                />
              }
              {...register('confirmPassword')}
            />
          </AuthField>
        </div>

        <PasswordRequirements id="register-password-requirements" password={passwordValue} />

        <AuthButton type="submit" loading={isSubmitting} aria-busy={isSubmitting} className="min-h-[46px]">
          {isSubmitting ? null : <UserPlus aria-hidden="true" className="h-4 w-4" />}
          {t('auth.createAccount')}
        </AuthButton>
      </form>

      <p className="mt-3 text-center text-sm text-[#64748B] sm:mt-4">
        {t('auth.alreadyAccount')}{' '}
        <Link to="/login" className="font-semibold text-[#2563EB] transition-colors hover:text-[#1D4ED8]">
          {t('auth.signInLink')}
        </Link>
      </p>
    </div>
  );
}
