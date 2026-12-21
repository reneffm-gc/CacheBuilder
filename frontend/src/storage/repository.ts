import {
  ApiError,
  getApiBaseUrl,
  getAuthToken,
  isApiMode,
  parseApiError,
} from '../auth/authClient';
import { createDemoGame } from '../engine/sampleGame';
import { normalizeGameDefinition, type GameDefinition, type MediaAsset } from '../engine/schema';

export interface PlayEventPayload {
  type: 'start' | 'complete';
  completionCode?: string;
  durationSeconds?: number;
}

export interface GameRepository {
  listGames(): Promise<GameDefinition[]>;
  getGame(idOrSlug: string): Promise<GameDefinition | null>;
  /** Öffentlicher Abruf für Spieler (kein Login erforderlich). */
  getPublicGame(slugOrId: string): Promise<GameDefinition | null>;
  saveGame(game: GameDefinition): Promise<GameDefinition>;
  deleteGame(id: string): Promise<void>;
  uploadMedia?(gameId: string, file: File): Promise<MediaAsset>;
  recordPlayEvent(slugOrId: string, event: PlayEventPayload): Promise<void>;
}

const STORAGE_KEY = 'cachebuilder:games:v1';

class LocalGameRepository implements GameRepository {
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

  async getPublicGame(slugOrId: string): Promise<GameDefinition | null> {
    return this.getGame(slugOrId);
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

  async recordPlayEvent(slugOrId: string, event: PlayEventPayload): Promise<void> {
    const games = this.readAll();
    const idx = games.findIndex((g) => g.id === slugOrId || g.slug === slugOrId);
    if (idx < 0) return;
    const current = games[idx].stats ?? { startsCount: 0, completionsCount: 0 };
    games[idx] = {
      ...games[idx],
      stats: {
        startsCount: current.startsCount + (event.type === 'start' ? 1 : 0),
        completionsCount: current.completionsCount + (event.type === 'complete' ? 1 : 0),
      },
    };
    this.writeAll(games);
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

  async getPublicGame(slugOrId: string): Promise<GameDefinition | null> {
    try {
      const game = await this.request<GameDefinition>(
        `/play/${encodeURIComponent(slugOrId)}`,
        {},
        false
      );
      return normalizeGameDefinition(game);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        // Fallback: falls der eingeloggte Owner seinen eigenen Entwurf im Player testet
        if (getAuthToken()) {
          return this.getGame(slugOrId);
        }
        return null;
      }
      throw err;
    }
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
    try {
      await this.request<void>(
        `/play/${encodeURIComponent(slugOrId)}/events`,
        {
          method: 'POST',
          body: JSON.stringify(event),
        },
        false
      );
    } catch {
      // Statistik-Fehler dürfen das Spielen vor Ort niemals blockieren
    }
  }
}

export const gameRepository: GameRepository = isApiMode()
  ? new ApiGameRepository()
  : new LocalGameRepository();
