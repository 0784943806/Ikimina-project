import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowRight, KeyRound, PlusCircle, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import Brand from '../components/Brand.jsx';
import LanguageSwitcher from '../components/LanguageSwitcher.jsx';
import { LogoutButton } from '../components/LogoutButton.jsx';
import { Button, Card, CardBody, Field, Input, Select, Textarea } from '../components/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import api, { apiData } from '../api/client.js';

export default function OnboardingPage() {
  const { user, refreshProfile, setActiveGroup } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [tab, setTab] = useState('create');
  const createSchema = z.object({
    name: z.string().trim().min(3, t('onboarding.validation.groupNameMin')).max(120, t('onboarding.validation.groupNameMax')),
    description: z.string().trim().max(1000, t('onboarding.validation.descriptionMax')).optional(),
    contributionAmount: z.coerce
      .number()
      .refine((value) => Number.isSafeInteger(value) && value > 0, t('onboarding.validation.positiveWhole')),
    contributionFrequency: z.enum(['weekly', 'monthly']),
    interestRatePct: z.coerce.number().min(0, t('onboarding.validation.interestRange')).max(100, t('onboarding.validation.interestRange')),
    maxLoanMultiplier: z.coerce.number().min(0.1, t('onboarding.validation.multiplierRange')).max(10, t('onboarding.validation.multiplierRange')),
    loanTermDays: z.coerce
      .number()
      .int(t('onboarding.validation.loanTermRange'))
      .min(1, t('onboarding.validation.loanTermRange'))
      .max(365, t('onboarding.validation.loanTermRange'))
  });
  const joinSchema = z.object({
    invitationCode: z.string().trim().min(4, t('onboarding.validation.enterInvitationCode')).max(20)
  });

  const createForm = useForm({
    resolver: zodResolver(createSchema),
    defaultValues: {
      name: '',
      description: '',
      contributionAmount: 5000,
      contributionFrequency: 'monthly',
      interestRatePct: 10,
      maxLoanMultiplier: 3,
      loanTermDays: 30
    }
  });
  const joinForm = useForm({ resolver: zodResolver(joinSchema), defaultValues: { invitationCode: '' } });

  const afterJoin = async (message, groupId) => {
    await refreshProfile();
    if (groupId) setActiveGroup(groupId);
    toast.success(message);
    navigate('/', { replace: true });
  };

  const onCreate = async (values) => {
    try {
      const result = await apiData(api.post('/groups', values));
      await afterJoin(t('onboarding.groupReadyToast'), result.group.id);
    } catch (error) {
      toast.error(error.message);
    }
  };

  const onJoin = async ({ invitationCode }) => {
    try {
      const result = await apiData(api.post('/groups/join', { invitationCode: invitationCode.toUpperCase() }));
      await afterJoin(t('onboarding.joinedToast'), result.group.id);
    } catch (error) {
      toast.error(error.message);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-8">
        <Brand />
        <div className="flex items-center gap-3">
          <LanguageSwitcher />
          <span className="hidden text-sm text-slate-500 sm:block">{user?.email}</span>
          <LogoutButton variant="ghost" size="sm" />
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-10 sm:py-14">
        <div className="text-center">
          <span className="inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
            <Users className="h-3.5 w-3.5" /> {t('onboarding.badge')}
          </span>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900">{t('onboarding.title')}</h1>
          <p className="mx-auto mt-2 max-w-xl text-sm text-slate-500">
            {t('onboarding.subtitle')}
          </p>
        </div>

        <div className="mt-8 flex justify-center">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
            <button
              onClick={() => setTab('create')}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold ${tab === 'create' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}
            >
              <PlusCircle className="h-4 w-4" /> {t('onboarding.createTab')}
            </button>
            <button
              onClick={() => setTab('join')}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold ${tab === 'join' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}
            >
              <KeyRound className="h-4 w-4" /> {t('onboarding.joinTab')}
            </button>
          </div>
        </div>

        {tab === 'create' ? (
          <Card className="mt-6">
            <CardBody>
              <form onSubmit={createForm.handleSubmit(onCreate)} className="space-y-5">
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label={t('onboarding.groupName')} required error={createForm.formState.errors.name?.message} className="sm:col-span-2">
                    <Input placeholder={t('onboarding.groupNamePlaceholder')} {...createForm.register('name')} />
                  </Field>
                  <Field label={t('onboarding.description')} error={createForm.formState.errors.description?.message} className="sm:col-span-2">
                    <Textarea rows={2} placeholder={t('onboarding.descriptionPlaceholder')} {...createForm.register('description')} />
                  </Field>
                  <Field label={t('onboarding.contributionAmountRwf')} required error={createForm.formState.errors.contributionAmount?.message}>
                    <Input type="number" min="1" step="1" {...createForm.register('contributionAmount')} />
                  </Field>
                  <Field label={t('onboarding.frequency')} required error={createForm.formState.errors.contributionFrequency?.message}>
                    <Select {...createForm.register('contributionFrequency')}>
                      <option value="monthly">{t('common.monthly')}</option>
                      <option value="weekly">{t('common.weekly')}</option>
                    </Select>
                  </Field>
                  <Field label={t('onboarding.interestRate')} required error={createForm.formState.errors.interestRatePct?.message}>
                    <Input type="number" min="0" max="100" step="0.1" {...createForm.register('interestRatePct')} />
                  </Field>
                  <Field label={t('onboarding.maxLoanMultiplier')} required hint={t('onboarding.maxLoanHint')} error={createForm.formState.errors.maxLoanMultiplier?.message}>
                    <Input type="number" min="0.1" max="10" step="0.1" {...createForm.register('maxLoanMultiplier')} />
                  </Field>
                  <Field label={t('onboarding.loanTermDays')} required error={createForm.formState.errors.loanTermDays?.message}>
                    <Input type="number" min="1" max="365" step="1" {...createForm.register('loanTermDays')} />
                  </Field>
                </div>
                <div className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
                  {t('onboarding.adminNotice')}
                </div>
                <Button type="submit" loading={createForm.formState.isSubmitting} size="lg">
                  {t('onboarding.createGroup')} <ArrowRight className="h-4 w-4" />
                </Button>
              </form>
            </CardBody>
          </Card>
        ) : (
          <Card className="mx-auto mt-6 max-w-xl">
            <CardBody>
              <form onSubmit={joinForm.handleSubmit(onJoin)} className="space-y-5">
                <Field label={t('onboarding.invitationCode')} required error={joinForm.formState.errors.invitationCode?.message} hint={t('onboarding.invitationHint')}>
                  <Input
                    className="text-center text-lg font-bold uppercase tracking-[0.3em]"
                    placeholder="ABC123"
                    maxLength={20}
                    {...joinForm.register('invitationCode')}
                  />
                </Field>
                <Button type="submit" loading={joinForm.formState.isSubmitting} size="lg" className="w-full">
                  {t('onboarding.joinGroup')} <ArrowRight className="h-4 w-4" />
                </Button>
              </form>
            </CardBody>
          </Card>
        )}
      </main>
    </div>
  );
}
