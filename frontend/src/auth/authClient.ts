export interface AuthUser {
  id: number;
  name: string;
  email: string;
  isAdmin?: boolean;
  isBlocked?: boolean;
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
}

export interface AuthResponse {
  user: AuthUser;
  token: string;
}

const TOKEN_STORAGE_KEY = 'cachebuilder:auth:token';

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
  readonly fieldErrors?: Record<string, string[]>;

  constructor(status: number, message: string, fieldErrors?: Record<string, string[]>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

export async function parseApiError(res: Response): Promise<ApiError> {
  try {
    const data = (await res.json()) as {
      message?: string;
      errors?: Record<string, string[]>;
    };
    return new ApiError(
      res.status,
      data.message || `Server-Fehler (${res.status})`,
      data.errors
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
  async register(
    name: string,
    email: string,
    password: string,
    passwordConfirmation: string
  ): Promise<AuthResponse> {
    const data = await authRequest<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name,
        email,
        password,
        password_confirmation: passwordConfirmation,
      }),
    });
    setAuthToken(data.token);
    return data;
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
};
