import {
  ApiError,
  getApiBaseUrl,
  getAuthToken,
  isApiMode,
  parseApiError,
} from '../auth/authClient';
import { createDemoGame } from '../engine/sampleGame';
import { normalizeGameDefinition, type GameDefinition, type MediaAsset } from '../engine/schema';
import { getOfflineGame, updateCachedOfflineGameJson } from './offlineManager';
import { enqueueOfflinePlayEvent } from './offlineQueue';

export interface PlayEventPayload {
  type: 'start' | 'complete';
  completionCode?: string;
  durationSeconds?: number;
}

export interface CompletionRecord {
  id: number;
  completionCode: string | null;
  durationSeconds: number | null;
  completedAt: string;
}

export interface CompletionVerification {
  code: string;
  valid: boolean;
  match: CompletionRecord | null;
}

export interface GameCompletionsResponse {
  stats: { startsCount: number; completionsCount: number };
  completions: CompletionRecord[];
  verification: CompletionVerification | null;
}

export interface GameRepository {
  listGames(): Promise<GameDefinition[]>;
  getGame(idOrSlug: string): Promise<GameDefinition | null>;
  /** Öffentlicher Abruf für Spieler (kein Login erforderlich). */
  getPublicGame(slugOrId: string, betaToken?: string): Promise<GameDefinition | null>;
  saveGame(game: GameDefinition): Promise<GameDefinition>;
  deleteGame(id: string): Promise<void>;
  uploadMedia?(gameId: string, file: File): Promise<MediaAsset>;
  recordPlayEvent(slugOrId: string, event: PlayEventPayload): Promise<void>;
  getGameCompletions(gameId: string, verifyCode?: string): Promise<GameCompletionsResponse>;
  rotateBetaToken(gameId: string): Promise<string>;
  revokeBetaToken(gameId: string): Promise<void>;
}

const STORAGE_KEY = 'cachebuilder:games:v1';
const LOCAL_COMPLETIONS_KEY = 'cachebuilder:completions:v1';

export class LocalGameRepository implements GameRepository {
  private readAll(): GameDefinition[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seeded = [createDemoGame()];
        localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
        return seeded;
      }
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? (parsed as GameDefinition[]).map(normalizeGameDefinition)
        : [];
    } catch {
      return [];
    }
  }

  private writeAll(games: GameDefinition[]): void {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(games));
  }

  async listGames(): Promise<GameDefinition[]> {
    return this.readAll().sort((a, b) =>
      b.meta.updatedAt.localeCompare(a.meta.updatedAt)
    );
  }

  async getGame(idOrSlug: string): Promise<GameDefinition | null> {
    const games = this.readAll();
    return games.find((g) => g.id === idOrSlug || g.slug === idOrSlug) ?? null;
  }

  async getPublicGame(slugOrId: string, betaToken?: string): Promise<GameDefinition | null> {
    const game = await this.getGame(slugOrId);
    if (!game) return null;
    if ((game.status ?? 'draft') !== 'published' && betaToken && game.betaToken === betaToken) {
      return { ...game, betaPreview: true };
    }
    return game;
  }

  async rotateBetaToken(gameId: string): Promise<string> {
    const games = this.readAll();
    const idx = games.findIndex((g) => g.id === gameId);
    const token = `${Math.random().toString(36).slice(2, 14)}${Math.random().toString(36).slice(2, 14)}`;
    if (idx >= 0) {
      games[idx] = { ...games[idx], betaToken: token };
      this.writeAll(games);
    }
    return token;
  }

  async revokeBetaToken(gameId: string): Promise<void> {
    const games = this.readAll();
    const idx = games.findIndex((g) => g.id === gameId);
    if (idx >= 0) {
      games[idx] = { ...games[idx], betaToken: null };
      this.writeAll(games);
    }
  }

  async saveGame(game: GameDefinition): Promise<GameDefinition> {
    const games = this.readAll();
    const updated: GameDefinition = normalizeGameDefinition({
      ...game,
      status: game.status ?? 'draft',
      meta: {
        ...game.meta,
        updatedAt: new Date().toISOString(),
      },
    });
    const index = games.findIndex((g) => g.id === updated.id);
    if (index >= 0) {
      games[index] = updated;
    } else {
      games.push(updated);
    }
    this.writeAll(games);
    return updated;
  }

  async deleteGame(id: string): Promise<void> {
    const games = this.readAll().filter((g) => g.id !== id);
    this.writeAll(games);
  }

  private readCompletionsMap(): Record<string, CompletionRecord[]> {
    try {
      const raw = localStorage.getItem(LOCAL_COMPLETIONS_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, CompletionRecord[]>) : {};
    } catch {
      return {};
    }
  }

  private writeCompletionsMap(map: Record<string, CompletionRecord[]>): void {
    localStorage.setItem(LOCAL_COMPLETIONS_KEY, JSON.stringify(map));
  }

  async recordPlayEvent(slugOrId: string, event: PlayEventPayload): Promise<void> {
    const games = this.readAll();
    const idx = games.findIndex((g) => g.id === slugOrId || g.slug === slugOrId);
    if (idx < 0) return;
    const game = games[idx];
    const current = game.stats ?? { startsCount: 0, completionsCount: 0 };
    games[idx] = {
      ...game,
      stats: {
        startsCount: current.startsCount + (event.type === 'start' ? 1 : 0),
        completionsCount: current.completionsCount + (event.type === 'complete' ? 1 : 0),
      },
    };
    this.writeAll(games);

    if (event.type === 'complete') {
      const codeEnabled = game.meta.completionCodeEnabled !== false;
      const normalizedCode = event.completionCode ? event.completionCode.trim().toUpperCase() : '';
      const map = this.readCompletionsMap();
      const list = map[game.id] ?? [];
      list.unshift({
        id: Date.now() + Math.floor(Math.random() * 1000),
        completionCode: codeEnabled && normalizedCode ? normalizedCode : null,
        durationSeconds: event.durationSeconds ?? null,
        completedAt: new Date().toISOString(),
      });
      map[game.id] = list.slice(0, 100);
      this.writeCompletionsMap(map);
    }
  }

  async getGameCompletions(gameId: string, verifyCode?: string): Promise<GameCompletionsResponse> {
    const game = await this.getGame(gameId);
    const map = this.readCompletionsMap();
    const list = (map[gameId] ?? []).slice(0, 100);
    const normalized = verifyCode ? verifyCode.trim().toUpperCase() : '';
    const match = normalized
      ? list.find((item) => (item.completionCode ?? '').toUpperCase() === normalized) ?? null
      : null;

    return {
      stats: {
        startsCount: game?.stats?.startsCount ?? 0,
        completionsCount: game?.stats?.completionsCount ?? 0,
      },
      completions: list,
      verification: normalized
        ? {
            code: normalized,
            valid: match !== null,
            match,
          }
        : null,
    };
  }
}

/**
 * REST-Client für das Laravel/SQLite-Backend (siehe docs/api-contract.md).
 * Aktivierung über VITE_STORAGE_MODE=api in frontend/.env.
 */
export class ApiGameRepository implements GameRepository {
  private readonly baseUrl: string;

  constructor(baseUrl = getApiBaseUrl()) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  private async request<T>(
    path: string,
    init: RequestInit = {},
    includeAuth = true
  ): Promise<T> {
    const token = includeAuth ? getAuthToken() : null;
    const isFormData = init.body instanceof FormData;
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...((init.headers as Record<string, string>) ?? {}),
    };

    const res = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers,
    });

    if (!res.ok) {
      throw await parseApiError(res);
    }

    if (res.status === 204) {
      return undefined as T;
    }

    return (await res.json()) as T;
  }

  async listGames(): Promise<GameDefinition[]> {
    const list = await this.request<GameDefinition[]>('/games');
    return list.map(normalizeGameDefinition);
  }

  async getGame(idOrSlug: string): Promise<GameDefinition | null> {
    try {
      const game = await this.request<GameDefinition>(
        `/games/${encodeURIComponent(idOrSlug)}`
      );
      return normalizeGameDefinition(game);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 404 || err.status === 401 || err.status === 403)) {
        return null;
      }
      throw err;
    }
  }

  async getPublicGame(slugOrId: string, betaToken?: string): Promise<GameDefinition | null> {
    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        const offline = getOfflineGame(slugOrId);
        return offline ? normalizeGameDefinition(offline.game) : null;
      }
      const query = betaToken?.trim() ? `?beta=${encodeURIComponent(betaToken.trim())}` : '';
      const game = await this.request<GameDefinition>(
        `/play/${encodeURIComponent(slugOrId)}${query}`,
        {},
        false
      );
      const normalized = normalizeGameDefinition(game);
      if (!normalized.betaPreview) {
        updateCachedOfflineGameJson(normalized);
      }
      return normalized;
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        // Fallback: falls der eingeloggte Owner seinen eigenen Entwurf im Player testet
        if (getAuthToken()) {
          return this.getGame(slugOrId);
        }
        return null;
      }
      if (!(err instanceof ApiError)) {
        const offline = getOfflineGame(slugOrId);
        if (offline) {
          return normalizeGameDefinition(offline.game);
        }
      }
      throw err;
    }
  }

  async rotateBetaToken(gameId: string): Promise<string> {
    const res = await this.request<{ betaToken: string }>(
      `/games/${encodeURIComponent(gameId)}/beta-token`,
      { method: 'POST' }
    );
    return res.betaToken;
  }

  async revokeBetaToken(gameId: string): Promise<void> {
    await this.request<void>(`/games/${encodeURIComponent(gameId)}/beta-token`, {
      method: 'DELETE',
    });
  }

  async saveGame(game: GameDefinition): Promise<GameDefinition> {
    const updated: GameDefinition = normalizeGameDefinition({
      ...game,
      status: game.status ?? 'draft',
      meta: { ...game.meta, updatedAt: new Date().toISOString() },
    });

    try {
      const saved = await this.request<GameDefinition>(
        `/games/${encodeURIComponent(updated.id)}`,
        {
          method: 'PUT',
          body: JSON.stringify(updated),
        }
      );
      return normalizeGameDefinition(saved);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        const created = await this.request<GameDefinition>('/games', {
          method: 'POST',
          body: JSON.stringify(updated),
        });
        return normalizeGameDefinition(created);
      }
      throw err;
    }
  }

  async deleteGame(id: string): Promise<void> {
    await this.request<void>(`/games/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  async uploadMedia(gameId: string, file: File): Promise<MediaAsset> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('label', file.name.replace(/\.[^.]+$/, ''));
    return this.request<MediaAsset>(`/games/${encodeURIComponent(gameId)}/media`, {
      method: 'POST',
      body: formData,
    });
  }

  async recordPlayEvent(slugOrId: string, event: PlayEventPayload): Promise<void> {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      enqueueOfflinePlayEvent(slugOrId, event);
      return;
    }
    try {
      await this.request<void>(
        `/play/${encodeURIComponent(slugOrId)}/events`,
        {
          method: 'POST',
          body: JSON.stringify(event),
        },
        false
      );
    } catch (err) {
      // Bei Netzwerkfehler/5xx später automatisch nachsenden; das Spielen darf nie blockieren
      if (!(err instanceof ApiError && err.status >= 400 && err.status < 500)) {
        enqueueOfflinePlayEvent(slugOrId, event);
      }
    }
  }

  async getGameCompletions(gameId: string, verifyCode?: string): Promise<GameCompletionsResponse> {
    const trimmed = verifyCode?.trim();
    const query = trimmed ? `?code=${encodeURIComponent(trimmed)}` : '';
    return this.request<GameCompletionsResponse>(
      `/games/${encodeURIComponent(gameId)}/completions${query}`
    );
  }
}

export const gameRepository: GameRepository = isApiMode()
  ? new ApiGameRepository()
  : new LocalGameRepository();
