import { createDemoGame } from '../engine/sampleGame';
import type { GameDefinition } from '../engine/schema';

export interface GameRepository {
  listGames(): Promise<GameDefinition[]>;
  getGame(idOrSlug: string): Promise<GameDefinition | null>;
  saveGame(game: GameDefinition): Promise<GameDefinition>;
  deleteGame(id: string): Promise<void>;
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
      return Array.isArray(parsed) ? (parsed as GameDefinition[]) : [];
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

  async saveGame(game: GameDefinition): Promise<GameDefinition> {
    const games = this.readAll();
    const updated: GameDefinition = {
      ...game,
      meta: {
        ...game.meta,
        updatedAt: new Date().toISOString(),
      },
    };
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
}

/**
 * Vorbereiteter REST-Client für das Laravel/SQLite-Backend (siehe docs/api-contract.md).
 * Aktivierung über VITE_STORAGE_MODE=api in frontend/.env.
 */
export class ApiGameRepository implements GameRepository {
  private readonly baseUrl: string;

  constructor(baseUrl = '/api') {
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(init?.headers ?? {}),
      },
      ...init,
    });
    if (!res.ok) {
      throw new Error(`API-Fehler (${res.status}): ${path}`);
    }
    if (res.status === 204) {
      return undefined as T;
    }
    return (await res.json()) as T;
  }

  async listGames(): Promise<GameDefinition[]> {
    return this.request<GameDefinition[]>('/games');
  }

  async getGame(idOrSlug: string): Promise<GameDefinition | null> {
    try {
      return await this.request<GameDefinition>(`/games/${encodeURIComponent(idOrSlug)}`);
    } catch {
      try {
        return await this.request<GameDefinition>(`/play/${encodeURIComponent(idOrSlug)}`);
      } catch {
        return null;
      }
    }
  }

  async saveGame(game: GameDefinition): Promise<GameDefinition> {
    const updated: GameDefinition = {
      ...game,
      meta: { ...game.meta, updatedAt: new Date().toISOString() },
    };
    try {
      return await this.request<GameDefinition>(`/games/${encodeURIComponent(game.id)}`, {
        method: 'PUT',
        body: JSON.stringify(updated),
      });
    } catch {
      return this.request<GameDefinition>('/games', {
        method: 'POST',
        body: JSON.stringify(updated),
      });
    }
  }

  async deleteGame(id: string): Promise<void> {
    await this.request<void>(`/games/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }
}

const useApi = import.meta.env.VITE_STORAGE_MODE === 'api';
const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || '/api';

export const gameRepository: GameRepository = useApi
  ? new ApiGameRepository(apiBaseUrl)
  : new LocalGameRepository();
