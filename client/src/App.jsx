import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import AppShell from './components/layout/AppShell.jsx';
import AuthLayout from './components/layout/AuthLayout.jsx';
import { PageLoader } from './components/ui.jsx';
import { GuestOnly, OnboardingGate, RequireAuth, RequireGroup, RequireGroupAdmin, RequirePlatformAdmin } from './components/guards.jsx';

const LoginPage = lazy(() => import('./pages/auth/LoginPage.jsx'));
const RegisterPage = lazy(() => import('./pages/auth/RegisterPage.jsx'));
const OnboardingPage = lazy(() => import('./pages/OnboardingPage.jsx'));
const DashboardPage = lazy(() => import('./pages/DashboardPage.jsx'));
const WalletPage = lazy(() => import('./pages/wallet/WalletPage.jsx'));
const MoneyPage = lazy(() => import('./pages/wallet/MoneyPage.jsx'));
const TransactionsPage = lazy(() => import('./pages/TransactionsPage.jsx'));
const ProblemReportsPage = lazy(() => import('./pages/ProblemReportsPage.jsx'));
const ProfilePage = lazy(() => import('./pages/ProfilePage.jsx'));
const ContributionsPage = lazy(() => import('./pages/group/ContributionsPage.jsx'));
const CompliancePage = lazy(() => import('./pages/group/CompliancePage.jsx'));
const GroupOverviewPage = lazy(() => import('./pages/group/GroupOverviewPage.jsx'));
const MembersPage = lazy(() => import('./pages/group/MembersPage.jsx'));
const GroupSettingsPage = lazy(() => import('./pages/group/GroupSettingsPage.jsx'));
const PoolPage = lazy(() => import('./pages/group/PoolPage.jsx'));
const MyLoansPage = lazy(() => import('./pages/loans/MyLoansPage.jsx'));
const LoanRequestPage = lazy(() => import('./pages/loans/LoanRequestPage.jsx'));
const GroupLoansPage = lazy(() => import('./pages/loans/GroupLoansPage.jsx'));
const ReportsPage = lazy(() => import('./pages/reports/ReportsPage.jsx'));
const ReportDetailPage = lazy(() => import('./pages/reports/ReportDetailPage.jsx'));
const ReportGeneratorPage = lazy(() => import('./pages/reports/ReportGeneratorPage.jsx'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage.jsx'));
const PlatformDashboardPage = lazy(() => import('./pages/platform/PlatformDashboardPage.jsx'));
const PlatformUsersPage = lazy(() => import('./pages/platform/PlatformUsersPage.jsx'));
const PlatformGroupsPage = lazy(() => import('./pages/platform/PlatformGroupsPage.jsx'));
const PlatformGroupDetailPage = lazy(() => import('./pages/platform/PlatformGroupDetailPage.jsx'));
const PlatformProblemReportsPage = lazy(() => import('./pages/platform/PlatformProblemReportsPage.jsx'));
const PlatformAuditPage = lazy(() => import('./pages/platform/PlatformAuditPage.jsx'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage.jsx'));

const group = (element) => <RequireGroup>{element}</RequireGroup>;
const groupAdmin = (element) => (
  <RequireGroup>
    <RequireGroupAdmin>{element}</RequireGroupAdmin>
  </RequireGroup>
);

export default function App() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
      <Route element={<GuestOnly><AuthLayout /></GuestOnly>}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
      </Route>
      <Route
        path="/onboarding"
        element={
          <RequireAuth>
            <OnboardingGate>
              <OnboardingPage />
            </OnboardingGate>
          </RequireAuth>
        }
      />

      <Route
        element={
          <RequireAuth>
            <AppShell />
          </RequireAuth>
        }
      >
        <Route index element={group(<DashboardPage />)} />
        <Route path="wallet" element={group(<WalletPage />)} />
        <Route path="wallet/topup" element={group(<MoneyPage mode="topup" />)} />
        <Route path="wallet/withdraw" element={group(<MoneyPage mode="withdraw" />)} />
        <Route path="transactions" element={group(<TransactionsPage />)} />
        <Route path="problem-reports" element={group(<ProblemReportsPage />)} />
        <Route path="profile" element={<ProfilePage />} />

        <Route path="group" element={groupAdmin(<GroupOverviewPage />)} />
        <Route path="group/contributions" element={group(<ContributionsPage />)} />
        <Route path="group/compliance" element={groupAdmin(<CompliancePage />)} />
        <Route path="group/members" element={groupAdmin(<MembersPage />)} />
        <Route path="group/settings" element={groupAdmin(<GroupSettingsPage />)} />
        <Route path="group/pool" element={groupAdmin(<PoolPage />)} />
        <Route path="group/loans/mine" element={group(<MyLoansPage />)} />
        <Route path="group/loans/request" element={group(<LoanRequestPage />)} />
        <Route path="group/loans" element={groupAdmin(<GroupLoansPage />)} />
        <Route path="group/reports" element={group(<ReportsPage />)} />
        <Route path="group/reports/new" element={groupAdmin(<ReportGeneratorPage />)} />
        <Route path="reports/:reportId" element={group(<ReportDetailPage />)} />
        <Route path="notifications" element={group(<NotificationsPage />)} />

        <Route path="admin" element={<RequirePlatformAdmin><PlatformDashboardPage /></RequirePlatformAdmin>} />
        <Route path="admin/users" element={<RequirePlatformAdmin><PlatformUsersPage /></RequirePlatformAdmin>} />
        <Route path="admin/groups" element={<RequirePlatformAdmin><PlatformGroupsPage /></RequirePlatformAdmin>} />
        <Route path="admin/groups/:groupId" element={<RequirePlatformAdmin><PlatformGroupDetailPage /></RequirePlatformAdmin>} />
        <Route path="admin/problem-reports" element={<RequirePlatformAdmin><PlatformProblemReportsPage /></RequirePlatformAdmin>} />
        <Route path="admin/audit" element={<RequirePlatformAdmin><PlatformAuditPage /></RequirePlatformAdmin>} />
      </Route>

      <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}
