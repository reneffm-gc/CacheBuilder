import type { RuntimeState } from '../engine/runtime';

const PREFIX = 'cachebuilder:save:';

export function loadRuntimeState(gameId: string): RuntimeState | null {
  try {
    const raw = localStorage.getItem(`${PREFIX}${gameId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RuntimeState>;
    // Ältere Stufe-1-Spielstände ohne itemStates/characterStates/timerStates verwerfen
    if (
      parsed &&
      parsed.gameId === gameId &&
      parsed.zoneStates &&
      parsed.taskStates &&
      parsed.itemStates &&
      parsed.characterStates &&
      parsed.timerStates &&
      Array.isArray(parsed.pendingInputQueue) &&
      Array.isArray(parsed.audioQueue)
    ) {
      return {
        ...parsed,
        pendingMinigameQueue: Array.isArray(parsed.pendingMinigameQueue)
          ? parsed.pendingMinigameQueue
          : [],
        solvedMinigameIds: Array.isArray(parsed.solvedMinigameIds)
          ? parsed.solvedMinigameIds
          : [],
        visitedZoneIds: Array.isArray(parsed.visitedZoneIds)
          ? parsed.visitedZoneIds
          : [],
        notes: Array.isArray(parsed.notes) ? parsed.notes : [],
        activeDialog: parsed.activeDialog ?? null,
        playAnywhereAnchor: parsed.playAnywhereAnchor ?? null,
        simulatedNowIso: parsed.simulatedNowIso ?? null,
      } as RuntimeState;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveRuntimeState(gameId: string, state: RuntimeState): void {
  try {
    localStorage.setItem(`${PREFIX}${gameId}`, JSON.stringify(state));
  } catch {
    // Speicherplatz voll oder deaktiviert – App läuft weiter
  }
}

export function clearRuntimeState(gameId: string): void {
  try {
    localStorage.removeItem(`${PREFIX}${gameId}`);
  } catch {
    // ignorieren
  }
}
