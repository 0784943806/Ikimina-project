import { Navigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext.jsx';
import { PageLoader } from './ui.jsx';

export function RequireAuth({ children }) {
  const { isAuthenticated, loading } = useAuth();
  const { t } = useTranslation();
  const location = useLocation();
  if (loading) return <PageLoader label={t('common.checkingSession')} />;
  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}

export function GuestOnly({ children }) {
  const { isAuthenticated, loading, isPlatformAdmin, membership } = useAuth();
  const { t } = useTranslation();
  if (loading) return <PageLoader label={t('common.checkingSession')} />;
  if (isAuthenticated) {
    if (isPlatformAdmin) return <Navigate to="/admin" replace />;
    return <Navigate to={membership ? '/' : '/onboarding'} replace />;
  }
  return children;
}

export function RequireGroup({ children }) {
  const { isPlatformAdmin, membership, loading } = useAuth();
  const { t } = useTranslation();
  if (loading) return <PageLoader label={t('common.loadingGroup')} />;
  if (isPlatformAdmin) return <Navigate to="/admin" replace />;
  if (!membership) return <Navigate to="/onboarding" replace />;
  return children;
}

export function RequireGroupAdmin({ children }) {
  const { isGroupAdmin, loading } = useAuth();
  if (loading) return <PageLoader />;
  if (!isGroupAdmin) return <Navigate to="/" replace />;
  return children;
}

export function RequirePlatformAdmin({ children }) {
  const { isPlatformAdmin, loading } = useAuth();
  if (loading) return <PageLoader />;
  if (!isPlatformAdmin) return <Navigate to="/" replace />;
  return children;
}

export function OnboardingGate({ children }) {
  const { isPlatformAdmin, membership, loading } = useAuth();
  const { t } = useTranslation();
  const location = useLocation();
  const addingGroup = new URLSearchParams(location.search).get('add') === '1';
  if (loading) return <PageLoader label={t('common.loadingAccount')} />;
  if (isPlatformAdmin) return <Navigate to="/admin" replace />;
  if (membership && !addingGroup) return <Navigate to="/" replace />;
  return children;
}
