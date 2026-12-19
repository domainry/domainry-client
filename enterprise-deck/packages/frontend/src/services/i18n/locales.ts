import { i18n } from '@lingui/core';
import { ipcService } from '../IPCService';

export type LocaleCode =
  | 'en'
  | 'zh-CN'
  | 'zh-TW'
  | 'ja'
  | 'ko'
  | 'es'
  | 'pt'
  | 'fr'
  | 'de'
  | 'it'
  | 'tr'
  | 'ar';

interface LocaleInfo {
  code: LocaleCode;
  name: string;
  nativeName: string;
}

export const SUPPORTED_LOCALES: LocaleInfo[] = [
  { code: 'en', name: 'English', nativeName: 'English' },
  { code: 'zh-CN', name: 'Simplified Chinese', nativeName: '简体中文' },
  { code: 'zh-TW', name: 'Traditional Chinese', nativeName: '繁體中文' },
  { code: 'ja', name: 'Japanese', nativeName: '日本語' },
  { code: 'ko', name: 'Korean', nativeName: '한국어' },
  { code: 'es', name: 'Spanish', nativeName: 'Español' },
  { code: 'pt', name: 'Portuguese', nativeName: 'Português' },
  { code: 'fr', name: 'French', nativeName: 'Français' },
  { code: 'de', name: 'German', nativeName: 'Deutsch' },
  { code: 'it', name: 'Italian', nativeName: 'Italiano' },
  { code: 'tr', name: 'Turkish', nativeName: 'Türkçe' },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية' },
];

type CatalogMessages = Parameters<typeof i18n.loadAndActivate>[0]['messages'];

const catalogLoaders: Record<LocaleCode, () => Promise<{ messages: CatalogMessages }>> = {
  en: () => import('@verdent/i18n-locales-deck/locales/en/messages.po'),
  'zh-CN': () => import('@verdent/i18n-locales-deck/locales/zh-CN/messages.po'),
  'zh-TW': () => import('@verdent/i18n-locales-deck/locales/zh-TW/messages.po'),
  ja: () => import('@verdent/i18n-locales-deck/locales/ja/messages.po'),
  ko: () => import('@verdent/i18n-locales-deck/locales/ko/messages.po'),
  es: () => import('@verdent/i18n-locales-deck/locales/es/messages.po'),
  pt: () => import('@verdent/i18n-locales-deck/locales/pt/messages.po'),
  fr: () => import('@verdent/i18n-locales-deck/locales/fr/messages.po'),
  de: () => import('@verdent/i18n-locales-deck/locales/de/messages.po'),
  it: () => import('@verdent/i18n-locales-deck/locales/it/messages.po'),
  tr: () => import('@verdent/i18n-locales-deck/locales/tr/messages.po'),
  ar: () => import('@verdent/i18n-locales-deck/locales/ar/messages.po'),
};

const enterpriseCatalogLoaders: Record<LocaleCode, () => Promise<{ messages: CatalogMessages }>> = {
  en: () => import('./enterprise-locales/en/messages.po'),
  'zh-CN': () => import('./enterprise-locales/zh-CN/messages.po'),
  'zh-TW': () => import('./enterprise-locales/zh-TW/messages.po'),
  ja: () => import('./enterprise-locales/ja/messages.po'),
  ko: () => import('./enterprise-locales/ko/messages.po'),
  es: () => import('./enterprise-locales/es/messages.po'),
  pt: () => import('./enterprise-locales/pt/messages.po'),
  fr: () => import('./enterprise-locales/fr/messages.po'),
  de: () => import('./enterprise-locales/de/messages.po'),
  it: () => import('./enterprise-locales/it/messages.po'),
  tr: () => import('./enterprise-locales/tr/messages.po'),
  ar: () => import('./enterprise-locales/ar/messages.po'),
};

export function isSupportedLocale(locale: string): locale is LocaleCode {
  return SUPPORTED_LOCALES.some(item => item.code === locale);
}

export async function loadCatalog(locale: LocaleCode): Promise<LocaleCode> {
  try {
    const [{ messages: enMessages }, { messages: enEnterpriseMessages }] = await Promise.all([
      catalogLoaders.en(),
      enterpriseCatalogLoaders.en(),
    ]);
    const messages = { ...enMessages, ...enEnterpriseMessages };
    if (locale !== 'en') {
      const [{ messages: enterpriseMessages }, { messages: localeMessages }] = await Promise.all([
        enterpriseCatalogLoaders[locale](),
        catalogLoaders[locale](),
      ]);
      Object.assign(messages, localeMessages, enterpriseMessages);
    }
    i18n.loadAndActivate({ locale, messages });
    return locale;
  } catch {
    return locale === 'en' ? 'en' : loadCatalog('en');
  }
}

export function detectBrowserLocale(): LocaleCode {
  const lang = typeof navigator !== 'undefined' ? navigator.language : 'en';
  if (isSupportedLocale(lang)) return lang;
  const prefix = lang.split('-')[0];
  if (isSupportedLocale(prefix)) return prefix;
  return 'en';
}

export function getActiveLocale(): LocaleCode {
  return i18n.locale && isSupportedLocale(i18n.locale) ? i18n.locale : 'en';
}

export async function initLocale(): Promise<void> {
  let locale: LocaleCode = 'en';
  try {
    const configuredLocale = await ipcService.client.getLocale();
    if (isSupportedLocale(configuredLocale)) {
      locale = configuredLocale;
    }
  } catch {
    locale = 'en';
  }
  await loadCatalog(locale);
}

export async function changeLocale(locale: LocaleCode): Promise<void> {
  await ipcService.client.setLocale(locale);
  await loadCatalog(locale);
}
