import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  de,
  detectInitialLocale,
  en,
  LOCALE_STORAGE_KEY,
  translate,
} from '../translations';

describe('i18n', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('has matching non-empty keys for de and en', () => {
    const deKeys = Object.keys(de).sort();
    const enKeys = Object.keys(en).sort();
    expect(enKeys).toEqual(deKeys);

    for (const key of deKeys) {
      expect(de[key as keyof typeof de].trim().length).toBeGreaterThan(0);
      expect(en[key as keyof typeof en].trim().length).toBeGreaterThan(0);
    }
  });

  it('interpolates variables in both locales', () => {
    expect(translate('de', 'items.commands', { count: 3 })).toBe('Befehle (3)');
    expect(translate('en', 'items.commands', { count: 3 })).toBe('Commands (3)');
    expect(translate('de', 'dashboard.deleteConfirm', { title: 'Wald' })).toContain('„Wald“');
    expect(translate('en', 'dashboard.deleteConfirm', { title: 'Forest' })).toContain('"Forest"');
  });

  it('respects stored locale and falls back to browser language', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
    });
    vi.stubGlobal('navigator', { language: 'de-DE' });
    expect(detectInitialLocale()).toBe('de');

    vi.stubGlobal('navigator', { language: 'en-US' });
    expect(detectInitialLocale()).toBe('en');

    store.set(LOCALE_STORAGE_KEY, 'en');
    vi.stubGlobal('navigator', { language: 'de-DE' });
    expect(detectInitialLocale()).toBe('en');
  });
});
