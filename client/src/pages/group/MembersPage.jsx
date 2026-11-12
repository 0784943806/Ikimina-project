import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Crown, ShieldOff, UserMinus, UserPlus, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorState, Modal, PageHeader, PageLoader } from '../../components/ui.jsx';
import { useApi } from '../../lib/useApi.js';
import { useAuth } from '../../context/AuthContext.jsx';
import api, { apiData } from '../../api/client.js';
import { formatDate, formatRwf } from '../../utils/format.js';

export default function MembersPage() {
  const { t } = useTranslation();
  const { group, user } = useAuth();
  const { data, loading, error, reload } = useApi(() => apiData(api.get(`/groups/${group.id}/members`)), [group.id]);
  const [removeTarget, setRemoveTarget] = useState(null);
  const [busy, setBusy] = useState(false);

  if (loading) return <PageLoader label={t('members.loading')} />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const changeRole = async (member, role) => {
    if (role === 'member' && !window.confirm(t('members.confirmDemote', { name: member.user?.name }))) return;
    try {
      await apiData(api.patch(`/groups/${group.id}/members/${member.user.id || member.user._id}/role`, { role }));
      toast.success(role === 'admin' ? t('members.promotedToast') : t('members.demotedToast'));
      await reload();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await apiData(api.delete(`/groups/${group.id}/members/${removeTarget.user.id || removeTarget.user._id}`));
      toast.success(t('members.removedToast'));
      setRemoveTarget(null);
      await reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader title={t('members.title')} description={t('members.description')} />

      <Card>
        <CardHeader title={t('members.activeCount', { count: data.length })} description={t('members.keepAdmin')} />
        {data.length ? (
          <div className="table-shell rounded-none border-0">
            <table className="table-base">
              <thead>
                <tr>
                  <th>{t('members.member')}</th>
                  <th>{t('members.role')}</th>
                  <th>{t('members.joined')}</th>
                  <th className="text-right">{t('members.contributed')}</th>
                  <th className="text-right">{t('members.outstanding')}</th>
                  <th className="text-right">{t('members.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {data.map((member) => {
                  const isSelf = String(member.user?.id || member.user?._id) === String(user?.id);
                  return (
                    <tr key={member.id}>
                      <td>
                        <div className="flex items-center gap-3">
                          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-100 text-sm font-bold text-blue-700">
                            {member.user?.name?.slice(0, 1).toUpperCase()}
                          </span>
                          <div>
                            <p className="text-sm font-medium text-slate-900">
                              {member.user?.name} {isSelf ? <span className="ml-1 text-xs text-slate-400">{t('members.you')}</span> : null}
                            </p>
                            <p className="text-xs text-slate-500">{member.user?.email}</p>
                          </div>
                        </div>
                      </td>
                      <td>
                        <Badge status={member.role === 'admin' ? 'approved' : 'member'}>
                          {member.role === 'admin' ? t('common.admin') : t('common.member')}
                        </Badge>
                      </td>
                      <td className="text-sm text-slate-500">{formatDate(member.joinedAt, { withTime: false })}</td>
                      <td className="text-right text-sm font-semibold text-slate-900">{formatRwf(member.totalContributed)}</td>
                      <td className={`text-right text-sm font-semibold ${member.outstandingLoanBalance ? 'text-amber-700' : 'text-slate-500'}`}>
                        {formatRwf(member.outstandingLoanBalance)}
                      </td>
                      <td>
                        <div className="flex justify-end gap-2">
                          {!isSelf ? (
                            <>
                              {member.role === 'admin' ? (
                                <Button size="sm" variant="ghost" onClick={() => changeRole(member, 'member')} title={t('members.demote')}>
                                  <ShieldOff className="h-3.5 w-3.5" /> {t('members.demote')}
                                </Button>
                              ) : (
                                <Button size="sm" variant="ghost" onClick={() => changeRole(member, 'admin')} title={t('members.promote')}>
                                  <Crown className="h-3.5 w-3.5" /> {t('members.promote')}
                                </Button>
                              )}
                              <Button size="sm" variant="ghost" className="text-red-600 hover:bg-red-50" onClick={() => setRemoveTarget(member)}>
                                <UserMinus className="h-3.5 w-3.5" /> {t('members.remove')}
                              </Button>
                            </>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon={Users} title={t('members.noMembers')} description={t('members.noMembersDesc')} />
        )}
      </Card>

      <div className="mt-4 flex items-start gap-2 rounded-lg border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-800">
        <UserPlus className="mt-0.5 h-4 w-4 shrink-0" />
        {t('members.inviteNotice')}
      </div>

      <Modal
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        title={t('members.removeTitle')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRemoveTarget(null)}>{t('common.cancel')}</Button>
            <Button variant="danger" loading={busy} onClick={remove}>{t('members.removeTitle')}</Button>
          </>
        }
      >
        {removeTarget ? (
          <p className="text-sm text-slate-600">
            {t('members.removeConfirm', { name: removeTarget.user?.name, group: group.name })}
          </p>
        ) : null}
      </Modal>
    </div>
  );
}
