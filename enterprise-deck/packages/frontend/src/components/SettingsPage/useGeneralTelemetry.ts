import { useEffect, useMemo, useRef } from 'react';

import { useTheme } from '@/components/ThemeContext';
import { getActiveLocale } from '@/services/i18n/locales';
import {
  type GeneralClickTarget,
  type GeneralTelemetryState,
  logGeneralClick,
  logGeneralDisplay,
} from './logGeneral';
import type { SettingsPageViewModel } from './SettingsPageViewModel';

interface UseGeneralTelemetryParams {
  settingsPageVM: SettingsPageViewModel;
  currentVersion: string | null;
  updateVersion: string | null;
}

export function useGeneralTelemetry({
  settingsPageVM,
  currentVersion,
  updateVersion,
}: UseGeneralTelemetryParams) {
  const { mode: themeMode } = useTheme();
  const displayLoggedRef = useRef(false);
  const activeLocale = getActiveLocale();

  const state = useMemo<GeneralTelemetryState>(
    () => ({
      appearance: themeMode,
      language: activeLocale,
      updateMode: settingsPageVM.config?.updateMode ?? 'auto',
      smartSuggestionsEnabled: settingsPageVM.config?.smartSuggestionsEnabled ?? true,
      keepAppActiveEnabled: settingsPageVM.config?.keepAppActiveEnabled ?? false,
    }),
    [
      themeMode,
      activeLocale,
      settingsPageVM.config?.updateMode,
      settingsPageVM.config?.smartSuggestionsEnabled,
      settingsPageVM.config?.keepAppActiveEnabled,
    ],
  );

  const logClick = (
    target: GeneralClickTarget,
    overrides: Partial<GeneralTelemetryState> = {},
  ) => {
    logGeneralClick(target, {
      ...state,
      ...overrides,
      updateVersion: updateVersion ?? '',
    });
  };

  useEffect(() => {
    if (displayLoggedRef.current || !settingsPageVM.config || currentVersion === null) return;
    displayLoggedRef.current = true;
    logGeneralDisplay({
      ...state,
      currentVersion,
    });
  }, [currentVersion, settingsPageVM.config, state]);

  return { logClick };
}
