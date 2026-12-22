import { getApiBaseUrl, isApiMode } from '../auth/authClient';
import type { PlayEventPayload } from './repository';

export const OFFLINE_OUTBOX_STORAGE_KEY = 'cachebuilder:offline:outbox:v1';

export interface QueuedPlayEvent {
  id: string;
  slugOrId: string;
  event: PlayEventPayload;
  queuedAt: string;
}

export function getOfflineOutbox(): QueuedPlayEvent[] {
  try {
    const raw = localStorage.getItem(OFFLINE_OUTBOX_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QueuedPlayEvent[]) : [];
  } catch {
    return [];
  }
}

function saveOfflineOutbox(items: QueuedPlayEvent[]): void {
  try {
    if (items.length === 0) {
      localStorage.removeItem(OFFLINE_OUTBOX_STORAGE_KEY);
    } else {
      localStorage.setItem(OFFLINE_OUTBOX_STORAGE_KEY, JSON.stringify(items));
    }
  } catch {
    // localStorage voll oder deaktiviert
  }
}

export function enqueueOfflinePlayEvent(slugOrId: string, event: PlayEventPayload): void {
  const queue = getOfflineOutbox();
  queue.push({
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    slugOrId,
    event,
    queuedAt: new Date().toISOString(),
  });
  saveOfflineOutbox(queue.slice(-50));
}

export async function flushOfflinePlayEvents(baseUrl = getApiBaseUrl()): Promise<number> {
  if (!isApiMode()) return 0;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 0;

  const queue = getOfflineOutbox();
  if (queue.length === 0) return 0;

  const cleanBase = baseUrl.replace(/\/$/, '');
  const remaining: QueuedPlayEvent[] = [];
  let sentCount = 0;
  let aborted = false;

  for (let i = 0; i < queue.length; i++) {
    const item = queue[i];
    if (aborted) {
      remaining.push(item);
      continue;
    }

    try {
      const res = await fetch(
        `${cleanBase}/play/${encodeURIComponent(item.slugOrId)}/events`,
        {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(item.event),
        }
      );

      if (res.ok || res.status === 404 || res.status === 422) {
        if (res.ok) sentCount += 1;
      } else {
        remaining.push(item);
        aborted = true;
      }
    } catch {
      remaining.push(item);
      aborted = true;
    }
  }

  saveOfflineOutbox(remaining);
  return sentCount;
}
