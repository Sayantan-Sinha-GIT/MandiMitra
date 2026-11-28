import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  apiFetch,
  fetchAuthConfig,
  loadStoredAuth,
  saveStoredAuth,
  type ApiUser,
  type AuthConfigResponse,
} from '../lib/api';

interface AuthContextValue {
  user: ApiUser | null;
  loading: boolean;
  authConfig: AuthConfigResponse | null;
  setSession: (accessToken: string, refreshToken: string, user: ApiUser) => void;
  switchRole: (role: 'farmer' | 'buyer' | 'transporter' | 'admin') => Promise<ApiUser>;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<ApiUser | null>(() => loadStoredAuth()?.user ?? null);
  const [authConfig, setAuthConfig] = useState<AuthConfigResponse | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchAuthConfig().then(setAuthConfig).catch(() => {});
  }, []);

  const refreshUser = useCallback(async () => {
    const stored = loadStoredAuth();
    if (!stored) {
      setUser(null);
      return;
    }
    try {
      const data = await apiFetch<{ user: ApiUser }>('/api/v1/auth/me');
      saveStoredAuth({ ...stored, user: data.user });
      setUser(data.user);
    } catch {
      saveStoredAuth(null);
      setUser(null);
    }
  }, []);

  useEffect(() => {
    if (loadStoredAuth()) {
      void refreshUser();
    }
  }, [refreshUser]);

  const setSession = useCallback((accessToken: string, refreshToken: string, u: ApiUser) => {
    saveStoredAuth({ accessToken, refreshToken, user: u });
    setUser(u);
  }, []);

  const switchRole = useCallback(async (role: 'farmer' | 'buyer' | 'transporter' | 'admin') => {
    setLoading(true);
    try {
      const data = await apiFetch<{ accessToken: string; refreshToken: string; user: ApiUser }>('/api/v1/auth/role', {
        method: 'POST',
        body: JSON.stringify({ role }),
      });
      saveStoredAuth({ accessToken: data.accessToken, refreshToken: data.refreshToken, user: data.user });
      setUser(data.user);
      return data.user;
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiFetch('/api/v1/auth/logout', { method: 'POST' });
    } catch {
      // ignore if already expired
    }
    saveStoredAuth(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, authConfig, setSession, switchRole, refreshUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
