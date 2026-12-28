'use client';

import type { AuthResponse, LoginRequest, Me, SignupRequest } from '@codequest/shared';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { identify, resetAnalytics, track } from '@/lib/analytics';
import { api, apiUrl, refreshAccessToken, setAccessToken } from '@/lib/api';
import { browserTimeZone } from '@/lib/timezone';

type AuthState =
  | { status: 'loading'; user: null }
  | { status: 'anonymous'; user: null }
  | { status: 'authenticated'; user: Me };

interface AuthContextValue {
  status: AuthState['status'];
  user: Me | null;
  login: (input: LoginRequest) => Promise<Me>;
  signup: (input: SignupRequest) => Promise<Me>;
  logout: () => Promise<void>;
  /** Full-page redirect to Google; comes back through /auth/callback. */
  loginWithGoogle: (next?: string) => void;
  /** Re-reads the session (after Google sign-in) and returns the user, or null. */
  reloadSession: () => Promise<Me | null>;
  /** Replaces the cached user after a successful PATCH /me. */
  setUser: (user: Me) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>');
  return value;
}

/** Restores the session once per page load (shared by React Strict Mode's double effect). */
let restoring: Promise<Me | null> | null = null;
async function restoreSession(): Promise<Me | null> {
  const token = await refreshAccessToken();
  if (!token) return null;
  try {
    return await api<Me>('/me');
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading', user: null });

  const apply = useCallback((user: Me | null) => {
    setState(user ? { status: 'authenticated', user } : { status: 'anonymous', user: null });
    if (user) identify(user.id);
  }, []);

  useEffect(() => {
    let active = true;
    restoring ??= restoreSession();
    void restoring.then((user) => {
      if (active) apply(user);
    });
    return () => {
      active = false;
    };
  }, [apply]);

  const finishSignIn = useCallback(
    (res: AuthResponse) => {
      setAccessToken(res.accessToken);
      restoring = Promise.resolve(res.user);
      apply(res.user);
      return res.user;
    },
    [apply],
  );

  const login = useCallback(
    async (input: LoginRequest) =>
      finishSignIn(
        await api<AuthResponse>('/auth/login', { method: 'POST', body: input, auth: false }),
      ),
    [finishSignIn],
  );

  const signup = useCallback(
    async (input: SignupRequest) => {
      const user = finishSignIn(
        await api<AuthResponse>('/auth/signup', { method: 'POST', body: input, auth: false }),
      );
      track('signup', { method: 'email' });
      return user;
    },
    [finishSignIn],
  );

  const logout = useCallback(async () => {
    try {
      await api('/auth/logout', { method: 'POST', auth: false });
    } finally {
      setAccessToken(null);
      restoring = Promise.resolve(null);
      apply(null);
      resetAnalytics();
    }
  }, [apply]);

  const loginWithGoogle = useCallback((next = '/learn') => {
    window.location.assign(apiUrl('/auth/google', { next, tz: browserTimeZone() }));
  }, []);

  const reloadSession = useCallback(async () => {
    restoring = restoreSession();
    const user = await restoring;
    apply(user);
    return user;
  }, [apply]);

  const setUser = useCallback((user: Me) => apply(user), [apply]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status: state.status,
      user: state.user,
      login,
      signup,
      logout,
      loginWithGoogle,
      reloadSession,
      setUser,
    }),
    [state, login, signup, logout, loginWithGoogle, reloadSession, setUser],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}
