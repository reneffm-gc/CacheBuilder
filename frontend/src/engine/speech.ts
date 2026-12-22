export const TTS_STORAGE_KEY = 'cachebuilder:tts';

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

export function loadTtsPreference(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(TTS_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveTtsPreference(enabled: boolean): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(TTS_STORAGE_KEY, enabled ? '1' : '0');
    }
  } catch {
    // ignore
  }
}

export function stopSpeaking(): void {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

export function speakText(text: string, locale: 'de' | 'en'): void {
  if (!isSpeechSupported()) return;
  const cleaned = text.trim();
  if (!cleaned) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.lang = locale === 'en' ? 'en-US' : 'de-DE';
    utterance.rate = 1;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Sprachausgabe im Browser ggf. blockiert
  }
}
