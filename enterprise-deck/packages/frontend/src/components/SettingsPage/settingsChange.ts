import { createContext, useContext } from 'react';
import type { LocaleCode } from '../../services/i18n/locales';
import { changeLocale } from '../../services/i18n/locales';

export interface SettingsChangePayloadMap {
  locale: LocaleCode;
}

export type SettingChangeHandler = <K extends keyof SettingsChangePayloadMap>(
  key: K,
  value: SettingsChangePayloadMap[K],
) => Promise<void>;

const defaultSettingChangeHandler: SettingChangeHandler = async (key, value) => {
  if (key === 'locale') {
    await changeLocale(value);
  }
};

const SettingsChangeContext = createContext<SettingChangeHandler>(defaultSettingChangeHandler);

export const SettingsChangeProvider = SettingsChangeContext.Provider;

export function useSettingChange(): SettingChangeHandler {
  return useContext(SettingsChangeContext);
}
