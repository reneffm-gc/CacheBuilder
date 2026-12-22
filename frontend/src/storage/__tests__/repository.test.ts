import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ANALYTICS_IGNORE_COOKIE,
  ApiError,
  authClient,
  getAuthToken,
  isAnalyticsIgnored,
  setAnalyticsIgnored,
  setAuthToken,
} from '../../auth/authClient';
import { sha256Hex, solvePowChallenge } from '../../auth/powSolver';
import { createEmptyGame } from '../../engine/schema';
import { ApiGameRepository, LocalGameRepository } from '../repository';

function mockJsonResponse(status: number, body?: unknown): Response {
  if (status === 204) {
    return new Response(null, { status });
  }
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('authClient & ApiGameRepository', () => {
  const store = new Map<string, string>();
  const mockStorage: Storage = {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key) => store.get(key) ?? null,
    key: (index) => Array.from(store.keys())[index] ?? null,
    removeItem: (key) => {
      store.delete(key);
    },
    setItem: (key, value) => {
      store.set(key, value);
    },
  };

  beforeEach(() => {
    store.clear();
    vi.stubGlobal('localStorage', mockStorage);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('registers, stores token, handles 422 errors and logs out', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        mockJsonResponse(201, {
          user: { id: 1, name: 'Rene', email: 'rene@cachebuilder.de' },
          token: 'tok_abc',
        })
      )
      .mockResolvedValueOnce(
        mockJsonResponse(422, {
          message: 'E-Mail oder Passwort ist falsch.',
        })
      )
      .mockResolvedValueOnce(mockJsonResponse(204));
    vi.stubGlobal('fetch', fetchMock);

    const res = await authClient.register('Rene', 'rene@cachebuilder.de', 'secret1234', 'secret1234');
    expect('token' in res && res.token).toBe('tok_abc');
    expect(getAuthToken()).toBe('tok_abc');

    await expect(authClient.login('rene@cachebuilder.de', 'wrong')).rejects.toBeInstanceOf(ApiError);

    await authClient.logout();
    expect(getAuthToken()).toBeNull();
  });

  it('fetches public settings without auth and updates admin settings with Bearer token', async () => {
    setAuthToken('tok_admin');
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(mockJsonResponse(200, { registrationEnabled: true }))
      .mockResolvedValueOnce(mockJsonResponse(200, { registrationEnabled: false }))
      .mockResolvedValueOnce(
        mockJsonResponse(403, { message: 'Nur Administratoren dürfen diese Einstellung ändern.' })
      );
    vi.stubGlobal('fetch', fetchMock);

    const pub = await authClient.getPublicSettings();
    expect(pub.registrationEnabled).toBe(true);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/settings/public');
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined();

    const updated = await authClient.updateAdminSettings({ registrationEnabled: false });
    expect(updated.registrationEnabled).toBe(false);
    expect(fetchMock.mock.calls[1][1].method).toBe('PUT');
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe('Bearer tok_admin');

    await expect(
      authClient.updateAdminSettings({ registrationEnabled: true })
    ).rejects.toMatchObject({ status: 403 });
  });

  it('sends Bearer token for owner endpoints and omits it for public play endpoint', async () => {
    setAuthToken('tok_owner');
    const game = createEmptyGame('API-Test');
    game.status = 'published';

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(mockJsonResponse(200, [game]))
      .mockResolvedValueOnce(mockJsonResponse(404, { message: 'Not found' }))
      .mockResolvedValueOnce(mockJsonResponse(201, game))
      .mockResolvedValueOnce(mockJsonResponse(200, game))
      .mockResolvedValueOnce(
        mockJsonResponse(201, {
          id: 'media_1',
          kind: 'image',
          label: 'foto',
          url: '/storage/games/1/foto.png',
        })
      );
    vi.stubGlobal('fetch', fetchMock);

    const repo = new ApiGameRepository('https://cachebuilder.de/api');

    const list = await repo.listGames();
    expect(list).toHaveLength(1);
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer tok_owner');

    // saveGame: PUT 404 -> fällt sauber auf POST zurück
    const saved = await repo.saveGame(game);
    expect(saved.status).toBe('published');
    expect(fetchMock.mock.calls[1][1].method).toBe('PUT');
    expect(fetchMock.mock.calls[2][1].method).toBe('POST');

    // Öffentlicher Play-Abruf sendet keinen Authorization-Header
    const pub = await repo.getPublicGame(game.slug);
    expect(pub?.meta.title).toBe('API-Test');
    expect(fetchMock.mock.calls[3][0]).toBe(
      `https://cachebuilder.de/api/play/${encodeURIComponent(game.slug)}`
    );
    expect(fetchMock.mock.calls[3][1].headers.Authorization).toBeUndefined();

    // Media-Upload nutzt FormData
    const file = new File(['abc'], 'foto.png', { type: 'image/png' });
    const media = await repo.uploadMedia(game.id, file);
    expect(media.url).toBe('/storage/games/1/foto.png');
    expect(fetchMock.mock.calls[4][1].body).toBeInstanceOf(FormData);
    expect(fetchMock.mock.calls[4][1].headers['Content-Type']).toBeUndefined();
  });

  it('records anonymous play events without Authorization header', async () => {
    setAuthToken('tok_owner');
    const fetchMock = vi.fn().mockResolvedValueOnce(mockJsonResponse(200, { ok: true }));
    vi.stubGlobal('fetch', fetchMock);

    const repo = new ApiGameRepository('https://cachebuilder.de/api');
    await repo.recordPlayEvent('my-cache', {
      type: 'complete',
      completionCode: 'CB-1234-AB',
      durationSeconds: 300,
    });

    expect(fetchMock.mock.calls[0][0]).toBe('https://cachebuilder.de/api/play/my-cache/events');
    expect(fetchMock.mock.calls[0][1].method).toBe('POST');
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined();
  });

  it('fetches and verifies completion codes via API repository', async () => {
    setAuthToken('tok_owner');
    const mockRes = {
      stats: { startsCount: 4, completionsCount: 1 },
      completions: [
        {
          id: 1,
          completionCode: 'CB-7K3M-9P',
          durationSeconds: 420,
          completedAt: '2026-12-22T00:00:00Z',
        },
      ],
      verification: {
        code: 'CB-7K3M-9P',
        valid: true,
        match: {
          id: 1,
          completionCode: 'CB-7K3M-9P',
          durationSeconds: 420,
          completedAt: '2026-12-22T00:00:00Z',
        },
      },
    };
    const fetchMock = vi.fn().mockResolvedValueOnce(mockJsonResponse(200, mockRes));
    vi.stubGlobal('fetch', fetchMock);

    const repo = new ApiGameRepository('https://cachebuilder.de/api');
    const res = await repo.getGameCompletions('game_1', ' cb-7k3m-9p ');

    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://cachebuilder.de/api/games/game_1/completions?code=cb-7k3m-9p'
    );
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer tok_owner');
    expect(res.verification?.valid).toBe(true);
  });

  it('stores and verifies completion codes locally and respects disable flag', async () => {
    const repo = new LocalGameRepository();
    const game = createEmptyGame('Local-Code-Test');
    await repo.saveGame(game);

    await repo.recordPlayEvent(game.id, {
      type: 'complete',
      completionCode: 'cb-abcd-12',
      durationSeconds: 185,
    });

    const validRes = await repo.getGameCompletions(game.id, 'CB-ABCD-12');
    expect(validRes.stats.completionsCount).toBe(1);
    expect(validRes.completions).toHaveLength(1);
    expect(validRes.completions[0].completionCode).toBe('CB-ABCD-12');
    expect(validRes.verification?.valid).toBe(true);
    expect(validRes.verification?.match?.durationSeconds).toBe(185);

    const invalidRes = await repo.getGameCompletions(game.id, 'CB-NOPE-00');
    expect(invalidRes.verification?.valid).toBe(false);
    expect(invalidRes.verification?.match).toBeNull();

    // Deaktivieren -> neuer Abschluss speichert keinen Code
    const latest = (await repo.getGame(game.id))!;
    await repo.saveGame({
      ...latest,
      meta: { ...latest.meta, completionCodeEnabled: false },
    });
    await repo.recordPlayEvent(game.id, {
      type: 'complete',
      completionCode: 'CB-SKIP-99',
      durationSeconds: 60,
    });

    const disabledRes = await repo.getGameCompletions(game.id, 'CB-SKIP-99');
    expect(disabledRes.stats.completionsCount).toBe(2);
    expect(disabledRes.completions[0].completionCode).toBeNull();
    expect(disabledRes.verification?.valid).toBe(false);
  });

  it('calls admin user management endpoints with Bearer token', async () => {
    setAuthToken('tok_admin');
    const sampleUser = {
      id: 2,
      name: 'Tester',
      email: 'tester@cachebuilder.de',
      isAdmin: false,
      isSuperAdmin: false,
      isBlocked: false,
      blockedAt: null,
      gamesCount: 1,
      createdAt: '2026-12-21T20:00:00Z',
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(mockJsonResponse(200, [sampleUser]))
      .mockResolvedValueOnce(mockJsonResponse(201, sampleUser))
      .mockResolvedValueOnce(mockJsonResponse(200, { ...sampleUser, isAdmin: true }))
      .mockResolvedValueOnce(mockJsonResponse(204));
    vi.stubGlobal('fetch', fetchMock);

    const list = await authClient.listAdminUsers();
    expect(list).toHaveLength(1);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/admin/users');
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer tok_admin');

    const created = await authClient.createAdminUser({
      name: 'Tester',
      email: 'tester@cachebuilder.de',
      password: 'password123',
      isAdmin: false,
    });
    expect(created.email).toBe('tester@cachebuilder.de');
    expect(fetchMock.mock.calls[1][1].method).toBe('POST');

    const updated = await authClient.updateAdminUser(2, { isAdmin: true });
    expect(updated.isAdmin).toBe(true);
    expect(fetchMock.mock.calls[2][0]).toBe('/api/admin/users/2');
    expect(fetchMock.mock.calls[2][1].method).toBe('PUT');

    await authClient.deleteAdminUser(2);
    expect(fetchMock.mock.calls[3][0]).toBe('/api/admin/users/2');
    expect(fetchMock.mock.calls[3][1].method).toBe('DELETE');
  });

  it('supports beta token rotation, revocation and beta query param on public play endpoint', async () => {
    setAuthToken('tok_owner');
    const game = createEmptyGame('Beta-Game');
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(mockJsonResponse(200, { betaToken: 'secret-beta-token-123' }))
      .mockResolvedValueOnce(mockJsonResponse(200, { ...game, betaPreview: true }))
      .mockResolvedValueOnce(mockJsonResponse(204));
    vi.stubGlobal('fetch', fetchMock);

    const repo = new ApiGameRepository('https://cachebuilder.de/api');
    const token = await repo.rotateBetaToken(game.id);
    expect(token).toBe('secret-beta-token-123');
    expect(fetchMock.mock.calls[0][0]).toBe(
      `https://cachebuilder.de/api/games/${game.id}/beta-token`
    );
    expect(fetchMock.mock.calls[0][1].method).toBe('POST');

    const preview = await repo.getPublicGame(game.slug, token);
    expect(preview?.betaPreview).toBe(true);
    expect(fetchMock.mock.calls[1][0]).toBe(
      `https://cachebuilder.de/api/play/${game.slug}?beta=secret-beta-token-123`
    );

    await repo.revokeBetaToken(game.id);
    expect(fetchMock.mock.calls[2][1].method).toBe('DELETE');
  });

  it('fetches admin analytics summary with Bearer token', async () => {
    setAuthToken('tok_admin');
    const sampleSummary = {
      days: 30,
      overview: {
        today: { pageviews: 12, visitors: 5 },
        last7Days: { pageviews: 40, visitors: 15 },
        last30Days: { pageviews: 120, visitors: 42 },
        total: { pageviews: 250, visitors: 90 },
      },
      daily: [{ date: '2026-12-22', pageviews: 12, visitors: 5 }],
      platform: {
        usersCount: 3,
        gamesCount: 6,
        publishedGamesCount: 4,
        totalPlayStarts: 20,
        totalPlayCompletions: 8,
      },
      breakdowns: {
        devices: [{ value: 'mobile', pageviews: 8, visitors: 3 }],
        browsers: [{ value: 'Chrome', pageviews: 8, visitors: 3 }],
        operatingSystems: [{ value: 'Android', pageviews: 8, visitors: 3 }],
        countries: [{ value: 'DE', pageviews: 12, visitors: 5 }],
        topPages: [{ value: '/', pageviews: 7, visitors: 4 }],
      },
    };
    const fetchMock = vi.fn().mockResolvedValueOnce(mockJsonResponse(200, sampleSummary));
    vi.stubGlobal('fetch', fetchMock);

    const res = await authClient.getAdminAnalytics(30);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/admin/analytics?days=30');
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer tok_admin');
    expect(res.overview.today.visitors).toBe(5);
    expect(res.breakdowns.devices[0].value).toBe('mobile');
  });

  it('toggles admin analytics opt-out cookie and skips visit tracking when set', () => {
    let cookieJar = '';
    const originalDocument = globalThis.document;
    Object.defineProperty(globalThis, 'document', {
      value: {
        get cookie() {
          return cookieJar;
        },
        set cookie(val: string) {
          const [pair] = val.split(';');
          const [name, value] = pair.split('=');
          if (val.includes('Max-Age=0') || value === '') {
            cookieJar = '';
          } else {
            cookieJar = `${name.trim()}=${value.trim()}`;
          }
        },
      },
      configurable: true,
      writable: true,
    });

    try {
      expect(isAnalyticsIgnored()).toBe(false);
      setAnalyticsIgnored(true);
      expect(cookieJar).toBe(`${ANALYTICS_IGNORE_COOKIE}=1`);
      expect(isAnalyticsIgnored()).toBe(true);

      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);
      authClient.recordPageVisit('/admin-check');
      expect(fetchMock).not.toHaveBeenCalled();

      setAnalyticsIgnored(false);
      expect(isAnalyticsIgnored()).toBe(false);
    } finally {
      Object.defineProperty(globalThis, 'document', {
        value: originalDocument,
        configurable: true,
        writable: true,
      });
    }
  });

  it('solves Proof-of-Work captcha challenges and calls mail/verify endpoints', async () => {
    const salt = 'test-salt-123';
    const secret = 123;
    const challengeHash = await sha256Hex(`${salt}${secret}`);
    const solution = await solvePowChallenge({
      algorithm: 'SHA-256',
      challenge: challengeHash,
      salt,
      maxNumber: 500,
      expires: Math.floor(Date.now() / 1000) + 600,
      signature: 'sig',
    });
    expect(solution.number).toBe(secret);

    setAuthToken('tok_admin');
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        mockJsonResponse(200, {
          mailer: 'smtp',
          host: 'smtp.example.de',
          port: 587,
          encryption: 'tls',
          username: 'noreply@cachebuilder.de',
          hasPassword: true,
          fromAddress: 'noreply@cachebuilder.de',
          fromName: 'CacheBuilder',
          requireEmailVerification: false,
        })
      )
      .mockResolvedValueOnce(mockJsonResponse(200, { ok: true, message: 'Sent' }));
    vi.stubGlobal('fetch', fetchMock);

    const cfg = await authClient.getAdminMailSettings();
    expect(cfg.host).toBe('smtp.example.de');
    expect(cfg.hasPassword).toBe(true);

    const testRes = await authClient.sendTestMail('mail@renebretz.de');
    expect(testRes.ok).toBe(true);
    expect(fetchMock.mock.calls[1][0]).toBe('/api/admin/mail-settings/test');
  });

  it('calls self-service profile, password and delete account endpoints', async () => {
    setAuthToken('tok_user');
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        mockJsonResponse(200, {
          user: { id: 5, name: 'Neu', email: 'neu@cachebuilder.de' },
          emailChanged: true,
          verificationSent: false,
        })
      )
      .mockResolvedValueOnce(mockJsonResponse(200, { message: 'OK' }))
      .mockResolvedValueOnce(mockJsonResponse(204));
    vi.stubGlobal('fetch', fetchMock);

    const prof = await authClient.updateProfile({
      name: 'Neu',
      email: 'neu@cachebuilder.de',
      currentPassword: 'secret',
    });
    expect(prof.emailChanged).toBe(true);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/auth/profile');
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer tok_user');

    await authClient.updatePassword({
      currentPassword: 'secret',
      password: 'newpassword1',
      passwordConfirmation: 'newpassword1',
    });
    expect(fetchMock.mock.calls[1][0]).toBe('/api/auth/password');

    await authClient.deleteAccount('newpassword1');
    expect(fetchMock.mock.calls[2][0]).toBe('/api/auth/account');
    expect(fetchMock.mock.calls[2][1].method).toBe('DELETE');
    expect(getAuthToken()).toBeNull();
  });
});
