import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  ApiError,
  authClient,
  getAuthToken,
  isApiMode,
  setAuthToken,
  type AuthUser,
  type PowSolution,
} from './authClient';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  apiMode: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (
    name: string,
    email: string,
    password: string,
    passwordConfirmation: string,
    options?: {
      captcha?: PowSolution | null;
      website?: string;
      locale?: 'de' | 'en';
    }
  ) => Promise<{ requiresVerification?: boolean; message?: string; email?: string }>;
  logout: () => Promise<void>;
  setCurrentUser: (user: AuthUser | null) => void;
}

const LOCAL_USER: AuthUser = {
  id: 0,
  name: 'Lokal-Modus',
  email: 'local@cachebuilder.de',
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const apiMode = isApiMode();
  const [user, setUser] = useState<AuthUser | null>(apiMode ? null : LOCAL_USER);
  const [loading, setLoading] = useState<boolean>(apiMode);

  useEffect(() => {
    if (!apiMode) {
      setUser(LOCAL_USER);
      setLoading(false);
      return;
    }

    const token = getAuthToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    authClient
      .me()
      .then((me) => {
        if (!cancelled) {
          setUser(me);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          setAuthToken(null);
        }
        if (!cancelled) {
          setUser(null);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [apiMode]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await authClient.login(email, password);
    setUser(res.user);
  }, []);

  const register = useCallback(
    async (
      name: string,
      email: string,
      password: string,
      passwordConfirmation: string,
      options?: {
        captcha?: PowSolution | null;
        website?: string;
        locale?: 'de' | 'en';
      }
    ) => {
      const res = await authClient.register(
        name,
        email,
        password,
        passwordConfirmation,
        options
      );
      if ('requiresVerification' in res && res.requiresVerification) {
        return {
          requiresVerification: true,
          email: res.email,
          message: res.message,
        };
      }
      setUser((res as { user: AuthUser }).user);
      return {};
    },
    []
  );

  const logout = useCallback(async () => {
    if (!apiMode) return;
    await authClient.logout();
    setUser(null);
  }, [apiMode]);

  const setCurrentUser = useCallback((nextUser: AuthUser | null) => {
    setUser(nextUser);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, loading, apiMode, login, register, logout, setCurrentUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth muss innerhalb eines AuthProvider genutzt werden.');
  }
  return ctx;
}
