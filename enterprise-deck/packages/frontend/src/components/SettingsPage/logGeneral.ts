import type { ThemeMode } from '@/components/ThemeContext';
import { type LocaleCode, SUPPORTED_LOCALES } from '@/services/i18n/locales';
import { LogEntry } from '@/services/LogEntry';
import { telemetryService } from '@/services/TelemetryService';

export type GeneralUpdateMode = 'auto' | 'startup' | 'manual';

export interface GeneralTelemetryState {
  appearance: ThemeMode;
  language: LocaleCode;
  updateMode: GeneralUpdateMode;
  smartSuggestionsEnabled: boolean;
  keepAppActiveEnabled: boolean;
}

export type GeneralClickTarget =
  | 'appearance'
  | 'language'
  | 'update_mode'
  | 'check_update'
  | 'restart_to_update'
  | 'smart_suggestions'
  | 'keep_app_active';

const mapUpdateMode = (
  mode: GeneralUpdateMode,
): 'auto_update' | 'check_on_startup' | 'manually_check' => {
  switch (mode) {
    case 'startup':
      return 'check_on_startup';
    case 'manual':
      return 'manually_check';
    default:
      return 'auto_update';
  }
};

const mapLanguage = (locale: LocaleCode): string => {
  return SUPPORTED_LOCALES.find(item => item.code === locale)?.name.toLowerCase() ?? locale;
};

const buildGeneralExt = (state: GeneralTelemetryState) => ({
  appearance: state.appearance,
  language: mapLanguage(state.language),
  update_mode: mapUpdateMode(state.updateMode),
  enable_smart_suggestions: state.smartSuggestionsEnabled ? 1 : 0,
  keep_app_active: state.keepAppActiveEnabled ? 1 : 0,
});

export function logGeneralDisplay(
  state: GeneralTelemetryState & { currentVersion: string },
): void {
  try {
    telemetryService.log(LogEntry.generalSetting, {
      page: 'general',
      type: 'display',
      ext: {
        ...buildGeneralExt(state),
        current_version: state.currentVersion,
      },
    });
  } catch (error) {
    console.warn('General display telemetry error:', error);
  }
}

export function logGeneralClick(
  target: GeneralClickTarget,
  state: GeneralTelemetryState & { updateVersion: string },
): void {
  try {
    telemetryService.log(LogEntry.generalSetting, {
      page: 'general',
      type: 'click',
      target,
      ext: {
        ...buildGeneralExt(state),
        update_version: state.updateVersion,
      },
    });
  } catch (error) {
    console.warn('General click telemetry error:', error);
  }
}
