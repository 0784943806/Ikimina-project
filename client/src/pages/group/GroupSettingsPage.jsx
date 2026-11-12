import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Copy, KeyRound, LogOut, RefreshCw, Save } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button, Card, CardBody, CardHeader, ErrorState, Field, Input, Modal, PageHeader, PageLoader, Select, Textarea } from '../../components/ui.jsx';
import { useApi } from '../../lib/useApi.js';
import { useAuth } from '../../context/AuthContext.jsx';
import api, { apiData } from '../../api/client.js';

function RulesForm({ group, onSaved }) {
  const { t } = useTranslation();
  const schema = z.object({
    name: z.string().trim().min(3, t('settings.validation.groupName')).max(120, t('settings.validation.groupName')),
    description: z.string().trim().max(1000, t('settings.validation.description')).optional(),
    contributionAmount: z.coerce
      .number()
      .refine((value) => Number.isSafeInteger(value) && value > 0, t('settings.validation.contribution')),
    contributionFrequency: z.enum(['weekly', 'monthly']),
    interestRatePct: z.coerce.number().min(0, t('settings.validation.interest')).max(100, t('settings.validation.interest')),
    maxLoanMultiplier: z.coerce.number().min(0.1, t('settings.validation.multiplier')).max(10, t('settings.validation.multiplier')),
    loanTermDays: z.coerce
      .number()
      .int(t('settings.validation.loanTerm'))
      .min(1, t('settings.validation.loanTerm'))
      .max(365, t('settings.validation.loanTerm')),
    includeMemberNamesInReports: z.boolean()
  });
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting, isDirty }
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      name: group.name,
      description: group.description || '',
      contributionAmount: group.contributionAmount,
      contributionFrequency: group.contributionFrequency,
      interestRatePct: group.interestRatePct,
      maxLoanMultiplier: group.maxLoanMultiplier,
      loanTermDays: group.loanTermDays,
      includeMemberNamesInReports: group.includeMemberNamesInReports
    }
  });

  const includeNames = watch('includeMemberNamesInReports');

  const submit = async (values) => {
    try {
      const updated = await apiData(api.patch(`/groups/${group.id}/rules`, values));
      toast.success(t('settings.rulesUpdatedToast'));
      onSaved(updated);
    } catch (error) {
      toast.error(error.message);
    }
  };

  return (
    <form onSubmit={handleSubmit(submit)} className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t('settings.groupName')} required error={errors.name?.message} className="sm:col-span-2">
          <Input {...register('name')} />
        </Field>
        <Field label={t('settings.descriptionLabel')} error={errors.description?.message} className="sm:col-span-2">
          <Textarea rows={2} {...register('description')} />
        </Field>
        <Field label={t('settings.contributionAmountRwf')} required error={errors.contributionAmount?.message}>
          <Input type="number" min="1" step="1" {...register('contributionAmount')} />
        </Field>
        <Field label={t('settings.frequency')} required error={errors.contributionFrequency?.message}>
          <Select {...register('contributionFrequency')}>
            <option value="monthly">{t('common.monthly')}</option>
            <option value="weekly">{t('common.weekly')}</option>
          </Select>
        </Field>
        <Field label={t('settings.interest')} required error={errors.interestRatePct?.message}>
          <Input type="number" min="0" max="100" step="0.1" {...register('interestRatePct')} />
        </Field>
        <Field label={t('settings.maxLoanMultiplier')} required error={errors.maxLoanMultiplier?.message}>
          <Input type="number" min="0.1" max="10" step="0.1" {...register('maxLoanMultiplier')} />
        </Field>
        <Field label={t('settings.loanTermDays')} required error={errors.loanTermDays?.message}>
          <Input type="number" min="1" max="365" step="1" {...register('loanTermDays')} />
        </Field>
      </div>

      <label className="flex items-start gap-3 rounded-lg border border-slate-200 px-4 py-3">
        <input type="checkbox" className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600" {...register('includeMemberNamesInReports')} />
        <span>
          <span className="block text-sm font-medium text-slate-800">{t('settings.includeNames')}</span>
          <span className="mt-0.5 block text-xs text-slate-500">
            {includeNames ? t('settings.includeNamesOn') : t('settings.includeNamesOff')}
          </span>
        </span>
      </label>

      <div className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
        {t('settings.rulesNotice')}
      </div>

      <Button type="submit" loading={isSubmitting} disabled={!isDirty}>
        <Save className="h-4 w-4" /> {t('settings.saveChanges')}
      </Button>
    </form>
  );
}

export default function GroupSettingsPage() {
  const { t } = useTranslation();
  const { group: sessionGroup, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const { data, loading, error, reload } = useApi(() => apiData(api.get(`/groups/${sessionGroup.id}`)), [sessionGroup.id]);
  const [inviteCode, setInviteCode] = useState(sessionGroup.invitationCode);
  const [regenerating, setRegenerating] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (data?.group?.invitationCode) setInviteCode(data.group.invitationCode);
  }, [data?.group?.invitationCode, sessionGroup.id]);

  if (loading) return <PageLoader label={t('settings.loading')} />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const group = data.group;

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(inviteCode || group.invitationCode);
      toast.success(t('settings.copySuccess'));
    } catch {
      toast.error(t('settings.copyFailed'));
    }
  };

  const regenerate = async () => {
    if (!window.confirm(t('settings.regenerateConfirm'))) return;
    setRegenerating(true);
    try {
      const result = await apiData(api.post(`/groups/${group.id}/invite/regenerate`));
      setInviteCode(result.invitationCode);
      toast.success(t('settings.regenerated'));
    } catch (err) {
      toast.error(err.message);
    } finally {
      setRegenerating(false);
    }
  };

  const leave = async () => {
    setLeaving(true);
    try {
      await apiData(api.delete(`/groups/${group.id}/membership`));
      toast.success(t('settings.leftToast'));
      await refreshProfile();
      navigate('/', { replace: true });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLeaving(false);
    }
  };

  return (
    <div>
      <PageHeader title={t('settings.title')} description={t('settings.description')} />

      {group.status === 'frozen' ? (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {t('settings.frozenNotice', { reason: group.frozenReason ? t('settings.frozenReason', { reason: group.frozenReason }) : '' })}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title={t('settings.groupRules')} description={t('settings.rulesDesc')} />
          <CardBody>
            <RulesForm group={group} onSaved={() => { reload(); refreshProfile(); }} />
          </CardBody>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title={t('settings.invitationCode')} description={t('settings.invitationDesc')} />
            <CardBody>
              <div className="flex items-center gap-2 rounded-xl border-2 border-dashed border-blue-200 bg-blue-50 px-4 py-4">
                <KeyRound className="h-5 w-5 text-blue-500" />
                <span className="flex-1 text-center text-2xl font-bold tracking-[0.25em] text-blue-900">{inviteCode || group.invitationCode}</span>
                <button onClick={copyCode} className="rounded-lg p-2 text-blue-600 hover:bg-blue-100" title={t('settings.copyCode')}>
                  <Copy className="h-4 w-4" />
                </button>
              </div>
              <Button variant="secondary" className="mt-4 w-full" onClick={regenerate} loading={regenerating}>
                <RefreshCw className="h-4 w-4" /> {t('settings.regenerate')}
              </Button>
              <p className="mt-3 text-xs text-slate-500">{t('settings.regenerateHint')}</p>
            </CardBody>
          </Card>

          <Card className="border-red-200">
            <CardHeader title={t('settings.membership')} description={t('settings.membershipDesc')} />
            <CardBody>
              <div className="flex items-start gap-2 rounded-lg bg-red-50 px-3 py-3 text-sm text-red-700">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                {t('settings.leaveWarning')}
              </div>
              <Button variant="danger" className="mt-4 w-full" onClick={() => setLeaveOpen(true)}>
                <LogOut className="h-4 w-4" /> {t('settings.leaveGroup')}
              </Button>
            </CardBody>
          </Card>
        </div>
      </div>

      <Modal
        open={leaveOpen}
        onClose={() => setLeaveOpen(false)}
        title={t('settings.leaveTitle')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setLeaveOpen(false)}>{t('common.cancel')}</Button>
            <Button variant="danger" loading={leaving} onClick={leave}>{t('settings.leaveGroup')}</Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          {t('settings.leaveBody')}
        </p>
      </Modal>
    </div>
  );
}
