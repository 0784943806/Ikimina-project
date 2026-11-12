import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import i18next from '../i18n/index.js';
import api, { TOKEN_KEY, apiData } from '../api/client.js';

const AuthContext = createContext(null);
export const ACTIVE_GROUP_KEY = 'ibimina.activeGroupId';

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [profile, setProfile] = useState(null);
  const [activeGroupId, setActiveGroupId] = useState(() => localStorage.getItem(ACTIVE_GROUP_KEY));
  const [loading, setLoading] = useState(Boolean(localStorage.getItem(TOKEN_KEY)));

  const clearSession = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(ACTIVE_GROUP_KEY);
    setToken(null);
    setProfile(null);
    setActiveGroupId(null);
  }, []);

  const loadProfile = useCallback(async () => {
    if (!localStorage.getItem(TOKEN_KEY)) {
      setLoading(false);
      return null;
    }
    try {
      const data = await apiData(api.get('/auth/me'));
      setProfile(data);
      setActiveGroupId((current) => {
        const ids = (data?.memberships || []).map((membership) => String(membership.group?.id)).filter(Boolean);
        if (current && ids.includes(String(current))) return current;
        const next = ids[0] || null;
        if (next) localStorage.setItem(ACTIVE_GROUP_KEY, next);
        else localStorage.removeItem(ACTIVE_GROUP_KEY);
        return next;
      });
      return data;
    } catch (error) {
      if (error.status === 401) clearSession();
      return null;
    } finally {
      setLoading(false);
    }
  }, [clearSession]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    const onUnauthorized = () => {
      localStorage.removeItem(ACTIVE_GROUP_KEY);
      setToken(null);
      setProfile(null);
      setActiveGroupId(null);
    };
    window.addEventListener('ibimina:unauthorized', onUnauthorized);
    return () => window.removeEventListener('ibimina:unauthorized', onUnauthorized);
  }, []);

  const setActiveGroup = useCallback((groupId) => {
    const next = groupId ? String(groupId) : null;
    if (next) localStorage.setItem(ACTIVE_GROUP_KEY, next);
    else localStorage.removeItem(ACTIVE_GROUP_KEY);
    setActiveGroupId(next);
  }, []);

  const applyAuth = useCallback(
    async (result) => {
      localStorage.setItem(TOKEN_KEY, result.token);
      setToken(result.token);
      setLoading(true);
      const full = await loadProfile();
      return full;
    },
    [loadProfile]
  );

  const login = useCallback(
    async (credentials) => {
      const result = await apiData(api.post('/auth/login', credentials));
      return applyAuth(result);
    },
    [applyAuth]
  );

  const register = useCallback(
    async (payload) => {
      const result = await apiData(api.post('/auth/register', payload));
      return applyAuth(result);
    },
    [applyAuth]
  );

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore
    }
    clearSession();
    toast.success(i18next.t('appShell.signedOut'));
  }, [clearSession]);

  const memberships = useMemo(() => profile?.memberships || [], [profile]);
  const membership = useMemo(() => {
    if (!memberships.length) return null;
    return memberships.find((item) => String(item.group?.id) === String(activeGroupId)) || memberships[0];
  }, [memberships, activeGroupId]);

  const value = useMemo(
    () => ({
      token,
      profile,
      user: profile?.user || null,
      wallet: profile?.wallet || null,
      memberships,
      membership,
      group: membership?.group || null,
      role: membership?.role || null,
      activeGroupId: membership?.group?.id || null,
      setActiveGroup,
      isPlatformAdmin: profile?.user?.platformRole === 'platform_admin',
      isGroupAdmin: membership?.role === 'admin',
      isAuthenticated: Boolean(token),
      loading,
      login,
      register,
      logout,
      refreshProfile: loadProfile
    }),
    [token, profile, memberships, membership, activeGroupId, setActiveGroup, loading, login, register, logout, loadProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
