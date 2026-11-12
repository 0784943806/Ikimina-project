import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound, Save, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { PasswordToggle } from '../components/auth/AuthField.jsx';
import { PasswordRequirements } from '../components/auth/PasswordRequirements.jsx';
import { LogoutButton } from '../components/LogoutButton.jsx';
import { Badge, Button, Card, CardBody, CardHeader, Field, Input, PageHeader } from '../components/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import api, { apiData } from '../api/client.js';
import { formatDate, formatRwf, humanize } from '../utils/format.js';
import { nameField, passwordField, passwordsMatch, phoneField } from '../lib/validation.js';

export default function ProfilePage() {
  const { user, profile, refreshProfile } = useAuth();
  const { t } = useTranslation();
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const profileSchema = z.object({
    name: nameField(t('profile.validation.validName')),
    phone: phoneField(t('profile.validation.validPhone'), { optional: true })
  });
  const passwordSchema = z
    .object({
      currentPassword: z.string().min(1, t('profile.validation.currentPasswordRequired')).max(128),
      newPassword: passwordField(t('profile.validation.passwordRequirements')),
      confirmPassword: z.string().min(1, t('profile.validation.confirmPasswordRequired'))
    })
    .refine((data) => passwordsMatch(data.newPassword, data.confirmPassword), {
      path: ['confirmPassword'],
      message: t('profile.validation.passwordsMismatch')
    });

  const {
    register,
    handleSubmit,
    formState: { errors, isDirty }
  } = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: user?.name || '', phone: user?.phone || '' }
  });

  const {
    register: registerPassword,
    handleSubmit: handlePasswordSubmit,
    reset: resetPassword,
    control: passwordControl,
    formState: { errors: passwordErrors, isDirty: passwordDirty }
  } = useForm({
    resolver: zodResolver(passwordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' }
  });
  const newPasswordValue = useWatch({ control: passwordControl, name: 'newPassword' });

  const saveProfile = async (values) => {
    setSavingProfile(true);
    try {
      await apiData(api.patch('/auth/me', values));
      await refreshProfile();
      toast.success(t('profile.profileUpdated'));
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSavingProfile(false);
    }
  };

  const changePassword = async ({ currentPassword, newPassword }) => {
    setSavingPassword(true);
    try {
      await apiData(api.post('/auth/password', { currentPassword, newPassword }));
      toast.success(t('profile.passwordUpdated'));
      resetPassword();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSavingPassword(false);
    }
  };

  const memberships = profile?.memberships || [];

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title={t('profile.title')} description={t('profile.description')} />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title={t('profile.accountDetails')} description={t('profile.accountDetailsDesc')} />
          <CardBody>
            <form onSubmit={handleSubmit(saveProfile)} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t('profile.fullName')} required error={errors.name?.message}>
                  <Input {...register('name')} aria-invalid={Boolean(errors.name)} />
                </Field>
                <Field label={t('profile.phone')} error={errors.phone?.message}>
                  <Input {...register('phone')} placeholder="+250 7XX XXX XXX" aria-invalid={Boolean(errors.phone)} />
                </Field>
              </div>
              <Field label={t('auth.emailAddress')} hint={t('profile.emailHint')}>
                <Input value={user?.email || ''} disabled />
              </Field>
              <Button type="submit" loading={savingProfile} disabled={!isDirty}>
                <Save className="h-4 w-4" /> {t('profile.saveProfile')}
              </Button>
            </form>
          </CardBody>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title={t('profile.account')} />
            <CardBody className="space-y-3 text-sm">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-blue-100 text-base font-bold text-blue-700">
                  {user?.name?.slice(0, 1).toUpperCase()}
                </span>
                <div className="min-w-0">
                  <p className="truncate font-semibold text-slate-900">{user?.name}</p>
                  <p className="truncate text-xs text-slate-500">{user?.email}</p>
                </div>
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-3"><span className="text-slate-500">{t('profile.wallet')}</span><span className="font-semibold text-slate-900">{formatRwf(profile?.wallet?.balance)}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">{t('profile.platformRole')}</span><Badge status={user?.platformRole === 'platform_admin' ? 'approved' : 'member'}>{user?.platformRole === 'platform_admin' ? t('profile.platformAdmin') : t('profile.user')}</Badge></div>
              <div className="flex justify-between"><span className="text-slate-500">{t('profile.accountStatus')}</span><Badge status={user?.status === 'blocked' ? 'blocked' : 'active'}>{humanize(user?.status)}</Badge></div>
              <div className="flex justify-between"><span className="text-slate-500">{t('profile.joined')}</span><span className="text-slate-700">{formatDate(user?.createdAt, { withTime: false })}</span></div>
            </CardBody>
          </Card>

          {memberships.length ? (
            <Card>
              <CardHeader title={t('profile.groupMembership')} />
              <CardBody className="space-y-3 text-sm">
                {memberships.map((membership) => (
                  <div key={membership.id} className="rounded-lg border border-slate-100 px-3 py-2.5">
                    <div className="flex justify-between gap-3"><span className="text-slate-500">{t('profile.group')}</span><span className="max-w-40 truncate font-medium text-slate-900">{membership.group?.name}</span></div>
                    <div className="mt-1 flex justify-between"><span className="text-slate-500">{t('profile.role')}</span><Badge status={membership.role === 'admin' ? 'approved' : 'member'}>{humanize(membership.role)}</Badge></div>
                    <div className="mt-1 flex justify-between"><span className="text-slate-500">{t('profile.joined')}</span><span className="text-slate-700">{formatDate(membership.joinedAt, { withTime: false })}</span></div>
                  </div>
                ))}
              </CardBody>
            </Card>
          ) : null}
        </div>
      </div>

      <Card className="mt-6">
        <CardHeader title={t('profile.changePassword')} description={t('profile.changePasswordDesc')} />
        <CardBody>
          <form onSubmit={handlePasswordSubmit(changePassword)} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('profile.currentPassword')} required error={passwordErrors.currentPassword?.message}>
                <div className="relative">
                  <Input
                    type={showCurrentPassword ? 'text' : 'password'}
                    className="pr-11"
                    {...registerPassword('currentPassword')}
                    autoComplete="current-password"
                    aria-invalid={Boolean(passwordErrors.currentPassword)}
                  />
                  <PasswordToggle
                    visible={showCurrentPassword}
                    onToggle={() => setShowCurrentPassword((value) => !value)}
                  />
                </div>
              </Field>
              <Field label={t('profile.newPassword')} required error={passwordErrors.newPassword?.message}>
                <div className="relative">
                  <Input
                    type={showNewPassword ? 'text' : 'password'}
                    className="pr-11"
                    {...registerPassword('newPassword')}
                    autoComplete="new-password"
                    aria-invalid={Boolean(passwordErrors.newPassword)}
                    aria-describedby="profile-new-password-requirements"
                  />
                  <PasswordToggle
                    visible={showNewPassword}
                    onToggle={() => setShowNewPassword((value) => !value)}
                  />
                </div>
                <PasswordRequirements
                  id="profile-new-password-requirements"
                  password={newPasswordValue}
                  className="mt-2"
                />
              </Field>
              <Field label={t('profile.confirmNewPassword')} required error={passwordErrors.confirmPassword?.message}>
                <div className="relative">
                  <Input
                    type={showConfirmPassword ? 'text' : 'password'}
                    className="pr-11"
                    {...registerPassword('confirmPassword')}
                    autoComplete="new-password"
                    aria-invalid={Boolean(passwordErrors.confirmPassword)}
                  />
                  <PasswordToggle
                    visible={showConfirmPassword}
                    onToggle={() => setShowConfirmPassword((value) => !value)}
                  />
                </div>
              </Field>
            </div>
            <div className="flex justify-end">
              <Button type="submit" loading={savingPassword} disabled={!passwordDirty}>
                <KeyRound className="h-4 w-4" /> {t('profile.updatePassword')}
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4">
        <div className="flex items-center gap-2 text-sm text-slate-600">
          <ShieldCheck className="h-4 w-4 text-emerald-500" /> {t('profile.sessionSecure')}
        </div>
        <LogoutButton label={t('profile.signOut')} />
      </div>
    </div>
  );
}
