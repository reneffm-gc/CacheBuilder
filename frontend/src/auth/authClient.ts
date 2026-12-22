export interface AuthUser {
  id: number;
  name: string;
  email: string;
  isAdmin?: boolean;
  isSuperAdmin?: boolean;
  isBlocked?: boolean;
  emailVerified?: boolean;
}

export interface AdminUser {
  id: number;
  name: string;
  email: string;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  isBlocked: boolean;
  blockedAt: string | null;
  gamesCount: number;
  createdAt: string | null;
}

export interface PublicSettings {
  registrationEnabled: boolean;
  captchaEnabled?: boolean;
  emailVerificationRequired?: boolean;
}

export interface PowChallenge {
  algorithm: 'SHA-256';
  challenge: string;
  salt: string;
  maxNumber: number;
  expires: number;
  signature: string;
}

export interface PowSolution extends PowChallenge {
  number: number;
}

export interface AdminMailSettings {
  mailer: 'smtp' | 'log';
  host: string;
  port: number;
  encryption: 'tls' | 'ssl' | '';
  username: string;
  hasPassword: boolean;
  fromAddress: string;
  fromName: string;
  requireEmailVerification: boolean;
}

export interface AnalyticsCounter {
  pageviews: number;
  visitors: number;
}

export interface AnalyticsDailyPoint {
  date: string;
  pageviews: number;
  visitors: number;
}

export interface AnalyticsBreakdownItem {
  value: string;
  pageviews: number;
  visitors: number;
}

export interface AdminAnalyticsSummary {
  days: number;
  overview: {
    today: AnalyticsCounter;
    last7Days: AnalyticsCounter;
    last30Days: AnalyticsCounter;
    total: AnalyticsCounter;
  };
  daily: AnalyticsDailyPoint[];
  platform: {
    usersCount: number;
    gamesCount: number;
    publishedGamesCount: number;
    totalPlayStarts: number;
    totalPlayCompletions: number;
  };
  breakdowns: {
    devices: AnalyticsBreakdownItem[];
    browsers: AnalyticsBreakdownItem[];
    operatingSystems: AnalyticsBreakdownItem[];
    countries: AnalyticsBreakdownItem[];
    topPages: AnalyticsBreakdownItem[];
    referrers?: AnalyticsBreakdownItem[];
  };
}

export interface AuthResponse {
  user: AuthUser;
  token: string;
}

export interface VerificationRequiredResponse {
  requiresVerification: true;
  email: string;
  message: string;
}

export type RegisterResponse = AuthResponse | VerificationRequiredResponse;

const TOKEN_STORAGE_KEY = 'cachebuilder:auth:token';
export const ANALYTICS_IGNORE_COOKIE = 'cb_ignore_analytics';

export function isAnalyticsIgnored(): boolean {
  if (typeof document === 'undefined' || typeof document.cookie !== 'string') {
    return false;
  }
  return document.cookie
    .split(';')
    .some((entry) => entry.trim() === `${ANALYTICS_IGNORE_COOKIE}=1`);
}

export function setAnalyticsIgnored(ignored: boolean): void {
  if (typeof document === 'undefined') return;
  const secure =
    typeof window !== 'undefined' && window.location?.protocol === 'https:' ? '; Secure' : '';
  if (ignored) {
    document.cookie = `${ANALYTICS_IGNORE_COOKIE}=1; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
  } else {
    document.cookie = `${ANALYTICS_IGNORE_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
  }
}

export function isApiMode(): boolean {
  return import.meta.env.VITE_STORAGE_MODE === 'api';
}

export function getApiBaseUrl(): string {
  return (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');
}

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // localStorage ggf. deaktiviert
  }
}

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly fieldErrors?: Record<string, string[]>;

  constructor(
    status: number,
    message: string,
    fieldErrors?: Record<string, string[]>,
    code?: string
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export async function parseApiError(res: Response): Promise<ApiError> {
  try {
    const data = (await res.json()) as {
      message?: string;
      code?: string;
      errors?: Record<string, string[]>;
    };
    return new ApiError(
      res.status,
      data.message || `Server-Fehler (${res.status})`,
      data.errors,
      data.code
    );
  } catch {
    return new ApiError(res.status, `Server-Fehler (${res.status})`);
  }
}

async function authRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getAuthToken();
  const res = await fetch(`${getApiBaseUrl()}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init.headers ?? {}),
    },
  });

  if (!res.ok) {
    throw await parseApiError(res);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return (await res.json()) as T;
}

export const authClient = {
  async getCaptchaChallenge(): Promise<PowChallenge> {
    const res = await fetch(`${getApiBaseUrl()}/captcha/challenge`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw await parseApiError(res);
    }
    return (await res.json()) as PowChallenge;
  },

  async register(
    name: string,
    email: string,
    password: string,
    passwordConfirmation: string,
    options?: {
      captcha?: PowSolution | null;
      website?: string;
      locale?: 'de' | 'en';
    }
  ): Promise<RegisterResponse> {
    const data = await authRequest<RegisterResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name,
        email,
        password,
        password_confirmation: passwordConfirmation,
        captcha: options?.captcha ?? undefined,
        website: options?.website ?? undefined,
        locale: options?.locale ?? 'de',
      }),
    });
    if ('token' in data && data.token) {
      setAuthToken(data.token);
    }
    return data;
  },

  async verifyEmail(params: {
    id: string;
    hash: string;
    expires: string;
    signature: string;
  }): Promise<{ ok: boolean; message: string }> {
    return authRequest<{ ok: boolean; message: string }>('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({
        id: Number(params.id),
        hash: params.hash,
        expires: Number(params.expires),
        signature: params.signature,
      }),
    });
  },

  async resendVerification(
    email: string,
    locale: 'de' | 'en' = 'de'
  ): Promise<{ message: string }> {
    return authRequest<{ message: string }>('/auth/resend-verification', {
      method: 'POST',
      body: JSON.stringify({ email, locale }),
    });
  },

  async forgotPassword(
    email: string,
    locale: 'de' | 'en' = 'de'
  ): Promise<{ message: string }> {
    return authRequest<{ message: string }>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email, locale }),
    });
  },

  async resetPassword(payload: {
    email: string;
    token: string;
    password: string;
    passwordConfirmation: string;
  }): Promise<{ message: string }> {
    return authRequest<{ message: string }>('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({
        email: payload.email,
        token: payload.token,
        password: payload.password,
        password_confirmation: payload.passwordConfirmation,
      }),
    });
  },

  async login(email: string, password: string): Promise<AuthResponse> {
    const data = await authRequest<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setAuthToken(data.token);
    return data;
  },

  async logout(): Promise<void> {
    try {
      await authRequest<void>('/auth/logout', { method: 'POST' });
    } finally {
      setAuthToken(null);
    }
  },

  async me(): Promise<AuthUser> {
    const data = await authRequest<{ user: AuthUser }>('/auth/me');
    return data.user;
  },

  async getPublicSettings(): Promise<PublicSettings> {
    const res = await fetch(`${getApiBaseUrl()}/settings/public`, {
      headers: {
        Accept: 'application/json',
      },
    });
    if (!res.ok) {
      throw await parseApiError(res);
    }
    return (await res.json()) as PublicSettings;
  },

  async updateAdminSettings(settings: PublicSettings): Promise<PublicSettings> {
    return authRequest<PublicSettings>('/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    });
  },

  async listAdminUsers(): Promise<AdminUser[]> {
    return authRequest<AdminUser[]>('/admin/users');
  },

  async createAdminUser(payload: {
    name: string;
    email: string;
    password: string;
    isAdmin: boolean;
  }): Promise<AdminUser> {
    return authRequest<AdminUser>('/admin/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateAdminUser(
    id: number,
    payload: {
      name?: string;
      isAdmin?: boolean;
      isBlocked?: boolean;
      password?: string;
    }
  ): Promise<AdminUser> {
    return authRequest<AdminUser>(`/admin/users/${encodeURIComponent(String(id))}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  async deleteAdminUser(id: number): Promise<void> {
    await authRequest<void>(`/admin/users/${encodeURIComponent(String(id))}`, {
      method: 'DELETE',
    });
  },

  async getAdminMailSettings(): Promise<AdminMailSettings> {
    return authRequest<AdminMailSettings>('/admin/mail-settings');
  },

  async updateAdminMailSettings(payload: {
    mailer: 'smtp' | 'log';
    host: string;
    port: number;
    encryption: 'tls' | 'ssl' | '';
    username: string;
    password?: string;
    clearPassword?: boolean;
    fromAddress: string;
    fromName: string;
    requireEmailVerification: boolean;
  }): Promise<AdminMailSettings> {
    return authRequest<AdminMailSettings>('/admin/mail-settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  async sendTestMail(toEmail?: string): Promise<{ ok: boolean; message: string }> {
    return authRequest<{ ok: boolean; message: string }>('/admin/mail-settings/test', {
      method: 'POST',
      body: JSON.stringify({ toEmail: toEmail || undefined }),
    });
  },

  async updateProfile(payload: {
    name: string;
    email: string;
    currentPassword?: string;
    locale?: 'de' | 'en';
  }): Promise<{ user: AuthUser; emailChanged: boolean; verificationSent: boolean }> {
    return authRequest<{ user: AuthUser; emailChanged: boolean; verificationSent: boolean }>(
      '/auth/profile',
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    );
  },

  async updatePassword(payload: {
    currentPassword: string;
    password: string;
    passwordConfirmation: string;
  }): Promise<{ message: string }> {
    return authRequest<{ message: string }>('/auth/password', {
      method: 'PUT',
      body: JSON.stringify({
        currentPassword: payload.currentPassword,
        password: payload.password,
        password_confirmation: payload.passwordConfirmation,
      }),
    });
  },

  async deleteAccount(currentPassword: string): Promise<void> {
    await authRequest<void>('/auth/account', {
      method: 'DELETE',
      body: JSON.stringify({ currentPassword }),
    });
    setAuthToken(null);
  },

  async getAdminAnalytics(days = 30): Promise<AdminAnalyticsSummary> {
    return authRequest<AdminAnalyticsSummary>(`/admin/analytics?days=${encodeURIComponent(days)}`);
  },

  recordPageVisit(path: string, referrer?: string): void {
    if (!isApiMode() || isAnalyticsIgnored()) return;
    const payload: { path: string; referrer?: string } = { path };
    if (referrer !== undefined) {
      payload.referrer = referrer;
    }
    void fetch(`${getApiBaseUrl()}/analytics/visit`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => {
      // Statistik darf die Navigation niemals beeinträchtigen
    });
  },
};
