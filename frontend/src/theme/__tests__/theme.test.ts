import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  THEME_STORAGE_KEY,
  applyThemeToDocument,
  resolveInitialTheme,
} from '../ThemeContext';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

describe('Theme helpers', () => {
  const originalLocalStorage = globalThis.localStorage;
  const originalWindow = globalThis.window;
  const originalDocument = globalThis.document;

  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(globalThis, 'localStorage', {
      value: originalLocalStorage,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'window', {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'document', {
      value: originalDocument,
      configurable: true,
      writable: true,
    });
  });

  it('falls back to prefers-color-scheme when localStorage is empty', () => {
    Object.defineProperty(globalThis, 'window', {
      value: {
        matchMedia: (query: string) => ({
          matches: query === '(prefers-color-scheme: dark)',
        }),
      },
      configurable: true,
      writable: true,
    });
    expect(resolveInitialTheme()).toBe('dark');

    Object.defineProperty(globalThis, 'window', {
      value: {
        matchMedia: () => ({ matches: false }),
      },
      configurable: true,
      writable: true,
    });
    expect(resolveInitialTheme()).toBe('light');
  });

  it('respects explicit stored theme over system preference', () => {
    Object.defineProperty(globalThis, 'window', {
      value: {
        matchMedia: () => ({ matches: true }),
      },
      configurable: true,
      writable: true,
    });
    localStorage.setItem(THEME_STORAGE_KEY, 'light');
    expect(resolveInitialTheme()).toBe('light');

    Object.defineProperty(globalThis, 'window', {
      value: {
        matchMedia: () => ({ matches: false }),
      },
      configurable: true,
      writable: true,
    });
    localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    expect(resolveInitialTheme()).toBe('dark');
  });

  it('toggles dark class, colorScheme, and theme-color meta tag', () => {
    const classes = new Set<string>();
    const meta = {
      content: '#059669',
      setAttribute(name: string, value: string) {
        if (name === 'content') this.content = value;
      },
    };
    const root = {
      style: { colorScheme: '' },
      classList: {
        toggle(cls: string, force?: boolean) {
          if (force) classes.add(cls);
          else classes.delete(cls);
          return classes.has(cls);
        },
      },
    };

    Object.defineProperty(globalThis, 'document', {
      value: {
        documentElement: root,
        querySelector: (selector: string) =>
          selector === 'meta[name="theme-color"]' ? meta : null,
      },
      configurable: true,
      writable: true,
    });

    applyThemeToDocument('dark');
    expect(classes.has('dark')).toBe(true);
    expect(root.style.colorScheme).toBe('dark');
    expect(meta.content).toBe('#0f172a');

    applyThemeToDocument('light');
    expect(classes.has('dark')).toBe(false);
    expect(root.style.colorScheme).toBe('light');
    expect(meta.content).toBe('#059669');
  });
});
