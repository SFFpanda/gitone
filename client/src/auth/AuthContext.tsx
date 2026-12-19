import { createContext, use, useCallback, useEffect, useMemo, useState } from 'react';
import { api, ApiError, getToken, setToken, type User } from '../api/client';

interface AuthValue {
  user: User | null;
  /** True until the stored token has been checked against the server. */
  loading: boolean;
  /** Set when the API cannot be reached at all. */
  offline: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string, role: 'student' | 'instructor') => Promise<void>;
  signOut: () => void;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);

  // A token in storage proves nothing on its own: ask the server who it is for.
  useEffect(() => {
    let cancelled = false;
    if (!getToken()) {
      setLoading(false);
      return;
    }
    api
      .me()
      .then(({ user: u }) => {
        if (!cancelled) setUser(u);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 0) setOffline(true);
        else setToken(null); // expired or rejected
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const { user: u, token } = await api.login(email, password);
    setToken(token);
    setUser(u);
    setOffline(false);
  }, []);

  const signUp = useCallback(
    async (name: string, email: string, password: string, role: 'student' | 'instructor') => {
      const { user: u, token } = await api.register(name, email, password, role);
      setToken(token);
      setUser(u);
      setOffline(false);
    },
    [],
  );

  const signOut = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, loading, offline, signIn, signUp, signOut }),
    [user, loading, offline, signIn, signUp, signOut],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): AuthValue {
  const ctx = use(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
