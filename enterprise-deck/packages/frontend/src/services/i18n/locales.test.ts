import { beforeEach, describe, expect, it, vi } from 'vitest';
import { i18n } from '@lingui/core';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { ipcService } from '../IPCService';
import {
  changeLocale,
  detectBrowserLocale,
  getActiveLocale,
  initLocale,
  loadCatalog,
  SUPPORTED_LOCALES,
} from './locales';

function parseOneLineCatalog(source: string): Map<string, string> {
  const messages = new Map<string, string>();
  const entries = source.matchAll(/^msgid "([^"]+)"\nmsgstr "([^"]*)"$/gm);
  for (const [, id, translation] of entries) messages.set(id, translation);
  return messages;
}

vi.mock('../IPCService', () => ({
  ipcService: {
    client: {
      getLocale: vi.fn(),
      setLocale: vi.fn(),
    },
  },
}));

vi.mock('@verdent/i18n-locales-deck/locales/en/messages.po', () => ({
  messages: {
    fallbackOnly: 'Fallback {count}',
    shared: 'English shared',
  },
}));

vi.mock('@verdent/i18n-locales-deck/locales/ja/messages.po', () => ({
  messages: {
    shared: 'Japanese shared',
  },
}));

vi.mock('@verdent/i18n-locales-deck/locales/zh-CN/messages.po', () => ({
  messages: {
    shared: 'Simplified Chinese shared',
  },
}));

vi.mock('@verdent/i18n-locales-deck/locales/ko/messages.po', () => ({
  messages: {
    shared: 'Korean shared',
  },
}));

vi.mock('@verdent/i18n-locales-deck/locales/ar/messages.po', () => ({
  messages: {
    shared: 'Arabic shared',
  },
}));

vi.mock('./enterprise-locales/en/messages.po', () => ({
  messages: {},
}));

vi.mock('./enterprise-locales/ja/messages.po', () => ({
  messages: {},
}));

vi.mock('./enterprise-locales/zh-CN/messages.po', () => ({
  messages: {
    enterpriseUsage: '用量',
  },
}));

vi.mock('./enterprise-locales/ko/messages.po', () => ({
  messages: {},
}));

vi.mock('./enterprise-locales/ar/messages.po', () => ({
  messages: {},
}));

function installMemoryStorage(): void {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => (store.has(key) ? (store.get(key) as string) : null),
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    get length() {
      return store.size;
    },
  });
}

describe('locales', () => {
  beforeEach(() => {
    installMemoryStorage();
    vi.mocked(ipcService.client.getLocale).mockReset();
    vi.mocked(ipcService.client.setLocale).mockReset();
    localStorage.clear();
    Object.defineProperty(navigator, 'language', { value: 'en', configurable: true });
  });

  it('detects en for unsupported browser locale', () => {
    Object.defineProperty(navigator, 'language', { value: 'xx-XX', configurable: true });
    expect(detectBrowserLocale()).toBe('en');
    Object.defineProperty(navigator, 'language', { value: 'en', configurable: true });
  });

  it('detects Arabic browser locales by language prefix', () => {
    Object.defineProperty(navigator, 'language', { value: 'ar-EG', configurable: true });
    expect(detectBrowserLocale()).toBe('ar');
    Object.defineProperty(navigator, 'language', { value: 'en', configurable: true });
  });

  it('does not update the cached locale after changing desktop locale', async () => {
    vi.mocked(ipcService.client.setLocale).mockResolvedValue(undefined);
    await changeLocale('ja');
    expect(localStorage.getItem('verdent:locale')).toBeNull();
    expect(ipcService.client.setLocale).toHaveBeenCalledWith('ja');
  });

  it('uses source locale messages as fallback for missing Arabic translations', async () => {
    vi.mocked(ipcService.client.setLocale).mockResolvedValue(undefined);

    await changeLocale('ar');

    expect(i18n.locale).toBe('ar');
    expect(i18n._('shared')).toBe('Arabic shared');
    expect(i18n._('fallbackOnly', { count: 2 })).toBe('Fallback 2');
  });

  it('uses source locale messages as fallback for missing target translations', async () => {
    vi.mocked(ipcService.client.setLocale).mockResolvedValue(undefined);

    await changeLocale('ja');

    expect(i18n._('shared')).toBe('Japanese shared');
    expect(i18n._('fallbackOnly', { count: 2 })).toBe('Fallback 2');
  });

  it('returns active locale after loading a catalog', async () => {
    await loadCatalog('ko');
    expect(getActiveLocale()).toBe('ko');
  });

  it('merges the Enterprise feature catalog into the selected locale', async () => {
    vi.mocked(ipcService.client.setLocale).mockResolvedValue(undefined);

    await changeLocale('zh-CN');

    expect(i18n._('enterpriseUsage')).toBe('用量');
  });

  it('keeps every Enterprise locale catalog complete and translated', async () => {
    const catalogRoot = resolve(process.cwd(), 'src/services/i18n/enterprise-locales');
    const english = parseOneLineCatalog(
      await readFile(`${catalogRoot}/en/messages.po`, 'utf8'),
    );
    const expectedIDs = [...english.keys()].sort();

    expect(expectedIDs).toContain('Knowledge address');
    expect(expectedIDs).toContain('Verdent Knowledge address');
    expect(expectedIDs).toContain('Unable to open Verdent Knowledge');
    expect(expectedIDs).toContain('Authorizing Knowledge with your Enterprise account…');
    expect(expectedIDs).toContain(
      'Sign in to Enterprise to open Knowledge with single sign-on.',
    );
    expect(expectedIDs).toContain(
      'Configure Enterprise and Knowledge addresses first.',
    );
    expect(expectedIDs).toContain(
      'Deck opens Verdent Knowledge inside the app and uses Enterprise single sign-on. Knowledge credentials remain in the protected desktop session.',
    );

    for (const { code } of SUPPORTED_LOCALES) {
      const catalog = parseOneLineCatalog(
        await readFile(`${catalogRoot}/${code}/messages.po`, 'utf8'),
      );
      expect([...catalog.keys()].sort(), code).toEqual(expectedIDs);
      for (const id of expectedIDs) expect(catalog.get(id), `${code}: ${id}`).not.toBe('');
    }
  });
});

describe('initLocale', () => {
  beforeEach(() => {
    installMemoryStorage();
    vi.mocked(ipcService.client.getLocale).mockReset();
    vi.mocked(ipcService.client.setLocale).mockReset();
    localStorage.clear();
    Object.defineProperty(navigator, 'language', { value: 'en', configurable: true });
  });

  it('uses backend locale even when browser locale differs', async () => {
    Object.defineProperty(navigator, 'language', { value: 'zh-CN', configurable: true });
    vi.mocked(ipcService.client.getLocale).mockResolvedValue('en');

    await initLocale();

    expect(ipcService.client.getLocale).toHaveBeenCalledTimes(1);
    expect(i18n.locale).toBe('en');
    expect(localStorage.getItem('verdent:locale')).toBeNull();
  });

  it('falls back to English when backend locale lookup fails', async () => {
    Object.defineProperty(navigator, 'language', { value: 'zh-CN', configurable: true });
    vi.mocked(ipcService.client.getLocale).mockRejectedValue(new Error('unavailable'));

    await initLocale();

    expect(i18n.locale).toBe('en');
    expect(localStorage.getItem('verdent:locale')).toBeNull();
  });

  it('ignores cached renderer locale in desktop initialization', async () => {
    localStorage.setItem('verdent:locale', 'zh-CN');
    vi.mocked(ipcService.client.getLocale).mockResolvedValue('en');

    await initLocale();

    expect(i18n.locale).toBe('en');
    expect(localStorage.getItem('verdent:locale')).toBe('zh-CN');
  });
});
