import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Wallet,
  HandCoins,
  ReceiptText,
  FileBarChart,
  Flag,
  Users,
  ShieldCheck,
  Landmark,
  Settings,
  Menu,
  X,
  UserRound,
  ChevronRight,
  BadgeCheck,
  ScrollText,
  UserCog,
  Building2,
  LifeBuoy,
  Bell
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import Brand from '../Brand.jsx';
import LanguageSwitcher from '../LanguageSwitcher.jsx';
import { LogoutButton } from '../LogoutButton.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useApi } from '../../lib/useApi.js';
import api, { apiData } from '../../api/client.js';
import { formatRwf, humanize } from '../../utils/format.js';

const memberLinks = [
  { to: '/', labelKey: 'nav.dashboard', icon: LayoutDashboard, end: true },
  { to: '/wallet', labelKey: 'nav.myWallet', icon: Wallet },
  { to: '/group/contributions', labelKey: 'nav.contributions', icon: HandCoins },
  { to: '/group/loans/mine', labelKey: 'nav.loans', icon: ReceiptText },
  { to: '/transactions', labelKey: 'nav.transactions', icon: ScrollText },
  { to: '/group/reports', labelKey: 'nav.monthlyReports', icon: FileBarChart },
  { to: '/problem-reports', labelKey: 'nav.problemReports', icon: Flag }
];

const adminLinks = [
  { to: '/group', labelKey: 'nav.groupOverview', icon: Landmark, end: true },
  { to: '/group/compliance', labelKey: 'nav.contributionCompliance', icon: BadgeCheck },
  { to: '/group/loans', labelKey: 'nav.loanApprovals', icon: HandCoins },
  { to: '/group/members', labelKey: 'nav.members', icon: Users },
  { to: '/group/pool', labelKey: 'nav.groupPool', icon: Wallet },
  { to: '/group/settings', labelKey: 'nav.groupSettings', icon: Settings }
];

const platformLinks = [
  { to: '/admin', labelKey: 'nav.overview', icon: LayoutDashboard, end: true },
  { to: '/admin/users', labelKey: 'nav.users', icon: UserCog },
  { to: '/admin/groups', labelKey: 'nav.groups', icon: Building2 },
  { to: '/admin/problem-reports', labelKey: 'nav.problemReports', icon: LifeBuoy },
  { to: '/admin/audit', labelKey: 'nav.auditTrail', icon: ShieldCheck }
];

function NavSection({ title, links }) {
  const { t } = useTranslation();
  return (
    <div className="mb-6">
      {title ? <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-soft">{title}</p> : null}
      <nav className="space-y-1">
        {links.map(({ to, labelKey, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${
                isActive
                  ? 'bg-brand-soft font-semibold text-brand-strong'
                  : 'font-medium text-muted hover:bg-canvas hover:text-navy'
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="truncate">{t(labelKey)}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

export default function AppShell() {
  const { user, wallet, memberships, membership, group, activeGroupId, setActiveGroup, isGroupAdmin, isPlatformAdmin } = useAuth();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const { data: notificationData, reload: reloadNotifications } = useApi(
    () => apiData(api.get('/notifications')),
    [location.pathname, user?.id],
    { enabled: Boolean(user) && !isPlatformAdmin }
  );
  const unreadCount = notificationData?.unreadCount || 0;

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!open) return undefined;
    const previousOverflow = document.body.style.overflow;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    const reload = () => reloadNotifications();
    window.addEventListener('ibimina:notifications-changed', reload);
    return () => window.removeEventListener('ibimina:notifications-changed', reload);
  }, [reloadNotifications]);

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center border-b border-line-soft px-5">
        <Brand to={isPlatformAdmin ? '/admin' : '/'} />
      </div>
      <div className="flex-1 overflow-y-auto px-3 py-5">
        {isPlatformAdmin ? (
          <NavSection title={t('nav.platformAdministration')} links={platformLinks} />
        ) : (
          <>
            <NavSection links={memberLinks} />
            {isGroupAdmin ? <NavSection title={t('nav.groupAdministration')} links={adminLinks} /> : null}
          </>
        )}
      </div>
      <div className="border-t border-line-soft p-3">
        {!isPlatformAdmin && membership ? (
          <div className="mb-3 rounded-lg border border-line-soft bg-canvas px-3 py-2.5">
            <p className="truncate text-xs font-semibold text-muted">{t('appShell.yourGroup')}</p>
            {memberships.length > 1 ? (
              <select
                aria-label={t('appShell.switchGroup')}
                value={activeGroupId || ''}
                onChange={(event) => setActiveGroup(event.target.value)}
                className="mt-1 w-full rounded-lg border border-line bg-surface px-2 py-1.5 text-sm font-semibold text-navy focus-ring"
              >
                {memberships.map((item) => (
                  <option key={item.group?.id} value={item.group?.id}>
                    {item.group?.name} · {humanize(item.role)}
                  </option>
                ))}
              </select>
            ) : (
              <p className="truncate text-sm font-semibold text-navy">{group?.name}</p>
            )}
            <p className="mt-0.5 text-xs text-muted">
              {humanize(membership.role)} · {humanize(group?.status)}
            </p>
            <Link to="/onboarding?add=1" className="mt-2 inline-block text-xs font-semibold text-brand hover:text-brand-strong">
              {t('appShell.addGroup')}
            </Link>
          </div>
        ) : null}
        <div className="flex items-center gap-2 rounded-lg px-2 py-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-soft text-sm font-bold text-brand-strong">
            {user?.name?.slice(0, 1).toUpperCase() || 'U'}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-navy">{user?.name}</p>
            <p className="truncate text-xs text-muted">{isPlatformAdmin ? t('common.platformAdmin') : user?.email}</p>
          </div>
          <LogoutButton trigger="icon" />
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-canvas">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-line bg-surface lg:block">{sidebar}</aside>

      {open ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-navy/50 backdrop-blur-[2px]" onClick={() => setOpen(false)} />
          <aside
            id="app-navigation"
            role="dialog"
            aria-modal="true"
            aria-label={t('appShell.navigation')}
            className="absolute inset-y-0 left-0 w-72 bg-surface shadow-2xl"
          >
            <button className="absolute right-3 top-4 rounded-lg p-2 text-muted transition hover:bg-canvas hover:text-navy focus-ring" onClick={() => setOpen(false)} aria-label={t('common.close')}>
              <X className="h-5 w-5" />
            </button>
            {sidebar}
          </aside>
        </div>
      ) : null}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-line bg-surface/90 px-4 backdrop-blur lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              className="rounded-lg p-2 text-muted transition hover:bg-canvas hover:text-navy focus-ring lg:hidden"
              onClick={() => setOpen(true)}
              aria-label={t('appShell.openNavigation')}
              aria-controls="app-navigation"
              aria-expanded={open}
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden min-w-0 items-center gap-2 text-sm text-muted sm:flex">
              {isPlatformAdmin ? (
                <span className="font-medium text-navy">{t('nav.platformAdministration')}</span>
              ) : (
                <>
                  <span className="truncate font-medium text-navy">{group?.name}</span>
                  <ChevronRight className="h-4 w-4 text-muted-soft" />
                  <span className="capitalize">{humanize(membership?.role)}</span>
                </>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {!isPlatformAdmin ? (
              <Link
                to="/notifications"
                className="relative rounded-full border border-line bg-surface p-2 text-muted transition hover:border-brand-border hover:text-brand-strong"
                aria-label={t('notifications.open')}
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 ? (
                  <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-bold text-white">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                ) : null}
              </Link>
            ) : null}
            <LanguageSwitcher />
            {!isPlatformAdmin ? (
              <Link
                to="/wallet"
                className="hidden items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-sm font-semibold text-navy transition hover:border-brand-border hover:text-brand-strong sm:flex"
              >
                <Wallet className="h-4 w-4 text-brand" />
                {formatRwf(wallet?.balance, { compact: true })}
              </Link>
            ) : null}
            <Link to="/profile" className="flex items-center gap-2 rounded-full border border-line bg-surface py-1 pl-1 pr-3 transition hover:border-brand-border">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-soft text-xs font-bold text-brand-strong">
                {user?.name?.slice(0, 1).toUpperCase() || 'U'}
              </span>
              <span className="hidden max-w-28 truncate text-sm font-medium text-navy sm:block">{user?.name}</span>
              <UserRound className="h-4 w-4 text-muted sm:hidden" />
            </Link>
          </div>
        </header>
        <main className="mx-auto max-w-[1400px] px-4 py-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
